// Datos sintéticos de desarrollo. Requiere API y PostgreSQL locales; no ejecuta pagos ni aprobaciones.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
require(path.join(root, 'backend/node_modules/dotenv')).config({ path: path.join(root, 'backend/.env') });
assert(['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname), 'Solo base local');
const dir = path.join(root, '.local', 'empresa-qa'); fs.mkdirSync(dir, { recursive: true });
const estadoPath = path.join(dir, 'estado.json');
const estado = fs.existsSync(estadoPath) ? JSON.parse(fs.readFileSync(estadoPath, 'utf8')) : { personas: [], afiliaciones: [] };
estado.usuarios ||= {};
if (estado.cotizaciones) estado.usuarios.cotizaciones = estado.cotizaciones;
const guardar = () => fs.writeFileSync(estadoPath, JSON.stringify(estado, null, 2));
const accesosPath = path.join(dir, 'accesos.json');
const accesos = fs.existsSync(accesosPath) ? JSON.parse(fs.readFileSync(accesosPath, 'utf8')) : {
  afiliaciones: { usuario: 'qa_altiplano_afiliaciones', password: `AfiliacionesQA!${crypto.randomBytes(3).toString('hex')}` },
  cotizaciones: { usuario: 'qa_altiplano_cotizaciones', password: `CotizacionesQA!${crypto.randomBytes(3).toString('hex')}` },
  portal: { patronal: '730-99-9001', password: `PortalAltiplano!${crypto.randomBytes(3).toString('hex')}`, inicial: `InicialQA!${crypto.randomBytes(6).toString('hex')}` }
};
fs.writeFileSync(accesosPath, JSON.stringify(accesos, null, 2), { mode: 0o600 });
const base = process.env.QA_API_URL || 'http://localhost:3011/api';
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname), 'La API QA debe ser local');
let admin;
async function api(ruta, token, body, esperado = 200) {
  const r = await fetch(base + ruta, { method: body === undefined ? 'GET' : 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const b = await r.json();
  if (r.status !== esperado) throw Error(`${ruta}: HTTP ${r.status}: ${b.error?.message || 'respuesta no esperada'}`);
  return b.data;
}
const login = (c) => api('/auth/login', null, { usuario: c.usuario, contrasena: c.password });
const salarios = [
  ['LUIS ALBERTO QA','QUISPE','PRUEBA','M','1984-05-12','GERENTE GENERAL',11200,800,0,0,8],
  ['ANA MARIA QA','MAMANI','PRUEBA','F','1990-08-23','INGENIERA DE OBRAS',7500,450,250,0,8],
  ['CARLA QA','ROJAS','PRUEBA','F','1991-03-17','CONTADORA',5800,400,0,0,8],
  ['MIGUEL QA','FLORES','PRUEBA','M','1994-11-02','TECNICO DE MANTENIMIENTO',4500,300,0,200,8],
  ['JORGE QA','CONDORI','PRUEBA','M','1988-02-14','CHOFER',3600,200,0,200,8],
  ['ELENA QA','VARGAS','PRUEBA','F','1998-07-09','AUXILIAR ADMINISTRATIVA',3500,100,0,0,8],
  ['ROSA QA','CHOQUE','PRUEBA','F','1996-06-22','AUXILIAR DE LIMPIEZA PARCIAL',2400,100,0,0,4],
  ['DANIEL QA','PAREDES','PRUEBA','M','1999-09-18','APOYO LOGISTICO PARCIAL',2800,200,0,0,6]
];
(async () => {
  if (process.env.QA_ADMIN_PASSWORD) {
    admin = (await login({ usuario: process.env.QA_ADMIN_USUARIO || 'admin', password: process.env.QA_ADMIN_PASSWORD })).token;
  } else {
    const sesionPath = path.join(dir, 'sesion-admin.json');
    assert(fs.existsSync(sesionPath), 'Indique QA_ADMIN_PASSWORD para autenticar al administrador local.');
    admin = JSON.parse(fs.readFileSync(sesionPath, 'utf8')).token;
  }
  const roles = await api('/roles', admin);
  const rol = roles.find(r => r.rls_codigo === 'recepcionista'); assert(rol, 'Falta rol recepción');
  const usuarios = await api('/usuarios', admin);
  for (const [tipo, nombre] of [['afiliaciones','AFILIACIONES'], ['cotizaciones','COTIZACIONES']]) {
    if (!estado.usuarios[tipo]) {
      assert(!usuarios.some(u => u.srs_usuario === accesos[tipo].usuario), 'La cuenta QA ya existía sin datos de esta ejecución');
      estado.usuarios[tipo] = await api('/usuarios', admin, { srs_nombre: nombre, srs_apellido: 'ALTIPLANO QA', srs_email: `${tipo}.altiplano.qa@example.invalid`, srs_usuario: accesos[tipo].usuario, srs_contrasena: accesos[tipo].password, srs_rol_id: rol.rls_id, srs_estado: 'activo' }, 201); guardar();
    }
  }
  const sesionAfil = await login(accesos.afiliaciones);
  const sesionCot = await login(accesos.cotizaciones);
  estado.sesionAfiliaciones = sesionAfil.token; estado.sesionCotizaciones = sesionCot.token; guardar();
  if (!estado.empresa) {
    const empresas = await api('/empresas', sesionAfil.token);
    assert(!empresas.some(e => e.mpr_nit === 'QA-20261116-001'), 'NIT QA ya ocupado');
    estado.empresa = await api('/empresas', sesionAfil.token, { mpr_razon_social: 'Servicios Integrales del Altiplano QA S.R.L.', mpr_nit: 'QA-20261116-001', mpr_direccion: 'DOMICILIO FICTICIO DE PRUEBAS QA, LA PAZ', mpr_telefono: '00000000', mpr_sector: 'SERVICIOS', mpr_tipo_empleador: 'PRIVADO', mpr_representante_legal: 'LUIS ALBERTO QUISPE QA (FICTICIO)', mpr_fecha_emision_licencia: '2024-01-15', mpr_fecha_afiliacion: '2026-10-01', mpr_estado: 'activo' }, 201); guardar();
    console.log('Empresa creada mediante Afiliaciones:', estado.empresa.mpr_id);
  }
  const empresaId = estado.empresa.mpr_id;
  for (const [i, s] of salarios.entries()) {
    if (!estado.personas[i]) {
      estado.personas[i] = await api('/personas', sesionAfil.token, { nombres: s[0], primerApellido: s[1], segundoApellido: s[2], sexo: s[3], fechaNacimiento: s[4], tipoDocumento: 'CI', numeroDocumento: `QA2600${String(i + 1).padStart(2,'0')}`, lugarExpedicion: 'LP', nacionalidad: 'Bolivia', direccion: 'DOMICILIO FICTICIO QA', motivo: 'DATOS SINTETICOS PARA PRUEBAS LOCALES; NO CORRESPONDEN A PERSONAS REALES' }, 201); guardar();
    }
    if (!estado.afiliaciones[i]) {
      estado.afiliaciones[i] = await api('/afiliaciones', sesionAfil.token, { personaId: estado.personas[i].id, enteGestor: 'CSCyRA', condicion: 'TRABAJADOR', empleadorId: empresaId, numeroPatronal: accesos.portal.patronal, totalGanado: s[6]+s[7]+s[8]+s[9], cargo: s[5], regional: 'LA PAZ', fechaInicio: '2026-10-01', estado: 'ACTIVA', motivo: 'AFILIACION FICTICIA PARA PRUEBAS LOCALES QA' }, 201); guardar();
    }
  }
  if (!estado.portalHabilitado) {
    const resultado = spawnSync(process.execPath, [path.join(root, 'backend/scripts/habilitar-acceso-portal.js')], { input: JSON.stringify({ empresaId, numeroPatronal: accesos.portal.patronal, passwordInicial: accesos.portal.inicial }), encoding: 'utf8', windowsHide: true });
    assert.equal(resultado.status, 0, resultado.stderr || resultado.stdout);
    estado.portalHabilitado = true; guardar();
  }
  if (!estado.passwordCambiado) {
    const inicial = await api('/portal-empleador/auth', null, { numeroPatronal: accesos.portal.patronal, contrasena: accesos.portal.inicial });
    assert.equal(inicial.debeCambiarPassword, true);
    await api(`/portal-empleador/empresas/${empresaId}/mis-declaraciones`, inicial.token, undefined, 403);
    const cambio = await api('/portal-empleador/cambiar-password', inicial.token, { passwordActual: accesos.portal.inicial, passwordNuevo: accesos.portal.password });
    assert.equal(cambio.debeCambiarPassword, false);
    estado.passwordCambiado = true; guardar();
  }
  const patronal = await api('/portal-empleador/auth', null, { numeroPatronal: accesos.portal.patronal, contrasena: accesos.portal.password });
  estado.sesionPortal = patronal.token;
  estado.periodos = await api(`/portal-empleador/empresas/${empresaId}/periodos-sugeridos`, patronal.token);
  const sugerido = estado.periodos.periodoSugerido || estado.periodo || estado.periodos.periodos?.at(-1);
  assert(sugerido, 'No existe un período disponible para consultar la nómina QA');
  estado.periodo = { gestion: sugerido.gestion, mes: sugerido.mes };
  const nomina = await api(`/portal-empleador/empresas/${empresaId}/autogenerar-planilla?gestion=${sugerido.gestion}&mes=${sugerido.mes}`, patronal.token);
  assert.equal(nomina.trabajadores.length, 8, 'Afiliaciones no se refleja en la nómina');
  estado.nominaAutogenerada = nomina;
  estado.trabajadores = nomina.trabajadores.map(t => {
    const i = estado.personas.findIndex(p => t.ci.startsWith(p.numeroDocumento)); assert(i >= 0, 'Identidad no reconocida');
    const s = salarios[i]; assert.equal(t.totalGanado, s[6]+s[7]+s[8]+s[9]);
    return { ...t, haberBasico: s[6], bonoAntiguedad: s[7], bonoProduccion: s[8], trabajoExtraordinario: s[9], horasDia: s[10] };
  });
  const cot = await api('/cotizaciones/gestion-planillas/sesion', sesionCot.token);
  assert.equal(cot.puedeRevisar, true);
  guardar();
  console.log(JSON.stringify({ empresaId, patronal: accesos.portal.patronal, personas: estado.personas.length, afiliaciones: estado.afiliaciones.length, origenNomina: nomina.origenDatos, periodo: estado.periodo, puedeRevisar: cot.puedeRevisar }));
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
