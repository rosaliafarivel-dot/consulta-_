// Opt-in: integración PostgreSQL real en un esquema efímero, nunca sobre expedientes del usuario.
const habilitado = process.env.GESTION_INTEGRATION === '1';
const suite = habilitado ? describe : describe.skip;
suite('Gestión documental: transacciones PostgreSQL y API', () => {
  let p, admin, s, recibirEnvio, app, token, basePruebas;
  const request = require('supertest');
  const { PDFDocument } = require('pdf-lib');
  const crypto = require('crypto');
  const responsable = { id: 910001 };
  const consulta = { id: 910002 };
  let pdf;
  beforeAll(async () => {
    basePruebas = await require('./base-pruebas').preparar(); p = basePruebas.p;
    await p.rol.createMany({ data: [{ id: 910001, codigo: 'admin', nombre: 'Admin QA' }, { id: 910002, codigo: 'asuss', nombre: 'Consulta QA' }] });
    await p.usuario.createMany({ data: [
      { id: 910001, nombre: 'Revisor', apellido: 'QA', usuario: 'gp_qa_admin', email: 'gp-admin@example.invalid', passwordHash: 'NO_LOGIN', rolId: 910001 },
      { id: 910002, nombre: 'Consulta', apellido: 'QA', usuario: 'gp_qa_read', email: 'gp-read@example.invalid', passwordHash: 'NO_LOGIN', rolId: 910002 },
      { id: 910003, nombre: 'Segundo revisor', apellido: 'QA', usuario: 'gp_qa_admin2', email: 'gp-admin2@example.invalid', passwordHash: 'NO_LOGIN', rolId: 910001 },
    ] });
    await p.modulo.create({ data: { id: 910001, nombre: 'Cotizaciones QA', ruta: '/cotizaciones' } });
    await p.moduloRol.create({ data: { moduloId: 910001, rolId: 910002 } });
    await p.empresa.createMany({ data: [910001, 910002].map(id => ({ id, razonSocial: `Empresa QA ${id}`, nit: `QA-${id}`, direccion: 'QA', telefono: 'QA', sector: 'QA', fechaAfiliacion: new Date() })) });
    s = require('./gestion.service'); recibirEnvio = require('./recepcion').recibirEnvio;
    const express = require('express'); app = express(); app.use(express.json()); app.use('/gp', require('./gestion.routes')); app.use(require('../../middleware/error-handler').errorHandler);
    token = require('jsonwebtoken').sign({ sub: responsable.id }, require('../../config/env').jwtSecret);
    const doc = await PDFDocument.create(); doc.addPage().drawText('DOCUMENTO DE PRUEBA'); pdf = Buffer.from(await doc.save());
    admin = responsable;
  }, 60000);
  afterAll(async () => { if (basePruebas) await basePruebas.cerrar(); });
  async function crear(extra = {}) {
    const id = crypto.randomUUID().toUpperCase();
    const envio = { envioId: id, codigo: `COT-01-${id}`, empresaId: 910001, estado: 'PRESENTADA', gestion: 2026, mes: 9,
      presentadoEn: '2026-10-30T18:30:00-04:00', creadoEn: '2026-10-30T10:00:00-04:00', dependientes: 1, aporte: '330.01', complementarios: '0.00', recargos: '0.00', total: '330.01', ...extra };
    return recibirEnvio(envio, [], { recibidoEn: new Date(envio.presentadoEn) });
  }
  async function completar(id) {
    let d = await s.detalle(id, admin);
    for (const tipo of ['COT01', 'PLANILLAS', 'PAGO', 'GESTORA', 'PAGO_GESTORA']) {
      d = await s.verificar(id, { revision: d.revision, tipo, verificado: true, pago: { banco: 'Banco QA', comprobante: `QA-${id}-${tipo}`, fechaPago: '2026-10-30', fechaPresencial: '2026-11-01', monto: '330.01' } }, admin);
    }
    return d;
  }
  const decision = (d, tipo = 'APROBADA', motivo = '') => ({ revision: d.revision, tipo, motivo, confirmado: true, claveOperacion: crypto.randomUUID() });
  async function revisarParaRechazo(d) {
    for (const r of d.requisitos.filter(r => r.estadoRevision === 'EN_REVISION')) {
      d = await s.verificar(d.id, { revision: d.revision, tipo: r.tipo, verificado: false, faltante: true, observaciones: 'Documento no presentado en QA' }, admin);
    }
    return d;
  }

  test('API exige autenticación y el servidor rechaza permisos insuficientes', async () => {
    expect((await request(app).get('/gp/declaraciones')).status).toBe(401);
    const tokenPortal = require('jsonwebtoken').sign({ sub: 'empleador-910001', rolCodigo: 'PORTAL_EMPLEADOR' }, require('../../config/env').jwtSecret);
    expect((await request(app).get('/gp/declaraciones').set('Authorization', `Bearer ${tokenPortal}`)).status).toBe(403);
    expect((await request(app).get('/gp/declaraciones?q[]=invalido').set('Authorization', `Bearer ${token}`)).status).toBe(400);
    const d = await crear();
    const t = require('jsonwebtoken').sign({ sub: consulta.id, rolCodigo: 'admin' }, require('../../config/env').jwtSecret);
    expect((await request(app).post(`/gp/${d.id}/decision`).set('Authorization', `Bearer ${t}`).send(decision(d))).status).toBe(403);
    expect(await p.eventoGestion.count({ where: { operacion: 'ESCRITURA_DENEGADA' } })).toBeGreaterThan(0);
  });
  test('recepción idempotente, sin borradores, sin reemplazar versiones ni comprobantes presenciales', async () => {
    const d = await crear();
    expect(d.estado).toBe('PENDIENTE');
    await expect(crear({ estado: 'BORRADOR' })).rejects.toThrow('efectivamente presentado');
    const { resumen } = await s.listar({}, admin); expect(resumen.pendientes).toBe(resumen.dentro + resumen.mora);
    const codigo = await s.buscar(d.codigo, admin); expect(codigo.id).toBe(d.id);
    await expect(s.buscar(d.codigo.slice(0, -1), admin)).rejects.toMatchObject({ status: 404 });
  });
  test('historial operativo conserva decisiones, motivos y autores, y omite datos técnicos y repeticiones', async () => {
    let d = await crear();
    const adicional = crypto.randomUUID();
    d = await s.cambiarExcepcional(d.id, { revision: d.revision, excepcional: true, justificacion: '' }, admin);
    for (let i = 0; i < 2; i++) {
      d = await s.cambiarExcepcional(d.id, { revision: d.revision, excepcional: true, justificacion: 'Dos planillas por cambio de sede' }, admin);
    }
    d = await s.verificar(d.id, { revision: d.revision, tipo: 'PLANILLAS', instancia: adicional, accion: 'AGREGAR', verificado: false }, admin);
    for (let i = 0; i < 2; i++) {
      d = await s.verificar(d.id, { revision: d.revision, tipo: 'PLANILLAS', instancia: adicional, verificado: true }, admin);
    }
    d = await s.verificar(d.id, { revision: d.revision, tipo: 'PLANILLAS', instancia: adicional, verificado: false, inconsistencia: true,
      observaciones: 'La nómina adicional no corresponde al período' }, { id: 910003 });
    d = await s.verificar(d.id, { revision: d.revision, tipo: 'PLANILLAS', instancia: adicional, accion: 'RETIRAR', verificado: false, confirmarRetiro: true }, admin);
    d = await revisarParaRechazo(d);
    d = await s.decidir(d.id, decision(d, 'RECHAZADA', 'La documentación del período está incompleta'), admin);
    await p.eventoGestion.createMany({ data: ['CONSULTAR_DOCUMENTO', 'COMPROBANTE_DUPLICADO', 'OPERACION_RECHAZADA'].map(operacion => ({
      declaracionId: d.id, usuarioId: admin.id, operacion, resultado: 'MARCA_TECNICA_QA',
    })) });

    const tokenConsulta = require('jsonwebtoken').sign({ sub: consulta.id }, require('../../config/env').jwtSecret);
    const ver = (pagina = 1) => request(app).get(`/gp/${d.id}/historial?pagina=${pagina}`).set('Authorization', `Bearer ${tokenConsulta}`);
    expect((await request(app).get(`/gp/${d.id}/historial`)).status).toBe(401);
    const primera = await ver();
    expect(primera.status).toBe(200);
    expect(primera.body.data).toMatchObject({ estado: 'RECHAZADA', excepcional: true, revision: d.revision, pagina: 1, paginas: 2 });
    expect(primera.body.data.entradas).toHaveLength(12);
    expect(primera.body.data.entradas[0]).toMatchObject({ titulo: 'Se rechazó la declaración.', funcionario: 'Revisor QA',
      detalle: { etiqueta: 'Motivo', texto: 'La documentación del período está incompleta' } });
    const ultima = (await ver(99)).body.data;
    expect(ultima.pagina).toBe(2);
    const entradas = [...primera.body.data.entradas, ...ultima.entradas];
    expect(entradas.filter(e => e.documento === 'Planillas de sueldos N.º 2').map(e => e.titulo)).toEqual([
      'Se retiró un documento adicional.', 'Se rechazó el documento.', 'Se aceptó el documento.', 'Se agregó un documento adicional.',
    ]);
    expect(entradas.find(e => e.estadoAnterior)).toMatchObject({ estadoAnterior: 'Aceptado', funcionario: 'Segundo revisor QA',
      detalle: { etiqueta: 'Motivo', texto: 'La nómina adicional no corresponde al período' } });
    expect(entradas.filter(e => e.detalle?.etiqueta === 'Justificación')).toEqual([expect.objectContaining({
      titulo: 'Se guardó la justificación del caso excepcional.', detalle: { etiqueta: 'Justificación', texto: 'Dos planillas por cambio de sede' },
    })]);
    const contenido = JSON.stringify(entradas);
    for (const valor of [d.id, adicional, 'usuarioId', 'operacion', 'MARCA_TECNICA_QA', 'VERIFICAR_']) expect(contenido).not.toContain(valor);
    const auditoria = () => request(app).get(`/gp/${d.id}/auditoria`);
    expect((await auditoria().set('Authorization', `Bearer ${tokenConsulta}`)).status).toBe(403);
    const tecnica = await auditoria().set('Authorization', `Bearer ${token}`);
    expect(tecnica.status).toBe(200);
    expect(tecnica.body.data.filter(e => e.resultado.includes('MARCA_TECNICA_QA'))).toHaveLength(3);
  });
  test('la API fija banco y recepción en Bolivia, ignora valores del cliente y conserva la recepción original', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-18T02:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'] });
    try {
      const nuevo = await crear();
      let d = await s.detalle(nuevo.id, admin);
      const enviar = async pago => request(app).post(`/gp/${d.id}/verificaciones`).set('Authorization', `Bearer ${token}`)
        .send({ revision: d.revision, tipo: 'PAGO', verificado: true, pago });
      const r = await enviar({ banco: 'Banco no autorizado', fechaPresencial: '1900-01-01', comprobante: 'FECHA-QA', fechaPago: '2026-11-16', monto: '330.01' });
      expect(r.status).toBe(200); d = r.body.data;
      expect(d.pagoVerificado).toMatchObject({ banco: 'Banco Unión S.A.', fechaPresencial: '2026-11-17', fechaPago: '2026-11-16' });
      expect(d.parametrosPago).toMatchObject({ banco: 'Banco Unión S.A.', fechaServidor: '2026-11-18T02:00:00.000Z' });
      jest.setSystemTime(new Date('2026-11-19T02:00:00Z'));
      const consulta = await s.buscar(d.codigo, admin);
      expect(consulta.pagoVerificado.fechaPresencial).toBe('2026-11-17');
      const segunda = await enviar({ comprobante: 'FECHA-QA', fechaPago: '2026-11-16', monto: '330.01' });
      expect(segunda.status).toBe(200); d = segunda.body.data;
      expect(d.pagoVerificado.fechaPresencial).toBe('2026-11-17');
      const futura = await enviar({ comprobante: 'FECHA-QA', fechaPago: '2026-11-20', monto: '330.01' });
      expect(futura.status).toBe(400);
      expect((await s.detalle(d.id, admin)).pagoVerificado.fechaPago).toBe('2026-11-16');
    } finally { jest.useRealTimers(); }
  });
  test('reintentos del mismo envío no duplican y cambios en el archivo se detectan', async () => {
    const envio = { envioId: crypto.randomUUID(), codigo: `COT-01-${crypto.randomUUID().toUpperCase()}`, empresaId: 910001, estado: 'PRESENTADA', gestion: 2026, mes: 9,
      presentadoEn: '2026-10-30T18:00:00-04:00', creadoEn: '2026-10-30', dependientes: 1, aporte: '330.01', complementarios: '0.00', recargos: '0.00', total: '330.01' };
    const archivos = [{ tipo: 'COT01', originalname: 'cot.pdf', buffer: pdf }];
    const primero = await recibirEnvio(envio, archivos); const repetido = await recibirEnvio(envio, archivos); expect(repetido.id).toBe(primero.id);
    await expect(recibirEnvio({ ...envio, total: '331.00' }, archivos)).rejects.toMatchObject({ status: 409 });
    await expect(recibirEnvio(envio, [{ ...archivos[0], buffer: Buffer.from('distinto') }])).rejects.toMatchObject({ status: 409 });
    await expect(recibirEnvio({ ...envio, envioId: crypto.randomUUID(), codigo: `COT-01-${crypto.randomUUID().toUpperCase()}` }, [{ ...archivos[0], tipo: 'PAGO' }])).rejects.toThrow('presenciales');
  });
  test('pago tardío activa liquidación obligatoria; importe distinto bloquea', async () => {
    const nuevo = await crear(); let d = await completar(nuevo.id);
    d = await s.verificar(d.id, { revision: d.revision, tipo: 'PAGO', verificado: true, pago: { banco: 'Banco QA', comprobante: 'QA-2', fechaPago: '2026-11-01', fechaPresencial: '2026-11-01', monto: '330.01' } }, admin);
    expect(d.situacion).toMatchObject({ presentacionTardia: false, pagoTardio: true });
    expect(d.requisitos.find(r => r.tipo === 'LIQUIDACION').aplica).toBe(true);
    expect(d.impedimentos).toContain(require('./reglas').mensajeDocumentosPendientes);
    await expect(s.decidir(d.id, decision(d), admin)).rejects.toMatchObject({ status: 422 });
  });
  test('bloquea expediente incompleto; rechazo justificado se conserva sin recibo', async () => {
    let d = await s.detalle((await crear()).id, admin);
    await expect(s.decidir(d.id, decision(d), admin)).rejects.toMatchObject({ status: 422 });
    await expect(s.decidir(d.id, decision(d, 'RECHAZADA', 'Falta COT-01'), admin)).rejects.toMatchObject({ code: 'documentos_pendientes' });
    d = await revisarParaRechazo(d);
    for (const motivo of ['', ' \t\n ']) {
      const invalido = await request(app).post(`/gp/${d.id}/decision`).set('Authorization', `Bearer ${token}`).send(decision(d, 'RECHAZADA', motivo));
      expect(invalido.status).toBe(422);
      expect(invalido.body.error.code).toBe('motivo_rechazo_requerido');
    }
    const r = await s.decidir(d.id, decision(d, 'RECHAZADA', 'Falta COT-01'), admin);
    expect(r.estado).toBe('RECHAZADA'); expect(r.decision.funcionario).toBe('Revisor QA'); expect(r.decision.recibo).toBeNull();
    await expect(s.verificar(d.id, { revision: r.revision, tipo: 'GESTORA', verificado: true }, admin)).rejects.toMatchObject({ status: 409 });
    await expect(p.decisionGestion.update({ where: { declaracionId: d.id }, data: { funcionario: 'Otro' } })).rejects.toThrow('inmutable');
  });
  test('aprobación con recibo inmutable, idempotencia y consulta histórica', async () => {
    const nuevo = await crear(); const d = await completar(nuevo.id); expect(d.impedimentos).toEqual([]);
    const operacion = decision(d); const r = await s.decidir(d.id, operacion, admin);
    expect(r.estado).toBe('APROBADA'); expect(r.decision.recibo.numero).toMatch(/^REC-/);
    expect((await s.decidir(d.id, operacion, admin)).decision.fecha).toBe(r.decision.fecha);
    expect(await p.reciboGestion.count()).toBe(1);
    expect((await s.recuperarRecibo(d.id, admin)).contenido.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await s.listar({ q: d.codigo }, admin)).total).toBe(0);
    expect((await s.listar({ empresaId: 910001, estado: 'APROBADA' }, consulta)).registros.some(x => x.id === d.id)).toBe(true);
  });
  test('dos decisiones simultáneas: sólo una gana y la otra recibe conflicto', async () => {
    const nuevo = await crear(); const d = await completar(nuevo.id);
    const resultados = await Promise.allSettled([s.decidir(d.id, decision(d), admin), s.decidir(d.id, decision(d, 'RECHAZADA', 'Inconsistencia'), admin)]);
    expect(resultados.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.find(r => r.status === 'rejected').reason.status).toBe(409);
    expect(await p.decisionGestion.count({ where: { declaracionId: d.id } })).toBe(1);
  });
  test('historial sólo de la empresa seleccionada; paginación y filtros de recepción', async () => {
    const otra = await crear({ empresaId: 910002, presentadoEn: '2026-11-01T01:00:00-04:00' });
    const r = await s.listar({ empresaId: 910002 }, consulta); expect(r.registros).toHaveLength(1); expect(r.registros[0].id).toBe(otra.id);
    const mora = await s.listar({ categoria: 'mora', fechas: 'rango', desde: '2026-11-01', hasta: '2026-11-01' }, admin);
    expect(mora.registros.some(d => d.id === otra.id)).toBe(true);
    await expect(s.listar({ desde: '2026-11-02', hasta: '2026-11-01' }, admin)).rejects.toThrow('fecha inicial');
    await expect(s.archivo(otra.id, 'archivo-de-otra-empresa', admin)).rejects.toMatchObject({ status: 404 });
  });
  test('la consulta pagina en servidor y los contadores no se limitan a 25 filas', async () => {
    const base = await crear();
    await p.declaracionGestion.createMany({ data: Array.from({ length: 27 }, (_, i) => ({
      envioId: `PAGINACION-${i}`, codigo: `COT-01-PAGINACION-${String(i).padStart(2, '0')}`, empresaId: 910001,
      periodo: base.periodo, recibidoEn: new Date(`2026-10-${String(i + 1).padStart(2, '0')}T10:00:00-04:00`),
      diaPresentacion: '2026-10-01', fechaLimite: '2026-10-30', total: base.total, datos: base.datos,
    })) });
    const primera = await s.listar({ q: 'COT-01-PAGINACION', pagina: 1 }, admin), segunda = await s.listar({ q: 'COT-01-PAGINACION', pagina: 2 }, admin);
    expect(primera.total).toBe(27); expect(primera.registros).toHaveLength(25); expect(segunda.registros).toHaveLength(2);
    expect(primera.resumen.pendientes).toBe(27); expect(primera.registros[0].codigo).toBe('COT-01-PAGINACION-26');
    expect(primera.registros.some(a => segunda.registros.some(b => a.id === b.id))).toBe(false);
  });
  test('archivo corrupto no se incorpora ni verifica; una inconsistencia bloquea aprobación', async () => {
    const nuevo = await crear(); let d = await completar(nuevo.id);
    await expect(s.validarArchivo({ buffer: Buffer.from('%PDF-invalido'), originalname: 'roto.pdf' })).rejects.toThrow('corrupto');
    d = await s.verificar(d.id, { revision: d.revision, tipo: 'GESTORA', verificado: false, inconsistencia: true, observaciones: 'No coincide' }, admin);
    await expect(s.decidir(d.id, decision(d), admin)).rejects.toMatchObject({ status: 422 });
  });
  test('motivos documentales pertenecen al expediente y no inventan faltantes', async () => {
    const nuevo = await crear(); let d = await completar(nuevo.id);
    expect(d.impedimentos).toEqual([]);
    const rechazar = observaciones => request(app).post(`/gp/${d.id}/verificaciones`).set('Authorization', `Bearer ${token}`)
      .send({ revision: d.revision, tipo: 'GESTORA', verificado: false, faltante: true, observaciones });
    for (const motivo of ['', ' \t\n ']) {
      const invalido = await rechazar(motivo);
      expect(invalido.status).toBe(422);
      expect(invalido.body.error.code).toBe('motivo_documental_requerido');
    }
    d = (await rechazar(' No se presentó el formulario. ')).body.data;
    expect(d.impedimentos).toEqual(['Formulario de la Gestora: documento rechazado']);
    expect(d.requisitos.find(r => r.tipo === 'GESTORA').verificacion.observaciones).toBe('No se presentó el formulario.');
    expect(d.requisitos.find(r => r.tipo === 'LIQUIDACION').estadoRevision).toBe('NO_APLICA');
    const otro = await crear(); expect((await s.detalle(otro.id, admin)).requisitos.every(r => !r.verificacion?.faltante)).toBe(true);
    d = await s.verificar(d.id, { revision: d.revision, tipo: 'GESTORA', verificado: true }, admin);
    expect(d.impedimentos).toEqual([]);
  });

  test('el caso excepcional conserva documentos independientes y exige explicación y revisión completa', async () => {
    let d = await completar((await crear()).id);
    const a = crypto.randomUUID(), b = crypto.randomUUID(), vacio = crypto.randomUUID();
    const modificar = (instancia, datos) => s.verificar(d.id, { revision: d.revision, tipo: 'PLANILLAS', instancia, verificado: false, ...datos }, admin);
    await expect(modificar(a, { accion: 'AGREGAR' })).rejects.toThrow('Active el caso excepcional');
    d = await s.cambiarExcepcional(d.id, { revision: d.revision, excepcional: true, justificacion: '' }, admin);
    await expect(s.decidir(d.id, decision(d, 'RECHAZADA', 'Rechazo de prueba'), admin)).rejects.toThrow('explicación');
    d = await s.cambiarExcepcional(d.id, { revision: d.revision, excepcional: true, justificacion: ' Nóminas de dos fuentes. ' }, admin);
    d = await modificar(a, { accion: 'AGREGAR' });
    d = await modificar(vacio, { accion: 'AGREGAR' });
    d = await modificar(b, { accion: 'AGREGAR' });
    await expect(modificar('principal', { accion: 'RETIRAR', confirmarRetiro: true })).rejects.toMatchObject({ status: 409 });
    d = await modificar(vacio, { accion: 'RETIRAR' });
    d = await modificar(a, { verificado: true, observaciones: 'Primera nómina' });
    await expect(s.decidir(d.id, decision(d, 'RECHAZADA', 'Rechazo de prueba'), admin)).rejects.toMatchObject({ code: 'documentos_pendientes' });
    await expect(s.decidir(d.id, decision(d), admin)).rejects.toMatchObject({ code: 'documentos_pendientes' });
    await expect(modificar(b, { faltante: true })).rejects.toMatchObject({ code: 'motivo_documental_requerido' });
    d = await modificar(b, { faltante: true, observaciones: 'La matriz de trabajadores no llegó' });
    const documentos = d.requisitos.find(r => r.tipo === 'PLANILLAS').adicionales;
    expect(documentos.map(v => [v.instancia, v.verificado, v.faltante])).toEqual([[a, true, false], [b, false, true]]);
    expect(d.justificacionExcepcional).toBe('Nóminas de dos fuentes.');
    const desactivar = confirmarArchivo => s.cambiarExcepcional(d.id, { revision: d.revision, excepcional: false, justificacion: '', confirmarArchivo }, admin);
    await expect(desactivar(true)).rejects.toThrow('Retire individualmente');
    await expect(modificar(a, { accion: 'RETIRAR' })).rejects.toMatchObject({ status: 409 });
    d = await modificar(a, { accion: 'RETIRAR', confirmarRetiro: true });
    d = await modificar(b, { accion: 'RETIRAR', confirmarRetiro: true });
    const otroVacio = crypto.randomUUID();
    d = await modificar(otroVacio, { accion: 'AGREGAR' });
    await expect(desactivar(false)).rejects.toMatchObject({ status: 409 });
    d = await desactivar(true);
    expect(d.requisitos.find(r => r.tipo === 'PLANILLAS').adicionales).toEqual([]);
    expect(d.verificaciones.filter(v => v.retirado)).toHaveLength(4);
    expect(d.verificaciones.some(v => v.instancia === a && v.observaciones === 'Primera nómina')).toBe(true);
    expect((await s.auditoria(d.id, 1, admin)).some(e => e.resultado.includes('Nóminas de dos fuentes.'))).toBe(true);
  });

  test('HTTP y PostgreSQL bloquean ambas decisiones sin explicación persistida y conservan la trazabilidad al desactivar', async () => {
    let d = await s.detalle((await crear()).id, admin);
    const escribir = (ruta, body) => request(app).post(`/gp/${d.id}/${ruta}`).set('Authorization', `Bearer ${token}`).send(body);
    const excepcional = (activo, justificacion, confirmarArchivo = false) => escribir('caso-excepcional', { revision: d.revision, excepcional: activo, justificacion, confirmarArchivo });
    const error = { code: 'explicacion_excepcional_requerida', message: 'Debe registrar una explicación del caso excepcional antes de aprobar o rechazar la declaración.' };
    expect((await excepcional(true, ' \t\n ')).body.error).toMatchObject(error);
    const activado = await excepcional(true, '');
    expect(activado.status).toBe(200);
    d = activado.body.data;
    expect(d.justificacionExcepcional).toBeNull();
    for (const tipo of ['APROBADA', 'RECHAZADA']) {
      const respuesta = await escribir('decision', { ...decision(d, tipo, 'Motivo de QA'), justificacion: 'Texto en el cuerpo alternativo' });
      expect(respuesta.status).toBe(422);
      expect(respuesta.body.error).toMatchObject(error);
    }
    expect((await excepcional(true, '\t\n\u00a0')).status).toBe(422);
    await p.declaracionGestion.update({ where: { id: d.id }, data: { justificacionExcepcional: '\t\n\u00a0' } });
    await expect(p.decisionGestion.create({ data: { declaracionId: d.id, tipo: 'RECHAZADA', claveOperacion: crypto.randomUUID(),
      usuarioId: admin.id, funcionario: 'QA', motivo: 'Rechazo QA', checklist: [] } })).rejects.toThrow(error.message);
    const instancia = crypto.randomUUID();
    const modificar = async datos => {
      const r = await escribir('verificaciones', { revision: d.revision, tipo: 'GESTORA', instancia, verificado: false, ...datos });
      expect(r.status).toBe(200);
      d = r.body.data;
    };
    await modificar({ accion: 'AGREGAR' });
    await modificar({ observaciones: 'Revisión documentada' });
    expect((await excepcional(false, '', true)).status).toBe(422);
    await modificar({ accion: 'RETIRAR', confirmarRetiro: true });
    expect((await excepcional(false, '', true)).body.error).toMatchObject(error);
    const guardado = await excepcional(true, '  Revisión excepcional documentada.  ');
    expect(guardado.status).toBe(200);
    d = guardado.body.data;
    expect(d.justificacionExcepcional).toBe('Revisión excepcional documentada.');
    d = await revisarParaRechazo(d);
    const rechazado = await escribir('decision', decision(d, 'RECHAZADA', 'Motivo de QA'));
    expect(rechazado.status).toBe(200);
    expect(rechazado.body.data.estado).toBe('RECHAZADA');
  });

  test('reserva un identificador global bajo concurrencia, correcciones y retiro', async () => {
    let primera = await crear(); const segunda = await crear({ empresaId: 910002, gestion: 2025, mes: 8 });
    const pago = (d, comprobante, extra = {}) => s.verificar(d.id, { revision: d.revision, tipo: 'PAGO', verificado: true,
      pago: { comprobante, fechaPago: '2026-10-30', monto: '330.01' }, ...extra }, admin);
    const segundoToken = require('jsonwebtoken').sign({ sub: 910003 }, require('../../config/env').jwtSecret);
    const enviar = (d, comprobar, sesion) => request(app).post(`/gp/${d.id}/verificaciones`).set('Authorization', `Bearer ${sesion}`)
      .send({ revision: d.revision, tipo: 'PAGO', verificado: true, pago: { comprobante: comprobar, fechaPago: '2026-10-30', monto: '330.01' } });
    const simultaneas = await Promise.all([enviar(primera, ' 00qa-duplicado ', token), enviar(segunda, '00QA-DUPLICADO', segundoToken)]);
    expect(simultaneas.map(r => r.status).sort()).toEqual([200, 409]);
    expect(simultaneas.find(r => r.status === 409).body.error.code).toBe('comprobante_duplicado');
    primera = simultaneas.find(r => r.status === 200).body.data;
    const otra = await s.detalle(primera.id === segunda.id ? (await crear()).id : segunda.id, admin);
    expect((await s.consultarComprobante(otra.id, { tipo: 'PAGO', instancia: 'principal', comprobante: '00qa-duplicado' }, admin)).disponible).toBe(false);
    expect((await s.consultarComprobante(primera.id, { tipo: 'PAGO', instancia: 'principal', comprobante: '00qa-duplicado' }, admin)).disponible).toBe(true);
    primera = await pago(primera, '00qa-DUPLICADO');
    primera = await pago(primera, '', { verificado: false, inconsistencia: true, observaciones: 'Requiere cotejo' });
    expect(primera.pagoVerificado).toBeNull();
    primera = await pago(primera, '00qa-DUPLICADO');
    expect(primera.pagoVerificado.comprobante).toBe('00qa-DUPLICADO');
    primera = await s.cambiarExcepcional(primera.id, { revision: primera.revision, excepcional: true, justificacion: 'Dos depósitos' }, admin);
    const instancia = crypto.randomUUID();
    primera = await pago(primera, '', { instancia, accion: 'AGREGAR', verificado: false });
    await expect(pago(primera, '00QA-DUPLICADO', { instancia })).rejects.toThrow('esta revisión documental');
    primera = await pago(primera, '00-ARCHIVADO', { instancia });
    primera = await pago(primera, '', { instancia, verificado: false, inconsistencia: true, observaciones: 'Confirmar valor' });
    primera = await pago(primera, '00-ARCHIVADO', { instancia });
    primera = await pago(primera, '', { instancia, accion: 'RETIRAR', verificado: false, confirmarRetiro: true });
    await expect(pago(otra, '00-ARCHIVADO')).rejects.toMatchObject({ code: 'comprobante_duplicado' });
    primera = await pago(primera, '0QA-DUPLICADO');
    await expect(pago(primera, '00QA-DUPLICADO')).rejects.toMatchObject({ code: 'comprobante_duplicado' });
    expect(await p.reservaComprobante.count({ where: { numero: { in: ['0QA-DUPLICADO', '00QA-DUPLICADO', '00-ARCHIVADO'] } } })).toBe(3);
    expect((await s.auditoria(otra.id, 1, admin)).some(e => e.operacion === 'COMPROBANTE_DUPLICADO')).toBe(true);
  });

  test('los pagos de una excepción deben sumar el total exacto antes de emitir un solo recibo', async () => {
    const nuevo = await crear(); let d = await completar(nuevo.id);
    d = await s.cambiarExcepcional(d.id, { revision: d.revision, excepcional: true, justificacion: 'Dos depósitos' }, admin);
    const registrar = (comprobante, monto, extra = {}) => s.verificar(d.id, { revision: d.revision, tipo: 'PAGO', verificado: true,
      pago: { comprobante, fechaPago: '2026-10-30', monto }, ...extra }, admin);
    d = await registrar(d.pagoVerificado.comprobante, '100.00');
    await expect(s.cambiarExcepcional(d.id, { revision: d.revision, excepcional: false, justificacion: '', confirmarArchivo: true }, admin))
      .rejects.toThrow('Regularice la verificación del pago principal');
    const instancia = crypto.randomUUID();
    d = await registrar('', '', { instancia, accion: 'AGREGAR', verificado: false });
    d = await registrar('00-PARCIAL', '230.00', { instancia });
    expect(d.montoAcreditado).toBe('330.00');
    await expect(s.decidir(d.id, decision(d), admin)).rejects.toThrow('importe del comprobante');
    d = await registrar('00-PARCIAL', '230.01', { instancia });
    const resuelta = await s.decidir(d.id, decision(d), admin);
    expect(resuelta.decision.recibo.datos).toMatchObject({ pagado: '330.01', pago: { pagos: [{ monto: '100.00' }, { monto: '230.01' }] } });
    const pdf = await s.recuperarRecibo(d.id, admin);
    expect((await PDFDocument.load(pdf.contenido)).getPageCount()).toBe(2);
    const excel = await s.recuperarRecibo(d.id, admin, false, 'xlsx');
    const workbook = new (require('exceljs').Workbook)();
    await workbook.xlsx.load(excel.contenido);
    expect(workbook.getWorksheet('Comprobantes').getCell('A4').value).toBe('00-PARCIAL');
  });
});
