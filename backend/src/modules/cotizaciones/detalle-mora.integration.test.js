jest.mock('../../services/ufv.service', () => ({
  consultarRango: jest.fn(async (inicio, fin) => {
    const registros = [];
    for (let fecha = Date.parse(inicio); fecha <= Date.parse(fin); fecha += 86400000) {
      registros.push({ fecha: new Date(fecha).toISOString().slice(0, 10), valor: 3 + ((fecha / 86400000) % 1000) / 10000 });
    }
    return { registros };
  }),
}));
const prisma = require('../../config/prisma-client');
const ufv = require('../../services/ufv.service');
const mora = require('./detalle-mora.service');
const { diaLocalBolivia, clave, calcularGastosJudiciales } = require('./mora-periodos');
const { desplazarFecha } = require('../../services/liquidacion-portal');
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const { general } = require('./cotizaciones.routes');

const suite = process.env.TEST_MORA_POSTGRES === '1' ? describe : describe.skip;

suite('Detalle y Mora con PostgreSQL', () => {
  const hoy = diaLocalBolivia();
  const [year, month] = hoy.split('-').map(Number);
  const relativo = offset => {
    const fecha = new Date(Date.UTC(year, month - 1 + offset, 1));
    return { periodoGestion: fecha.getUTCFullYear(), periodoMes: fecha.getUTCMonth() + 1, fecha, periodo: fecha.toISOString().slice(0, 7) };
  };
  const ref = relativo(-4);
  const periodoHistorico = relativo(-3);
  const periodoPosterior = relativo(-2);
  const mesInforme = relativo(-1).periodo;
  const fechaInforme = mesInforme + '-25';
  const efectiva = mesInforme + '-27';
  const referenciaId = Date.now();
  let empresa, funcionario;
  const app = express();
  app.use(express.json());
  app.use('/cotizaciones', general);
  app.use((err, req, res, next) => res.status(err.status || 500).json({ code: err.code }));
  const auth = (peticion, rolCodigo = 'admin') => peticion.set('Authorization', 'Bearer ' +
    jwt.sign({ sub: funcionario.id, rolCodigo }, env.jwtSecret));
  const rutaCongelamiento = () => '/cotizaciones/reportes/detalle-mora/' + empresa.id + '/congelamientos';
  const aporte = ({ periodoGestion, periodoMes }, extra = {}) => ({
    empresaId: empresa.id, periodoGestion, periodoMes, fechaPresentacion: new Date(), tipoPlanilla: 'ACTIVO_10',
    numeroEmpleados: 3, estado: 'PRESENTADA', totalAporte: 10000, ...extra,
  });
  async function registrarInforme(empresaId, periodo) {
    const notaAviso = await prisma.notaAviso.create({ data: { empresaId, numeroNota: 'QA-AV-' + empresaId + '-' + referenciaId,
      fechaEmision: new Date(mesInforme + '-01'), fechaVencimiento: new Date(mesInforme + '-11'), montoNotificado: 10000,
      estado: 'EMITIDA', periodosDeudores: JSON.stringify([periodo]), usuarioId: funcionario.id } });
    const notaCargo = await prisma.notaCargo.create({ data: { empresaId, notaAvisoId: notaAviso.id,
      numeroNota: 'QA-CO-' + empresaId + '-' + referenciaId, periodoMora: periodo, fechaEmision: new Date(mesInforme + '-11'),
      montoBase: 10000, recargo3Pct: 300, totalConRecargo: 10300, usuarioId: funcionario.id } });
    return prisma.informeCoactivo.create({ data: { empresaId, notaCargoId: notaCargo.id,
      numeroInforme: 'QA-IC-' + empresaId + '-' + referenciaId, fechaEmision: new Date(fechaInforme), montoCoactivo: 10300,
      detallePeriodos: JSON.stringify([periodo]), usuarioId: funcionario.id } });
  }

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL);
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !/^mora_qa_\d+$/.test(url.searchParams.get('schema') || '')) {
      throw new Error('La prueba requiere su propio esquema mora_qa en PostgreSQL local.');
    }
    const rol = await prisma.rol.upsert({ where: { codigo: 'admin' }, create: { codigo: 'admin', nombre: 'Administrador' }, update: {} });
    funcionario = await prisma.usuario.create({ data: { usuario: 'mora-' + referenciaId, email: referenciaId + '@example.invalid',
      passwordHash: 'claves-de-prueba-no-validas', nombre: 'Ana', apellido: 'Revisión', rolId: rol.id } });
    empresa = await prisma.empresa.create({
      data: { razonSocial: 'Mora QA ' + referenciaId, nit: String(referenciaId), fechaAfiliacion: ref.fecha, tipoEmpleador: 'PRIVADO',
        direccion: 'QA', telefono: '0000000', sector: 'QA' },
    });
    await prisma.planillaSalarios.create({ data: aporte(ref, { estado: 'APROBADA' }) });
  });

  afterAll(async () => prisma.$disconnect());

  test('dos días de cortes, revisión inmutable, trámite retroactivo y períodos futuros independientes', async () => {
    const informe = await registrarInforme(empresa.id, periodoHistorico.periodo);
    const cortePrevio = await mora.actualizarTodas(new Date(`${efectiva}T12:00:00Z`));
    const filaPrevia = cortePrevio.find(e => e.empresaId === empresa.id);
    expect(filaPrevia.detallePeriodos).toMatchObject([{ periodo: periodoHistorico.periodo, tipoCalculo: 'REFERENCIAL', capital: 10000 }]);
    const antes = await mora.previsualizarCongelamiento(empresa.id, efectiva, informe.id);
    const actual = await Promise.all([mora.consultarEmpresa(empresa.id), mora.consultarEmpresa(empresa.id)]);
    expect(actual[0].montoDeuda).toBeGreaterThan(antes.total);
    expect(actual[0].detallePeriodos.map(p => p.periodo)).toEqual([periodoHistorico.periodo, periodoPosterior.periodo]);
    expect(await prisma.corteMora.count({ where: { empresaId: empresa.id, fecha: new Date(hoy) } })).toBe(1);

    await prisma.planillaSalarios.create({ data: aporte(periodoHistorico, { totalAporte: 11500 }) });
    const nueva = await mora.consultarEmpresa(empresa.id);
    expect(nueva.detallePeriodos[0]).toMatchObject({ tipoCalculo: 'REAL', capital: 11500 });
    const cortes = await mora.historial(empresa.id, { desde: efectiva, hasta: hoy, periodo: periodoHistorico.periodo });
    expect(cortes.filter(c => c.fecha === hoy)).toHaveLength(2);
    const real = cortes.find(c => c.fecha === hoy && c.desglose.capital === 11500);
    expect(real).toMatchObject({ cantidadPeriodos: 1, totalFiltrado: nueva.detallePeriodos[0].total });
    expect((await mora.historial(empresa.id, { rango: 'todo' })).some(c => c.fecha === efectiva)).toBe(true);
    expect((await mora.detalleCorte(empresa.id, antes.corteId)).periodos[0].tipoCalculo).toBe('REFERENCIAL');
    expect(cortes.find(c => c.fecha === efectiva).total).toBe(antes.total);

    const desconocida = desplazarFecha(efectiva, -1);
    await expect(mora.previsualizarCongelamiento(empresa.id, desconocida, informe.id)).rejects.toMatchObject({ code: 'corte_no_verificable' });
    await expect(mora.previsualizarCongelamiento(empresa.id, desplazarFecha(fechaInforme, -1), informe.id))
      .rejects.toMatchObject({ code: 'fecha_anterior_informe' });
    const hoySoloAlcance = await mora.previsualizarCongelamiento(empresa.id, hoy, informe.id);
    expect(hoySoloAlcance.periodos.map(p => p.periodo)).toEqual([periodoHistorico.periodo]);
    const pdf = Buffer.from('%PDF-1.4\n%%EOF');
    const registro = await auth(request(app).post(rutaCongelamiento()))
      .field('corteId', antes.corteId).field('informeId', antes.informeId).field('fecha', antes.fecha)
      .field('alcance', antes.alcance).field('motivo', 'Resolución de prueba').field('referencia', 'QA-MORA')
      .attach('respaldo', pdf, { filename: 'respaldo.pdf', contentType: 'application/pdf' });
    expect(registro.status).toBe(201);
    const congelado = registro.body.data;
    expect(congelado).toMatchObject({ total: antes.total, fecha: efectiva, periodos: [periodoHistorico.periodo], responsable: 'Ana Revisión',
      informeCoactivo: { id: informe.id, numeroInforme: informe.numeroInforme } });
    expect(await mora.respaldoCongelamiento(empresa.id, congelado.id)).toEqual(pdf);
    await expect(mora.congelar(empresa.id, { ...antes, motivo: 'Reintento' }, funcionario.id)).rejects.toMatchObject({ code: 'sin_alcance' });
    await expect(prisma.congelamientoMora.update({ where: { id: congelado.id }, data: { total: 1 } })).rejects.toThrow();
    const nuevoDia = desplazarFecha(hoy, 1);
    const siguiente = (await mora.actualizarTodas(new Date(`${nuevoDia}T12:00:00Z`))).find(e => e.empresaId === empresa.id);
    expect(siguiente.detallePeriodos[0]).toMatchObject({ periodo: periodoHistorico.periodo, congelado: true, total: antes.total });
    expect(siguiente.detallePeriodos[1]).toMatchObject({ periodo: periodoPosterior.periodo, congelado: false, fechaLiquidacion: nuevoDia });
    expect(siguiente.montoDeuda).toBeCloseTo(siguiente.montoCongelado + siguiente.montoActualizable, 2);
    await expect(mora.emitirDocumento(empresa.id, periodoHistorico.periodo, 'aviso', funcionario.id))
      .rejects.toMatchObject({ code: 'periodo_congelado' });
  });

  test('Nota de Cargo requiere la emisión del aviso y su plazo vencido', async () => {
    const periodo = clave(periodoPosterior.periodoGestion, periodoPosterior.periodoMes);
    await expect(mora.emitirDocumento(empresa.id, periodo, 'cargo', funcionario.id)).rejects.toMatchObject({ code: 'etapa_no_disponible' });
    const diasAviso = 10;
    const aviso = await prisma.notaAviso.create({ data: { empresaId: empresa.id, numeroNota: 'QA-AVISO-' + referenciaId,
      fechaEmision: new Date(desplazarFecha(hoy, -diasAviso)), fechaVencimiento: new Date(desplazarFecha(hoy, 1)), montoNotificado: 10000,
      estado: 'EMITIDA', periodosDeudores: JSON.stringify([periodo]), usuarioId: funcionario.id } });
    const ruta = rutaCongelamiento();
    const corteVigente = await prisma.corteMora.findFirstOrThrow({ where: { empresaId: empresa.id, fecha: new Date(hoy) }, orderBy: { revision: 'desc' } });
    const informePrevio = await prisma.informeCoactivo.findFirstOrThrow({ where: { empresaId: empresa.id } });
    const intento = { fecha: hoy, informeId: 2147483647, alcance: 'alterado', motivo: 'Prueba', corteId: corteVigente.id };
    expect((await auth(request(app).post(ruta)).send(intento)).body).toEqual({ code: 'informe_requerido' });
    await expect(mora.emitirDocumento(empresa.id, periodo, 'cargo', funcionario.id)).rejects.toMatchObject({ code: 'etapa_no_disponible' });
    await prisma.notaAviso.update({ where: { id: aviso.id }, data: { fechaVencimiento: new Date(hoy) } });
    const { documento } = await mora.emitirDocumento(empresa.id, periodo, 'cargo', funcionario.id);
    expect(documento.periodoMora).toBe(periodo);
    expect(Number(documento.recargo3Pct)).toBe(calcularGastosJudiciales(documento.montoBase));
    const fila = await mora.consultarEmpresa(empresa.id);
    expect(fila.detallePeriodos.find(p => p.periodo === periodo).gastosJudiciales).toBe(Number(documento.recargo3Pct));
    expect((await auth(request(app).post(ruta)).send(intento)).body).toEqual({ code: 'informe_requerido' });
    expect((await auth(request(app).post(ruta)).send({ ...intento, informeId: informePrevio.id })).body).toEqual({ code: 'sin_alcance' });
    expect((await auth(request(app).post(ruta), 'cotizaciones').send(intento)).status).toBe(403);
  });

  test('recupera un corte anterior si sus datos registrados solo carecían de UFV oficial', async () => {
    const fecha = desplazarFecha(efectiva, -2);
    const anterior = await prisma.empresa.create({ data: {
      razonSocial: 'Mora UFV QA ' + referenciaId, nit: '9' + referenciaId, fechaAfiliacion: ref.fecha,
      direccion: 'QA', telefono: '0000000', sector: 'QA',
    } });
    await prisma.planillaSalarios.create({ data: { ...aporte(ref, { estado: 'APROBADA' }), empresaId: anterior.id } });
    const informe = await registrarInforme(anterior.id, periodoHistorico.periodo);
    const fuenteOficial = ufv.consultarRango.getMockImplementation();
    ufv.consultarRango.mockResolvedValue({ registros: [] });
    try {
      await mora.actualizarTodas(new Date(`${fecha}T12:00:00Z`));
    } finally {
      ufv.consultarRango.mockImplementation(fuenteOficial);
    }
    const inicial = await mora.historial(anterior.id, { desde: fecha, hasta: fecha });
    expect(inicial).toMatchObject([{ revision: 1, completo: false }]);
    await prisma.planillaSalarios.update({ where: {
      empresaId_periodoGestion_periodoMes: { empresaId: anterior.id, periodoGestion: ref.periodoGestion, periodoMes: ref.periodoMes },
    }, data: { totalAporte: 20000 } });
    const recuperado = await mora.previsualizarCongelamiento(anterior.id, fecha, informe.id);
    expect(recuperado.periodos).toMatchObject([{ capital: 10000, tipoCalculo: 'REFERENCIAL' }]);
    expect(recuperado.total).toBeGreaterThan(10000);
    expect(await mora.historial(anterior.id, { desde: fecha, hasta: fecha })).toMatchObject([
      { revision: 2, motivo: 'RECONSTRUCCION_UFV_VERIFICADA', completo: true },
      { revision: 1, completo: false },
    ]);
  });
});
