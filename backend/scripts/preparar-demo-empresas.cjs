// Demo local por las API del sistema. No altera expedientes ni accesos anteriores.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
require('../node_modules/dotenv').config({ path: path.join(root, 'backend/.env') });
const db = new URL(process.env.DATABASE_URL);
assert(['localhost', '127.0.0.1'].includes(db.hostname) && db.pathname === '/integra', 'Esta demo requiere la base integra local.');
assert.equal(process.env.DEMO_CICLO_LOCAL, '1', 'Ejecute con DEMO_CICLO_LOCAL=1: crea datos sintéticos y un pago parcial simulado.');
const base = process.env.QA_API_URL || 'http://localhost:3011/api';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Se requiere la API local.');
const p = require('../src/config/prisma-client');
const { Prisma } = require('../node_modules/@prisma/client');
const { PDFDocument } = require('../node_modules/pdf-lib');
const { diaBolivia } = require('../src/modules/gestion-planillas/reglas');
const local = path.join(root, '.local/demo-empresas'); fs.mkdirSync(local, { recursive: true });
const archivoEstado = path.join(local, 'estado.json'), archivoAccesos = path.join(local, 'accesos.json');
const estado = fs.existsSync(archivoEstado) ? JSON.parse(fs.readFileSync(archivoEstado, 'utf8')) : { empresas: {} };
const accesos = fs.existsSync(archivoAccesos) ? JSON.parse(fs.readFileSync(archivoAccesos, 'utf8')) : {};
const guardar = () => {
  fs.writeFileSync(archivoEstado, JSON.stringify(estado, null, 2));
  fs.writeFileSync(archivoAccesos, JSON.stringify(accesos, null, 2), { mode: 0o600 });
};
const definiciones = [
  { clave: 'textiles', nit: '2034567890', nombre: 'Industrias Textiles Bolivia S.R.L.', patronal: '730-99-9002', escenario: 'BORRADOR',
    salarios: [[6000,500,300,8], [4200,200,0,8], [3400,100,0,8], [2400,100,0,4], [2900,100,0,6]] },
  { clave: 'agropecuaria', nit: '3045678901', nombre: 'Agropecuaria Oriental S.A.', patronal: '730-99-9003', escenario: 'PENDIENTE',
    salarios: [[7000,500,200,8], [4100,200,200,8], [3500,100,0,8], [2500,200,0,4], [3000,0,0,6]] },
  { clave: 'software', nit: '4056789012', nombre: 'ABC Software SRL', patronal: '730-99-9004', escenario: 'PARCIAL',
    salarios: [[9000,500,500,8], [6500,300,200,8], [4500,300,0,8], [3200,100,0,8], [2400,100,0,4]] },
];
async function api(ruta, token, cuerpo, esperado = 200) {
  const r = await fetch(base + ruta, { method: cuerpo === undefined ? 'GET' : 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(60000) });
  const b = await r.json();
  assert.equal(r.status, esperado, `${ruta}: ${b.error?.message || r.status}`); return b.data;
}
async function descargar(ruta, token, destino, metodo = 'GET') {
  const r = await fetch(base + ruta, { method: metodo, headers: { Authorization: `Bearer ${token}`, ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}) }, body: metodo === 'POST' ? '{}' : undefined, signal: AbortSignal.timeout(60000) });
  assert.equal(r.status, 200, `Descarga ${ruta}: ${r.status}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  if (destino.endsWith('.pdf')) assert((await PDFDocument.load(bytes)).getPageCount() > 0);
  fs.writeFileSync(destino, bytes); return bytes;
}
async function autenticarInstitucional() {
  let credencial;
  if (process.env.QA_ADMIN_PASSWORD) credencial = { usuario: process.env.QA_ADMIN_USUARIO || 'admin', password: process.env.QA_ADMIN_PASSWORD };
  else {
    const qaPath = path.join(root, '.local/empresa-qa/accesos.json');
    if (fs.existsSync(qaPath)) credencial = JSON.parse(fs.readFileSync(qaPath, 'utf8')).cotizaciones;
    else throw Error('Indique QA_ADMIN_USUARIO y QA_ADMIN_PASSWORD, o conserve el acceso institucional local de Altiplano QA.');
  }
  const sesion = await api('/auth/login', null, { usuario: credencial.usuario, contrasena: credencial.password });
  return sesion.token;
}
async function respaldo() {
  if (estado.respaldo) { assert(fs.existsSync(estado.respaldo), 'Falta el respaldo de esta preparación.'); return; }
  const destino = path.join(local, `antes-demo-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
  const pgdump = process.env.PG_DUMP || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin/pg_dump.exe' : 'pg_dump');
  const r = spawnSync(pgdump, ['-h', db.hostname, '-p', db.port || '5432', '-U', decodeURIComponent(db.username), '-d', 'integra', '-Fc', '-f', destino], { env: { ...process.env, PGPASSWORD: decodeURIComponent(db.password) }, windowsHide: true, encoding: 'utf8' });
  assert.equal(r.status, 0, r.error?.message || 'No se pudo crear el respaldo local previo.');
  estado.respaldo = destino; guardar();
}
async function habilitar(def, e) {
  let cuenta = await p.accesoPortal.findUnique({ where: { empresaId: e.id }, select: { numeroPatronal: true, debeCambiarPassword: true } });
  if (cuenta) assert(accesos[def.clave] && cuenta.numeroPatronal === accesos[def.clave].patronal, 'La empresa tiene otro acceso; no se reemplazó.');
  else {
    accesos[def.clave] ||= { empresa: def.nombre, patronal: def.patronal, inicial: `TemporalDemo!${crypto.randomBytes(8).toString('hex')}`, password: `${def.clave}Demo!${crypto.randomBytes(4).toString('hex')}` };
    guardar();
    const r = spawnSync(process.execPath, [path.join(__dirname, 'habilitar-acceso-portal.js')], { input: JSON.stringify({ empresaId: e.id, numeroPatronal: accesos[def.clave].patronal, passwordInicial: accesos[def.clave].inicial }), encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 0, 'No se pudo habilitar el acceso patronal de demostración.');
    cuenta = { debeCambiarPassword: true };
  }
  const c = accesos[def.clave];
  if (cuenta.debeCambiarPassword) {
    const inicial = await api('/portal-empleador/auth', null, { numeroPatronal: c.patronal, contrasena: c.inicial });
    assert.equal(inicial.debeCambiarPassword, true);
    await api(`/portal-empleador/empresas/${e.id}/mis-declaraciones`, inicial.token, undefined, 403);
    await api('/portal-empleador/cambiar-password', inicial.token, { passwordActual: c.inicial, passwordNuevo: c.password });
  }
  const sesion = await api('/portal-empleador/auth', null, { numeroPatronal: c.patronal, contrasena: c.password });
  assert.equal(sesion.debeCambiarPassword, false); assert.equal(sesion.empresa.id, e.id); return sesion.token;
}
async function trabajadores(def, e, s, institucional) {
  s.personas ||= []; s.afiliaciones ||= [];
  const nombres = ['ANA DEMO', 'LUIS DEMO', 'CARLA DEMO', 'MIGUEL DEMO', 'ROSA DEMO'];
  for (let i = 0; i < def.salarios.length; i++) {
    const documento = `DEMO-${def.clave.toUpperCase().slice(0,3)}-${String(i+1).padStart(3,'0')}`;
    if (!s.personas[i]) {
      const existente = await p.persona.findFirst({ where: { numeroDocumento: documento } });
      if (existente) {
        assert(existente.nombres.includes('DEMO'), 'Documento ocupado por una persona no perteneciente a la demo.'); s.personas[i] = existente;
      } else s.personas[i] = await api('/personas', institucional, { nombres: nombres[i], primerApellido: def.clave.toUpperCase(), segundoApellido: 'FICTICIO', sexo: i % 2 ? 'M' : 'F', fechaNacimiento: `199${i}-02-1${i+1}`, tipoDocumento: 'CI', numeroDocumento: documento, lugarExpedicion: 'LP', nacionalidad: 'Bolivia', direccion: 'DOMICILIO FICTICIO DEMO', motivo: 'DEMO LOCAL. PERSONA FICTICIA; NO VERIFICAR EN SEGIP.' }, 201);
      guardar();
    }
    if (!s.afiliaciones[i]) {
      const [hb, ant, prod] = def.salarios[i];
      const existente = await p.afiliacion.findFirst({ where: { personaId: s.personas[i].id, empleadorId: e.id, estado: 'ACTIVA', fechaFin: null } });
      s.afiliaciones[i] = existente || await api('/afiliaciones', institucional, { personaId: s.personas[i].id, enteGestor: 'CSCyRA', condicion: 'TRABAJADOR', empleadorId: e.id, numeroPatronal: def.patronal, totalGanado: hb + ant + prod, cargo: ['ADMINISTRACION DEMO', 'TECNICO DEMO', 'CONTABILIDAD DEMO', 'AUXILIAR DEMO', 'APOYO PARCIAL DEMO'][i], regional: 'LA PAZ', fechaInicio: s.fechaInicio, estado: 'ACTIVA', motivo: 'AFILIACION FICTICIA PARA DEMO LOCAL DEL PORTAL' }, 201);
      guardar();
    }
  }
  return s.personas.map((per, i) => {
    const [hb, ant, prod, horas] = def.salarios[i];
    return { nro: i+1, ci: `${per.numeroDocumento} LP`, apellidosNombres: `${def.clave.toUpperCase()} FICTICIO ${nombres[i]}`, sexo: i % 2 ? 'V' : 'M', paisNacionalidad: 'Bolivia', fechaNacimiento: `199${i}-02-1${i+1}`, fechaIngreso: s.fechaInicio, cargo: s.afiliaciones[i].cargo, tipoPersonal: 'PERMANENTE', horasDia: horas, diasPagados: 30, haberBasico: hb, bonoAntiguedad: ant, bonoProduccion: prod, subsidioFrontera: 0, trabajoExtraordinario: 0, pagoDominical: 0, otrosBonos: 0, totalGanado: hb+ant+prod, rcIva: 0, otrosDescuentos: 0 };
  });
}
async function preparar(def, institucional) {
  const e = await p.empresa.findUnique({ where: { nit: def.nit } });
  assert(e && e.razonSocial === def.nombre && e.estado === 'activo', `Falta la empresa demo activa ${def.nombre}.`);
  const hoy = diaBolivia();
  const s = estado.empresas[def.clave] ||= { empresaId: e.id, gestion: Number(hoy.slice(0,4)), mes: Number(hoy.slice(5,7)), fechaInicio: hoy.slice(0,7) + '-01' };
  assert.equal(s.empresaId, e.id); guardar();
  const anterior = await p.planillaSalarios.findUnique({ where: { empresaId_periodoGestion_periodoMes: { empresaId: e.id, periodoGestion: s.gestion, periodoMes: s.mes } }, select: { id: true, observaciones: true } });
  if (anterior && !s.borrador) assert(anterior.observaciones?.includes('DEMO LOCAL TRES EMPRESAS'), 'El período tiene datos anteriores; se conservan sin sobrescribir.');
  const token = await habilitar(def, e);
  const nomina = await trabajadores(def, e, s, institucional);
  const general = nomina.reduce((sum, t) => sum + t.totalGanado / 10, 0);
  const diferencia = nomina.reduce((sum,t) => sum + Math.max(0,3300-t.totalGanado),0), nivelacion = diferencia / 10;
  const total = new Prisma.Decimal(general).plus(nivelacion).toFixed(2);
  if (!s.borrador) {
    const auto = await api(`/portal-empleador/empresas/${e.id}/autogenerar-planilla?gestion=${s.gestion}&mes=${s.mes}`, token);
    s.payload = { gestion: s.gestion, mes: s.mes, fechaPago: hoy, versionPortal: auto.versionPortal, presentar: false, trabajadores: nomina,
      tipoTramiteCot01: 'REGULAR', regionalMora: 'REGIONAL LA PAZ', representanteLegal: { nombre: `REPRESENTANTE ${def.clave.toUpperCase()} DEMO FICTICIO`, ci: `DEMO-REP-${e.id} LP` },
      observaciones: 'DEMO LOCAL TRES EMPRESAS. NOMINA Y PAGO SIMULADOS; SIN VALOR PARA TRAMITES REALES. SOLO TRABAJADORES FICTICIOS DEMO.',
      seccionC: { permanentes: { nro: nomina.length, totalPlanilla: nomina.reduce((sum,t)=>sum+t.totalGanado,0), importe: general }, diferenciaSmn: { nro: nomina.filter(t=>t.totalGanado<3300).length,totalPlanilla:diferencia,importe:nivelacion }, totalCotizaciones: { nro:nomina.length,totalPlanilla:nomina.reduce((sum,t)=>sum+t.totalGanado,0)+diferencia,importe:Number(total) } } };
    guardar();
    const previa = await api('/portal-empleador/liquidacion/previsualizar', token, s.payload);
    assert.equal(new Prisma.Decimal(previa.resultado.totalLiquidacionMora).toFixed(2), total, 'La liquidación de la demo debe coincidir con el aporte vigente sin recargos.');
    const borrador = await api(`/portal-empleador/empresas/${e.id}/declarar-en-linea`, token, s.payload, 201);
    assert.equal(borrador.pls_estado, 'BORRADOR'); assert.equal(new Prisma.Decimal(borrador.totales.totalConsolidadoAporte).toFixed(2), total);
    s.borrador = { codigo: borrador.codigoTramite, versionPortal: borrador.versionPortal, id: borrador.pls_id }; guardar();
  }
  if (def.escenario !== 'BORRADOR' && !s.presentada) {
    s.envio ||= { ...s.payload, presentar: true, versionPortal: s.borrador.versionPortal, claveOperacion: crypto.randomUUID() }; guardar();
    const presentada = await api(`/portal-empleador/empresas/${e.id}/declarar-en-linea`, token, s.envio, 201);
    const repetida = await api(`/portal-empleador/empresas/${e.id}/declarar-en-linea`, token, s.envio, 201);
    assert.equal(repetida.codigoTramite, presentada.codigoTramite);
    const expediente = await api(`/cotizaciones/gestion-planillas/buscar?codigo=${presentada.codigoTramite}`, institucional);
    assert.equal(expediente.estado,'PENDIENTE'); assert.equal(expediente.total,total);
    s.presentada = { codigo: expediente.codigo, id: expediente.id }; guardar();
  }
  if (def.escenario === 'PARCIAL') {
    let d = await api(`/cotizaciones/gestion-planillas/${s.presentada.id}`, institucional);
    if (d.estado === 'PENDIENTE') {
      const monto = new Prisma.Decimal(d.total).minus(100).toFixed(2);
      for (const requisito of d.requisitos.filter(r=>r.aplica)) {
        d = await api(`/cotizaciones/gestion-planillas/${d.id}/verificaciones`, institucional, { revision: d.revision, tipo: requisito.tipo, verificado: true, observaciones: 'SIMULACION DEMO LOCAL. DOCUMENTOS Y DEPOSITO FICTICIOS PARA PROBAR EL FLUJO.',
          ...(requisito.tipo === 'PAGO' ? { pago: { comprobante: `DEMO-NO-REAL-${d.codigo}`, fechaPago: hoy, monto } } : {}) });
      }
      s.claveDecision ||= crypto.randomUUID(); guardar();
      d = await api(`/cotizaciones/gestion-planillas/${d.id}/decision`, institucional, { revision: d.revision, tipo: 'APROBADA', motivo: 'DEMO LOCAL: APROBACION DE PAGO PARCIAL SIMULADO, SIN DEPOSITO REAL.', confirmado: true, claveOperacion: s.claveDecision });
    }
    assert.equal(d.estado,'APROBADA'); assert.equal(d.decision.recibo.datos.saldo,'100.00');
    s.aprobada = { numeroRecibo: d.decision.recibo.numero, complementaria: d.decision.recibo.numeroComplementaria, cobrado: new Prisma.Decimal(d.decision.recibo.total).toFixed(2), saldo: '100.00' }; guardar();
    const destino = path.join(local, 'documentos'); fs.mkdirSync(destino,{recursive:true});
    await descargar(`/portal-empleador/tramites/${d.codigo}/recibo`, token, path.join(destino,'DEMO-ABC-recibo.pdf'));
    await descargar(`/portal-empleador/tramites/${d.codigo}/complementaria`, token, path.join(destino,'DEMO-ABC-complementaria.pdf'));
    await descargar(`/cotizaciones/gestion-planillas/${d.id}/recibo.xlsx`, institucional, path.join(destino,'DEMO-ABC-recibo.xlsx'));
    const kardex = await api(`/cotizaciones/kardex?empresaId=${e.id}&gestion=${s.gestion}&mes=${s.mes}`, institucional);
    assert(kardex.registros.some(r => r.declaracionId === d.id && r.cobrado === s.aprobada.cobrado));
    const ingresos = await api(`/cotizaciones/estado-ingresos?q=${d.codigo}`, institucional);
    assert(ingresos.registros.some(r => r.declaracionId === d.id && r.saldo === '100.00'));
    const matriz = await api(`/cotizaciones/matriz-general/empresas/${e.id}?gestion=${s.gestion}&mes=${s.mes}`, institucional);
    assert.equal(matriz.meses[0].saldo,'100.00'); assert.notEqual(matriz.meses[0].estado,'REVISAR');
  }
  const historial = await api(`/portal-empleador/empresas/${e.id}/mis-declaraciones`,token);
  const periodo = historial.find(h => h.codigoTramite === (s.presentada?.codigo || s.borrador.codigo));
  assert(periodo); assert.equal(periodo.numeroEmpleados,5);
  const auto = await api(`/portal-empleador/empresas/${e.id}/autogenerar-planilla?gestion=${s.gestion}&mes=${s.mes}`,token);
  assert.equal(auto.trabajadores.length,5); assert(auto.trabajadores.every(t=>t.ci.startsWith('DEMO-')));
  const siguienteMes = s.mes===12 ? 1 : s.mes+1, siguienteGestion = s.mes===12 ? s.gestion+1 : s.gestion;
  const clon = await api(`/portal-empleador/empresas/${e.id}/autogenerar-planilla?gestion=${siguienteGestion}&mes=${siguienteMes}`,token);
  assert.equal(clon.trabajadores.length,5); assert.equal(clon.trabajadores[0].bonoProduccion,nomina[0].bonoProduccion);
  const otra = definiciones.find(x=>x.clave!==def.clave), otraEmpresa = await p.empresa.findUnique({where:{nit:otra.nit},select:{id:true}});
  await api(`/portal-empleador/empresas/${otraEmpresa.id}/mis-declaraciones`,token,undefined,403);
  await api('/cotizaciones/gestion-planillas/declaraciones',token,undefined,403);
  s.resultado = { empresa: def.nombre, empresaId:e.id, patronal:def.patronal, periodo:`${s.gestion}-${String(s.mes).padStart(2,'0')}`, trabajadores:5, salario:nomina.reduce((sum,t)=>sum+t.totalGanado,0), aporte:total, general:general.toFixed(2), nivelacion:nivelacion.toFixed(2), escenario:def.escenario, estado:periodo.estado, codigo:periodo.codigoTramite, ...(s.aprobada||{}), verificadoEn:new Date().toISOString() }; guardar();
  console.log(JSON.stringify(s.resultado)); return s.resultado;
}
(async () => {
  await respaldo();
  const institucional = await autenticarInstitucional();
  const resultados = [];
  for (const def of definiciones) resultados.push(await preparar(def,institucional));
  fs.writeFileSync(path.join(local,'resultado-publico.json'),JSON.stringify(resultados,null,2));
  console.log('Tres empresas listas. Las claves están en .local/demo-empresas/accesos.json (ignorado por Git).');
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1}).finally(()=>p.$disconnect());
