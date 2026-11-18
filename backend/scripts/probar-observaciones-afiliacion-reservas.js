const path = require('path');
const fs = require('fs');
const assert = require('assert/strict');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const base = process.argv[2];
if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base || '')) throw new Error('Use exclusivamente una copia de revisión');
const conexion = new URL(process.env.DATABASE_URL);
if (decodeURIComponent(conexion.pathname.slice(1)) === base) throw new Error('No probar en la base origen');
conexion.pathname = '/' + base; process.env.DATABASE_URL = conexion.toString();
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const prisma = require('../src/config/prisma-client');
const app = express();
app.use(express.json(), require('../src/middleware/contexto-solicitud').contextoSolicitud);
for (const nombre of ['personas', 'afiliaciones', 'empresas', 'ausencias', 'planificaciones', 'productividad', 'reservas']) app.use('/api/' + nombre, require('../src/modules/' + nombre + '/' + nombre + '.routes'));
app.use('/api/lotes-desvinculacion', require('../src/modules/lotes/lotes.routes'));
app.use(require('../src/middleware/error-handler').errorHandler);
const reparar = fs.readFileSync(path.join(__dirname, '../../deploy/sedes/05_reparar_secuencias_registros.sql'), 'utf8').match(/DO \$repair\$[\s\S]*?END \$repair\$;/)[0];
async function main() {
  const personas = [], lotes = [], reservas = [], bloques = [];
  let empresa, medico, consultorio, ausencia;
  const marca = crypto.randomUUID();
  try {
    const usuario = await prisma.usuario.findFirst({ where: { rol: { codigo: 'admin' } }, include: { rol: true } });
    assert(usuario, 'Se requiere administrador en la copia');
    const sede = await prisma.establecimiento.findFirst({ where: { estado: 'activo' } });
    const otra = await prisma.establecimiento.findFirst({ where: { estado: 'activo', id: { not: sede.id } } });
    const token = s => jwt.sign({ sub: usuario.id, rolId: usuario.rolId, rolCodigo: 'admin', establecimientoId: s }, process.env.JWT_SECRET);
    const api = (metodo, ruta, s = sede.id) => request(app)[metodo]('/api/' + ruta).set('Authorization', 'Bearer ' + token(s));
    empresa = await prisma.empresa.create({ data: { razonSocial: 'EMPRESA PRUEBA OBSERVACIONES', nit: 'TEST-' + marca,
      direccion: 'PRUEBA', telefono: '1234567', sector: 'SERVICIOS', fechaAfiliacion: new Date('2026-01-01') } });
    const mayusculas = await api('put', 'empresas/' + empresa.id).send({ mpr_representante_legal: 'Ana María Pérez' });
    assert.equal(mayusculas.status, 200, JSON.stringify(mayusculas.body));
    assert.equal(mayusculas.body.data.mpr_representante_legal, 'ANA MARÍA PÉREZ');
    const entrada = (tipo, numero, condicion = 'TRABAJADOR') => ({ tipoDocumento: tipo, numeroDocumento: numero,
      lugarExpedicion: 'LP', nombres: 'PRUEBA', primerApellido: 'OBSERVACIONES', segundoApellido: 'INTEGRA', sexo: 'F', fechaNacimiento: '2026-01-14',
      afiliacionInicial: { enteGestor: 'CNS', condicion, empleadorId: empresa.id, numeroPatronal: '000123-OBS', fechaInicio: '2026-01-15' } });
    // Forzar un contador atrasado sólo en la copia, para comprobar el 409 real.
    await prisma.$executeRawUnsafe("SELECT setval('personas_per_id_seq', 1, true)");
    const conflicto = await api('post', 'personas').send(entrada('CE', 'TEST-' + marca));
    assert.equal(conflicto.status, 400); // caracteres inválidos: ni siquiera llega a una inserción
    const conflictoPk = await api('post', 'personas').send(entrada('CE', '998' + Date.now()));
    assert.equal(conflictoPk.status, 409, JSON.stringify(conflictoPk.body));
    assert.equal(conflictoPk.body.error.code, 'secuencia_desactualizada');
    await prisma.$executeRawUnsafe(reparar);
    for (const [tipo, numero] of [['CE', '2937165'], ['CI', '65686967'], ['CN', '4546878'], ['CN', '29764592']]) {
      assert.equal(await prisma.persona.count({ where: { tipoDocumento: tipo, numeroDocumento: numero } }), 0, 'Los documentos de prueba ya existen en la copia');
      const respuesta = await api('post', 'personas').send(entrada(tipo, numero, tipo === 'CN' ? 'DERECHOHABIENTE' : 'TRABAJADOR'));
      assert.equal(respuesta.status, 201, JSON.stringify(respuesta.body)); personas.push(respuesta.body.data.id);
      const a = await prisma.afiliacion.findFirst({ where: { personaId: respuesta.body.data.id } });
      assert.equal(a.numeroPatronal, '000123-OBS'); assert.equal(a.condicion, tipo === 'CN' ? 'DERECHOHABIENTE' : 'TRABAJADOR'); assert.equal(a.sedeId, sede.id);
      const buscar = await api('get', 'personas/verificar-derechos?tipoDocumento=AUTO&numeroDocumento=' + numero);
      assert.equal(buscar.status, 200); assert.equal(buscar.body.data.paciente.id, respuesta.body.data.id);
    }
    const antes = await prisma.persona.count();
    const invalida = entrada('CI', '991' + Date.now()); delete invalida.afiliacionInicial.empleadorId;
    assert.equal((await api('post', 'personas').send(invalida)).status, 400); assert.equal(await prisma.persona.count(), antes);
    const foranea = await api('post', 'personas', otra.id).send(entrada('CI', '992' + Date.now()));
    assert.equal(foranea.status, 201, JSON.stringify(foranea.body)); personas.push(foranea.body.data.id);
    const mats = await prisma.persona.findMany({ where: { id: { in: personas } }, select: { matricula: true } });
    assert.equal(new Set(mats.map(p => p.matricula)).size, personas.length, 'Matrículas únicas incluso entre sucursales');
    let lote = (await api('post', 'lotes-desvinculacion').send({ empresaId: empresa.id, causalPorDefecto: 'RENUNCIA', fechaPorDefecto: '2026-11-18' }));
    assert.equal(lote.status, 201, JSON.stringify(lote.body)); lote = lote.body.data; lotes.push(lote.id);
    const candidatos = await api('get', 'lotes-desvinculacion/' + lote.id + '/candidatos');
    assert.equal(candidatos.status, 200, JSON.stringify(candidatos.body)); assert.equal(candidatos.body.data.total, 2);
    assert.deepEqual(new Set(candidatos.body.data.items.map(p => p.id)), new Set(personas.slice(0, 2)));
    const ruta = 'lotes-desvinculacion/' + lote.id + '/detalles';
    const rechazada = await api('post', ruta).send({ personaIds: [personas[0], foranea.body.data.id] });
    assert.equal(rechazada.status, 400, JSON.stringify(rechazada.body)); assert.equal(await prisma.detalleLoteDesvinculacion.count({ where: { loteId: lote.id } }), 0);
    for (let n = 0; n < 2; n++) {
      const seleccion = await api('post', ruta).send({ personaIds: personas.slice(0, 2) });
      assert.equal(seleccion.status, 201, JSON.stringify(seleccion.body)); assert.equal(seleccion.body.data.detalles.length, 2); lote = seleccion.body.data;
    }
    const revisar = await api('post', 'lotes-desvinculacion/' + lote.id + '/revisar').send({});
    assert.equal(revisar.body.data.listoParaProcesar, true);
    assert.equal((await api('delete', ruta + '/' + lote.detalles[0].id)).status, 204);
    assert.equal(await prisma.detalleLoteDesvinculacion.count({ where: { loteId: lote.id } }), 1);
    const especialidad = await prisma.especialidad.findFirst();
    medico = await prisma.medico.create({ data: { sedeId: sede.id, establecimientoId: sede.id, especialidadId: especialidad.id,
      ci: marca, nombre: 'Carlos Alberto', apellidoPaterno: 'Mendoza PRUEBA', apellidoMaterno: 'PRUEBA', registroProfesional: marca, telefono: '1234567', email: marca + '@example.invalid' } });
    consultorio = await prisma.consultorio.create({ data: { sedeId: sede.id, establecimientoId: sede.id, especialidadId: especialidad.id, nombre: 'PRUEBA ' + marca, piso: 1, numero: marca } });
    const periodo = `desde=2026-11-17&hasta=2026-11-19&medicoId=${medico.id}`;
    const indicadores = () => api('get', 'productividad/indicadores-periodo?' + periodo);
    assert.equal((await indicadores()).body.data.diasAusenciaMedica, 0);
    const nuevaAusencia = await api('post', 'ausencias').send({ aus_medico_id: medico.id, aus_fecha_desde: '2026-11-17', aus_fecha_hasta: '2026-11-19', aus_tipo: 'enfermedad', aus_motivo: 'Gripe PRUEBA' });
    assert.equal(nuevaAusencia.status, 201, JSON.stringify(nuevaAusencia.body)); ausencia = nuevaAusencia.body.data.aus_id;
    assert.equal((await indicadores()).body.data.diasAusenciaMedica, 3);
    assert.equal((await api('put', 'ausencias/' + ausencia).send({ aus_fecha_desde: '2026-11-18' })).status, 400);
    assert.equal((await api('put', 'ausencias/' + ausencia).send({ aus_medico_id: medico.id + 1 })).status, 400);
    const cambio = await api('put', 'ausencias/' + ausencia).send({ aus_fecha_hasta: '2026-11-18', aus_tipo: 'permiso' });
    assert.equal(cambio.status, 200, JSON.stringify(cambio.body)); assert.equal((await indicadores()).body.data.diasAusenciaMedica, 2);
    const bloque = { establecimientoId: sede.id, especialidadId: especialidad.id, consultorioId: consultorio.id, medicoId: medico.id, fecha: '2026-11-17', horaInicio: '08:00', horaFin: '12:00', duracionCitaMinutos: 30, cuposPresenciales: 6, cuposVirtuales: 2 };
    const ocupado = await api('post', 'planificaciones').send(bloque); assert.equal(ocupado.status, 409); assert.equal(ocupado.body.error.code, 'medico_ausente');
    const valido = await api('post', 'planificaciones').send({ ...bloque, fecha: '2026-11-20' });
    assert.equal(valido.status, 201, JSON.stringify(valido.body)); bloques.push(valido.body.data.pln_id);
    const repetido = await api('post', 'planificaciones').send({ ...bloque, fecha: '2026-11-20' });
    assert.equal(repetido.status, 409); assert.equal(repetido.body.error.code, 'medico_con_solapamiento');
    const reserva = await api('post', 'reservas').send({ personaId: personas[2], planificacionId: valido.body.data.pln_id, hora: '08:00', modalidad: 'presencial' });
    assert.equal(reserva.status, 201, JSON.stringify(reserva.body)); reservas.push(reserva.body.data.rsr_id);
    assert.equal((await prisma.reserva.findUnique({ where: { id: reserva.body.data.rsr_id } })).personaId, personas[2]);
    console.log(JSON.stringify({ registro: 'CE y CI nuevos guardados con afiliación atómica; condición y patronal conservados', documentos: 'Ambos CN encontrados; reserva del paciente correcto', lotes: 'Seleccionar, agregar, reintentar sin duplicar, retirar y revisar; aislamiento por empresa/sede', ausencias: 'Bloqueo de médico/inicio; edición de fin y tipo; indicadores actualizados 0→3→2', planificacion: 'Ausencia rechazada; bloque válido guardado; solapamiento explicado', secuencias: '409 de clave primaria identificado y reparado en copia; sin documento duplicado falso' }, null, 2));
  } finally {
    if (reservas.length) await prisma.reserva.deleteMany({ where: { id: { in: reservas } } });
    if (bloques.length) await prisma.planificacionMedica.deleteMany({ where: { id: { in: bloques } } });
    if (ausencia) await prisma.ausencia.delete({ where: { id: ausencia } });
    if (medico) await prisma.medico.delete({ where: { id: medico.id } });
    if (consultorio) await prisma.consultorio.delete({ where: { id: consultorio.id } });
    if (lotes.length) await prisma.loteDesvinculacion.deleteMany({ where: { id: { in: lotes } } });
    if (personas.length) {
      await prisma.auditoriaAfiliacion.deleteMany({ where: { entidad: 'persona', entidadId: { in: personas } } });
      await prisma.afiliacion.deleteMany({ where: { personaId: { in: personas } } });
      await prisma.persona.deleteMany({ where: { id: { in: personas } } });
    }
    if (empresa) await prisma.empresa.delete({ where: { id: empresa.id } });
    await prisma.$disconnect();
  }
}
main().catch(e => { console.error(e.code === 'ERR_ASSERTION' ? e.stack : (e.code || e.message)); process.exitCode = 1; });
