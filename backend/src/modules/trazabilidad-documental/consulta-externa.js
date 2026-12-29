const path = require('node:path');
const { readFile } = require('node:fs/promises');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const registro = require('./documentos.service');
const { htmlPdf } = require('./html-pdf');
const { INCLUDE_PACIENTE, mapPaciente } = require('../personas/paciente.mapper');
const { sqlDeRegistro } = require('../../middleware/sql-sede');

let logoCache;
function obtenerLogo() {
  return logoCache ??= readFile(path.resolve(__dirname, '../../../../frontend/src/assets/icon/logo-cscra.png'))
    .then(b => 'data:image/png;base64,' + b.toString('base64'))
    .catch(() => '');
}

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const dia = f => (f ? new Date(f).toISOString().slice(0, 10) : '—');

const MESES_LARGO = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
];

function fechaLargaEs(f) {
  const d = f ? new Date(f) : new Date();
  const diaNum = String(d.getUTCDate()).padStart(2, '0');
  const mesNom = MESES_LARGO[d.getUTCMonth()] || '';
  const anio = d.getUTCFullYear();
  return `${diaNum} DE ${mesNom} DE ${anio}`;
}

function nombreFormatoDm11(persona, fallback = '') {
  if (!persona) return String(fallback || '').replace(/,/g, '').replace(/\s+/g, ' ').trim();
  return [persona.primerApellido, persona.segundoApellido, persona.nombres]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderizarFormDm11Html({ ic, paciente, pacienteNombreDm11, titularMatricula, titularNombre, titularEmpresa, origen, carpeta, logoUrl }) {
  const c = ic.consultorExterno;
  const esBeneficiario = paciente?.rol === 'BENEFICIARIO';
  const nroAsegurado = titularMatricula || paciente?.matricula || 'S/N';
  const nroBeneficiario = esBeneficiario ? (paciente?.matricula || 'S/N') : 'XXXXXX';
  const nombrePaciente = pacienteNombreDm11 || nombreFormatoDm11(null, paciente?.nombreCompleto || ic.pacienteNombre);
  const nombreTitular = esBeneficiario
    ? (titularNombre || nombreFormatoDm11(null, paciente?.titularNombre) || 'TITULAR')
    : 'EL MISMO';
  const empresaNombre = paciente?.empleador?.razonSocial || titularEmpresa || 'AFILIACIÓN INSTITUCIONAL';
  const lugarFunciones = ic.lugarFunciones || 'LA PAZ';
  const numeroDm11 = ic.numeroDm11 || ic.codigoDerivacion || `DM11-${new Date(ic.fechaSolicitud).getFullYear()}-${String(ic.id).padStart(5, '0')}`;
  const etiquetasTipo = {
    CONSULTA_EXTERNA: 'CONSULTA EXTERNA',
    CONSULTA_ESTUDIOS: 'CONSULTA + ESTUDIOS',
    PROCEDIMIENTO: 'PROCEDIMIENTO MÉDICO',
    VALORACION: 'VALORACIÓN',
    CONTROL: 'CONTROL',
    ESTUDIO: 'ESTUDIO / EXAMEN',
    TRANSFERENCIA: 'TRANSFERENCIA',
  };
  const tipoAtRaw = String(ic.tipoAtencionDm11 || 'CONSULTA_EXTERNA').toUpperCase();
  const tipoAt = etiquetasTipo[tipoAtRaw] || tipoAtRaw.replace(/_/g, ' ');
  const lineaPrestacion = String(ic.motivo || '').trim()
    || `${tipoAt} POR ESPECIALIDAD - ${(ic.especialidad?.nombre || c?.especialidadNombre || '').toUpperCase()}`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Form. DM-11 ${esc(numeroDm11)}</title>
  <style>
    @page { size: letter portrait; margin: 12mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #111827; margin: 0; background: #ffffff; }
    .dm11-hoja { border: 2px solid #1e3a5f; background: #f8fbfd; padding: 16px 20px; border-radius: 4px; position: relative; }
    .top-bar { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1e3a5f; padding-bottom: 10px; margin-bottom: 10px; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand img { width: 52px; }
    .brand-txt { font-size: 10px; font-weight: 800; color: #1e3a5f; line-height: 1.25; text-transform: uppercase; }
    .titulo-centro { text-align: center; flex: 1; padding: 0 8px; }
    .titulo-centro .inst { font-size: 11px; font-weight: 700; color: #1e3a5f; letter-spacing: 0.4px; }
    .titulo-centro h1 { font-size: 16px; font-weight: 900; margin: 4px 0 4px 0; color: #0f172a; letter-spacing: 0.5px; }
    .titulo-centro .ciudad-fecha { font-size: 11px; font-weight: 700; color: #1d4ed8; }
    .top-right { text-align: right; min-width: 175px; }
    .form-cod { font-size: 11px; font-weight: 800; color: #0f172a; }
    .folio-num { font-size: 17px; font-weight: 900; color: #dc2626; margin: 4px 0 6px 0; letter-spacing: 1px; }
    .carnet-grid { border: 1.5px solid #1e3a5f; border-radius: 3px; background: #ffffff; font-size: 10px; }
    .carnet-row { display: flex; border-bottom: 1px solid #cbd5e1; }
    .carnet-row:last-child { border-bottom: none; }
    .carnet-lbl { width: 52%; padding: 4px 6px; background: #eff6ff; font-weight: 700; color: #1e3a5f; border-right: 1px solid #cbd5e1; text-align: left; }
    .carnet-val { width: 48%; padding: 4px 6px; font-weight: 800; color: #1d4ed8; text-align: center; }

    .campo-linea { display: flex; align-items: baseline; margin: 7px 0; font-size: 11px; }
    .campo-lbl { font-weight: 700; min-width: 125px; color: #0f172a; }
    .campo-val { flex: 1; border-bottom: 1px dotted #475569; padding: 1px 6px; font-weight: 800; color: #1d4ed8; text-transform: uppercase; }
    .doble-linea { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 7px 0; }
    .nota-intro { margin: 10px 0 6px 0; font-size: 11.5px; font-weight: 700; color: #0f172a; text-align: center; }
    .prestacion-box { border: 1.5px solid #1e3a5f; background: #ffffff; padding: 9px 12px; margin: 6px 0 10px 0; text-align: center; }
    .prestacion-tag { display: inline-block; font-size: 9.5px; font-weight: 800; padding: 2px 8px; border-radius: 3px; background: #dbeafe; color: #1e40af; margin-bottom: 4px; }
    .prestacion-txt { font-size: 13px; font-weight: 800; color: #1d4ed8; text-transform: uppercase; }

    .tarjetita-doctor { border: 1.5px dashed #EE7901; background: #FFFBF5; padding: 8px 12px; border-radius: 4px; margin: 10px 0; font-size: 10.5px; }
    .tarjetita-doctor strong { color: #C46000; }

    .garantia-badge { border: 1px solid #d97706; background: #fef3c7; color: #78350f; padding: 6px 10px; border-radius: 4px; font-size: 10px; margin: 8px 0; }
    .pie-legal { margin-top: 10px; font-size: 10px; line-height: 1.45; color: #1f2937; text-align: justify; }
    .saludo { text-align: center; font-weight: 700; margin: 8px 0 18px 0; font-size: 11px; }
    .firmas-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 26px; text-align: center; }
    .firma-col { border-top: 1px solid #334155; padding-top: 5px; font-size: 9.5px; font-weight: 700; color: #0f172a; }
    .sello-adm { display: inline-block; border: 1.5px solid #1d4ed8; color: #1d4ed8; padding: 3px 8px; border-radius: 999px; font-size: 8.5px; font-weight: 800; margin-bottom: 4px; }
  </style>
</head>
<body>
  <div class="dm11-hoja">
    <div class="top-bar">
      <div class="brand">
        ${logoUrl ? `<img src="${logoUrl}" alt="CSCyRA" />` : ''}
        <div class="brand-txt">CAJA DE SALUD<br />DE CAMINOS Y R.A.<br /><small style="font-weight:600;">Cuidamos tu salud...</small></div>
      </div>

      <div class="titulo-centro">
        <div class="inst">CAJA DE SALUD DE CAMINOS Y R.A.</div>
        <h1>SOLICITUD DE ATENCIÓN EXTERNA</h1>
        <div class="ciudad-fecha">${esc(lugarFunciones)}, ${esc(fechaLargaEs(ic.fechaSolicitud))}</div>
      </div>

      <div class="top-right">
        <div class="form-cod">Form.: DM - 11</div>
        <div class="folio-num">N° ${esc(numeroDm11)}</div>
        <div class="carnet-grid">
          <div class="carnet-row">
            <div class="carnet-lbl">N° Carnet Asegurado</div>
            <div class="carnet-val">${esc(nroAsegurado)}</div>
          </div>
          <div class="carnet-row">
            <div class="carnet-lbl">N° Carnet Beneficiario</div>
            <div class="carnet-val">${esc(nroBeneficiario)}</div>
          </div>
        </div>
      </div>
    </div>

    <div class="campo-linea">
      <span class="campo-lbl">Señor Dr.:</span>
      <span class="campo-val">${esc(c?.nombreCompleto || ic.especialidad?.nombre || 'ESPECIALISTA ASOCIADO')}</span>
    </div>
    <div style="font-weight: 700; font-size: 11px; margin-bottom: 4px;">Presente.-</div>

    <div class="nota-intro">
      Agradecemos a Ud. tenga a bien prestar la siguiente atención profesional
    </div>

    <div class="prestacion-box">
      <div class="prestacion-tag">${esc(tipoAt)} · SOLICITUD EXTERNA PARA ATENCIÓN SIN COBRO AL ASEGURADO</div>
      <div class="prestacion-txt">${esc(lineaPrestacion)}</div>
    </div>

    <div class="campo-linea">
      <span class="campo-lbl">Al paciente:</span>
      <span class="campo-val">${esc(nombrePaciente)}</span>
    </div>
    <div class="campo-linea">
      <span class="campo-lbl">De nuestro Asegurado:</span>
      <span class="campo-val">${esc(nombreTitular)}</span>
    </div>

    <div class="doble-linea">
      <div class="campo-linea" style="margin:0;">
        <span class="campo-lbl" style="min-width:110px;">Lugar de funciones:</span>
        <span class="campo-val">${esc(lugarFunciones)}</span>
      </div>
      <div class="campo-linea" style="margin:0;">
        <span class="campo-lbl" style="min-width:75px;">EMPRESA:</span>
        <span class="campo-val">${esc(empresaNombre)}</span>
      </div>
    </div>

    <div class="doble-linea">
      <div class="campo-linea" style="margin:0;">
        <span class="campo-lbl" style="min-width:110px;">A solicitud del Dr.:</span>
        <span class="campo-val">${esc(ic.medicoSolicitante)}</span>
      </div>
      <div class="campo-linea" style="margin:0;">
        <span class="campo-lbl" style="min-width:85px;">Especialidad:</span>
        <span class="campo-val">${esc(origen?.nombre || 'MEDICINA GENERAL')}</span>
      </div>
    </div>

    ${c ? `<div class="tarjetita-doctor">
      <strong>DATOS DEL CONSULTOR EXTERNO ASOCIADO:</strong> ${esc(c.especialidadNombre)} — <strong>${esc(c.nombreCompleto)}</strong><br />
      <span><strong>Dirección:</strong> ${esc(c.direccion)}${c.edificio ? ' · ' + esc(c.edificio) : ''}${c.pisoOficina ? ' · ' + esc(c.pisoOficina) : ''}</span>
      &nbsp;|&nbsp; <span><strong>Teléfonos:</strong> ${esc(c.telefono || 'Consultar Admisiones')}</span>
      &nbsp;|&nbsp; <span><strong>Horario:</strong> ${esc(c.horarios || 'Previa coordinación')}</span>
    </div>` : ''}

    <div class="garantia-badge">
      <strong>DOCUMENTOS QUE LLEVA EL PACIENTE:</strong>
      ${carpeta?.numeroCarpeta ? `Carpeta Base: <strong>${esc(carpeta.numeroCarpeta)}</strong>. ` : ''}
      Documentos adjuntos: ${esc(ic.documentosAdjuntos || 'Estudios/Laboratorio/Placas y Carnet de Asegurado')}.
    </div>

    <div class="pie-legal">
      Enviado el correspondiente informe a nuestro Departamento Médico y devolviéndonos esta solicitud adjunta, a sus facturas (original y una copia) en el plazo de <strong>QUINCE DÍAS</strong>.<br />
      Con este motivo, saludamos, a UD.(s) con toda atención.
    </div>
    <div class="saludo">CAJA DE SALUD DE CAMINOS Y R.A.</div>

    <div class="firmas-grid">
      <div class="firma-col">
        <div style="height:22px;"></div>
        Médico Solicitante<br />
        <small style="font-weight:600; color:#475569;">${esc(ic.medicoSolicitante)}</small>
      </div>
      <div class="firma-col">
        <div class="sello-adm">AUTORIZACIÓN · JEFATURA MÉDICA</div><br />
        Jefatura Médica
      </div>
      <div class="firma-col">
        <div style="height:22px;"></div>
        Asegurado<br />
        <small style="font-weight:600; color:#475569;">${esc(nombrePaciente)}</small>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function renderizarTransferenciaHtml({ ic, paciente, titularMatricula, titularNombre, origen, carpeta, ultimaNota, logoUrl }) {
  const c = ic.consultorExterno;
  const codigo = ic.codigoDerivacion || `TRF-${new Date(ic.fechaSolicitud).getFullYear()}-${String(ic.id).padStart(5, '0')}`;
  const destino = ic.destinoTransferencia || c?.nombreCompleto || ic.especialidad?.nombre || 'Centro / Especialidad Externa';
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Hoja de Transferencia ${esc(codigo)}</title>
  <style>
    @page { size: letter portrait; margin: 12mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #1f2937; margin: 0; }
    .hoja { border: 2px solid #221C17; padding: 16px 20px; border-radius: 6px; }
    .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #EE7901; padding-bottom: 10px; margin-bottom: 12px; }
    .head-left { display: flex; align-items: center; gap: 12px; }
    .head-left img { width: 52px; }
    .titulos h1 { margin: 0; font-size: 14px; color: #221C17; }
    .titulos p { margin: 2px 0 0 0; font-size: 10.5px; color: #C46000; font-weight: 800; }
    .badge { border: 1.5px solid #EE7901; background: #FFF7ED; padding: 6px 10px; text-align: right; font-weight: 800; color: #C46000; border-radius: 4px; }
    .sec { background: #F3EFE7; border-left: 4px solid #EE7901; padding: 4px 10px; font-weight: 800; font-size: 10.5px; margin: 10px 0 6px 0; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { border: 1px solid #d6cec2; padding: 5px 8px; text-align: left; }
    th { background: #FAF7F2; width: 26%; color: #31271F; }
    .motivo-box { border: 1px solid #d6cec2; border-radius: 4px; padding: 9px; min-height: 55px; white-space: pre-wrap; }
    .garantia { margin-top: 8px; padding: 7px 10px; background: #FEF3C7; border: 1px solid #D97706; border-radius: 4px; font-size: 10px; color: #78350F; }
    .firmas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 32px; text-align: center; }
    .firma { border-top: 1px solid #31271F; padding-top: 5px; font-size: 9.5px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="head">
      <div class="head-left">
        ${logoUrl ? `<img src="${logoUrl}" alt="CSCyRA" />` : ''}
        <div class="titulos">
          <h1>CAJA DE SALUD DE CAMINOS Y R.A. — CONSULTA EXTERNA</h1>
          <p>HOJA DE TRANSFERENCIA / REFERENCIA MÉDICA EXTERNA</p>
        </div>
      </div>
      <div class="badge">${esc(codigo)}<br /><small>${esc(dia(ic.fechaSolicitud))}</small>${ic.urgente ? '<br /><span style="color:#b91c1c;">URGENTE</span>' : ''}</div>
    </div>

    <div class="sec">1. Identificación del Asegurado</div>
    <table>
      <tr><th>Paciente:</th><td><strong>${esc(paciente?.nombreCompleto || ic.pacienteNombre)}</strong></td><th>CI / Matrícula:</th><td>${esc(paciente?.numeroDocumento || 'S/D')} · ${esc(paciente?.matricula || 'S/N')}</td></tr>
      <tr><th>Asegurado Titular:</th><td>${esc(titularNombre || 'EL MISMO')} (${esc(titularMatricula || 'S/N')})</td><th>Empresa:</th><td>${esc(paciente?.empleador?.razonSocial || 'Institucional')}</td></tr>
    </table>

    <div class="sec">2. Establecimiento / Especialidad Destino de Transferencia</div>
    <table>
      <tr><th>Destino Transferencia:</th><td colspan="3"><strong>${esc(destino)}</strong>${c ? ` · Telf. ${esc(c.telefono || '')} · ${esc(c.direccion)}` : ''}</td></tr>
      <tr><th>Especialidad Origen:</th><td>${esc(origen?.nombre || 'Consulta Externa')}</td><th>Especialidad Destino:</th><td>${esc(ic.especialidad?.nombre || '—')}</td></tr>
      <tr><th>Médico que Transfiere:</th><td colspan="3">${esc(ic.medicoSolicitante)}</td></tr>
    </table>

    ${ultimaNota ? `<div class="sec">3. Últimos Signos Vitales / Resumen Clínico Registrado</div>
    <table>
      <tr><th>P.A. / Pulso / Temp:</th><td>${esc(ultimaNota.presionArterial || '—')} · ${esc(ultimaNota.frecuenciaCardiaca || '—')} lpm · ${esc(ultimaNota.temperatura || '—')} °C</td>
      <th>Peso / Talla / SatO₂:</th><td>${esc(ultimaNota.peso || '—')} kg · ${esc(ultimaNota.talla || '—')} cm · ${esc(ultimaNota.saturacion || '—')}%</td></tr>
    </table>` : ''}

    <div class="sec">Motivo Clínico de Transferencia y Documentos Adjuntos</div>
    <div class="motivo-box">${esc(ic.motivo)}</div>
    <div class="garantia">
      <strong>DOCUMENTOS ADJUNTOS:</strong>
      ${esc(ic.documentosAdjuntos || 'Resumen Clínico + Estudios/Placas')}.
    </div>

    <div class="firmas">
      <div class="firma">Médico Tratante<br />${esc(ic.medicoSolicitante)}</div>
      <div class="firma">Jefe Médico / Admisiones CSCyRA</div>
      <div class="firma">Recepción Destino / Retorno Archivo</div>
    </div>
  </div>
</body>
</html>`;
}

function renderizarBoletaInternaHtml({ ic, paciente, origen, carpeta, logoUrl }) {
  const codigo = ic.codigoDerivacion || `IC-${new Date(ic.fechaSolicitud).getFullYear()}-${String(ic.id).padStart(5, '0')}`;
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Boleta Interconsulta Interna ${esc(codigo)}</title>
  <style>
    @page { size: letter portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #1f2937; margin: 0; }
    .hoja { border: 2px solid #221C17; padding: 16px 20px; border-radius: 6px; }
    .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #EE7901; padding-bottom: 10px; margin-bottom: 14px; }
    .head-left { display: flex; align-items: center; gap: 12px; }
    .head-left img { width: 52px; }
    .titulos h1 { margin: 0; font-size: 14px; color: #221C17; }
    .titulos p { margin: 2px 0 0 0; font-size: 10.5px; color: #746354; font-weight: 700; }
    .badge { border: 1.5px solid #EE7901; background: #FFF7ED; padding: 6px 10px; text-align: right; font-weight: 800; color: #C46000; border-radius: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th, td { border: 1px solid #d6cec2; padding: 6px 8px; text-align: left; }
    th { background: #FAF7F2; width: 28%; color: #31271F; }
    .motivo-box { border: 1px solid #d6cec2; border-radius: 4px; padding: 10px; min-height: 55px; white-space: pre-wrap; }
    .firmas { display: flex; justify-content: space-between; margin-top: 36px; text-align: center; }
    .firma { border-top: 1px solid #31271F; width: 42%; padding-top: 5px; font-size: 10px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="head">
      <div class="head-left">
        ${logoUrl ? `<img src="${logoUrl}" alt="CSCyRA" />` : ''}
        <div class="titulos">
          <h1>CAJA DE SALUD DE CAMINOS Y R.A. — CONSULTA EXTERNA</h1>
          <p>BOLETA DE INTERCONSULTA MÉDICA INTERNA (POLICLÍNICO)</p>
        </div>
      </div>
      <div class="badge">${esc(codigo)}<br /><small>Fecha: ${esc(dia(ic.fechaSolicitud))}</small></div>
    </div>
    <table>
      <tr><th>Asegurado / Paciente:</th><td><strong>${esc(paciente?.nombreCompleto || ic.pacienteNombre)}</strong></td><th>CI / Matrícula:</th><td>${esc(paciente?.numeroDocumento || 'S/D')} · ${esc(paciente?.matricula || 'S/N')}</td></tr>
      <tr><th>Especialidad Origen:</th><td>${esc(origen?.nombre || 'Medicina General')}</td><th>Especialidad Destino:</th><td><strong>${esc(ic.especialidad?.nombre || '—')}</strong></td></tr>
      <tr><th>Médico Solicitante:</th><td>${esc(ic.medicoSolicitante)}</td><th>Carpeta Base:</th><td>${esc(carpeta?.numeroCarpeta || '—')}</td></tr>
    </table>
    <div class="motivo-box">${esc(ic.motivo)}</div>
    <p style="font-size:10px;margin-top:8px;"><strong>Documentos adjuntos:</strong> ${esc(ic.documentosAdjuntos || 'Historia Clínica Base / Estudios')}</p>
    <div class="firmas">
      <div class="firma">Médico Solicitante<br />${esc(ic.medicoSolicitante)}</div>
      <div class="firma">Especialista Receptor — Policlínico CSCyRA</div>
    </div>
  </div>
</body>
</html>`;
}

async function hojaDerivacion(interconsultaId, usuario = null, opciones = {}) {
  const id = Number(interconsultaId);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, 'identificador_invalido', 'Identificador de derivación inválido.');
  }

  const icBase = await prisma.interconsulta.findUnique({
    where: { id },
    include: {
      especialidad: true,
    },
  });
  if (!icBase) {
    throw new ApiError(404, 'interconsulta_no_encontrada', 'La interconsulta o derivación no existe.');
  }
  const pacienteRegistro = icBase.pacienteId
    ? await prisma.persona.findUnique({
        where: { id: icBase.pacienteId },
        include: {
          ...INCLUDE_PACIENTE,
          relacionComoBeneficiario: {
            where: { fechaFin: null },
            include: {
              titular: {
                include: { afiliaciones: { where: { fechaFin: null }, include: { empleador: true } } },
              },
            },
          },
        },
      })
    : null;
  const ic = { ...icBase, paciente: pacienteRegistro };

  const origen = ic.especialidadOrigenId
    ? await prisma.especialidad.findUnique({ where: { id: ic.especialidadOrigenId } })
    : null;
  const carpeta = prisma.carpetaGarantiaCarnet
    ? (ic.carpetaGarantiaId
        ? await prisma.carpetaGarantiaCarnet.findUnique({ where: { id: ic.carpetaGarantiaId } })
        : ic.pacienteId
          ? await prisma.carpetaGarantiaCarnet.findFirst({ where: { personaId: ic.pacienteId }, orderBy: { id: 'desc' } })
          : null)
    : null;

  const paciente = ic.paciente ? mapPaciente(ic.paciente) : null;
  const pacienteNombreDm11 = nombreFormatoDm11(ic.paciente, ic.pacienteNombre);
  const relTitular = ic.paciente?.relacionComoBeneficiario?.[0]?.titular || null;
  const titularMatricula = relTitular?.matricula || paciente?.matricula || null;
  const titularNombre = relTitular
    ? nombreFormatoDm11(relTitular)
    : nombreFormatoDm11(null, paciente?.titularNombre || '');
  const titularEmpresa = relTitular?.afiliaciones?.[0]?.empleador?.razonSocial || null;

  const esTransferencia = ic.tipoDerivacion === 'TRANSFERENCIA';
  const esExterna = !esTransferencia && (ic.tipoDerivacion === 'EXTERNA' || Boolean(ic.consultorExterno));
  const codigo = ic.numeroDm11 || ic.codigoDerivacion || `${esTransferencia ? 'TRF' : esExterna ? 'DM11' : 'IC'}-${new Date(ic.fechaSolicitud).getFullYear()}-${String(ic.id).padStart(5, '0')}`;
  const logoUrl = await obtenerLogo();
  const ultimaNota = esTransferencia && ic.pacienteId
    ? await prisma.notaConsulta.findFirst({ where: { pacienteId: ic.pacienteId }, orderBy: { id: 'desc' } })
    : null;

  const snapshot = {
    codigo,
    tipoDerivacion: ic.tipoDerivacion,
    tipoAtencionDm11: ic.tipoAtencionDm11,
    lugarFunciones: ic.lugarFunciones,
    destinoTransferencia: ic.destinoTransferencia,
    pacienteId: ic.pacienteId,
    especialidadId: ic.especialidadId,
    consultorExternoId: ic.consultorExternoId,
    motivo: ic.motivo,
    documentosAdjuntos: ic.documentosAdjuntos,
    urgente: ic.urgente,
    estado: ic.estado,
  };

  const renderizar = async () => htmlPdf(
    esTransferencia
      ? renderizarTransferenciaHtml({ ic, paciente, titularMatricula, titularNombre, origen, carpeta, ultimaNota, logoUrl })
      : esExterna
        ? renderizarFormDm11Html({ ic, paciente, pacienteNombreDm11, titularMatricula, titularNombre, titularEmpresa, origen, carpeta, logoUrl })
        : renderizarBoletaInternaHtml({ ic, paciente, origen, carpeta, logoUrl })
  );
  const nombre = `${esTransferencia ? 'Transferencia' : esExterna ? 'Form_DM11' : 'Interconsulta'}_${codigo}.pdf`;

  if (opciones.directo) {
    const buffer = await renderizar();
    return { buffer, nombre, directo: true };
  }

  return sqlDeRegistro(prisma, 'interconsulta', { id: ic.id }, () => registro.emitir({
    origen: 'CONSULTA_EXTERNA_DERIVACION',
    referencia: String(ic.id),
    empresaId: null,
    gestion: new Date(ic.fechaSolicitud).getFullYear(),
    tipo: esTransferencia ? 'HOJA_TRANSFERENCIA_EXTERNA' : esExterna ? 'FORM_DM11_ATENCION_EXTERNA' : 'HOJA_DERIVACION',
    titulo: esTransferencia
      ? `Hoja de Transferencia Médica (${ic.destinoTransferencia || ic.especialidad?.nombre || ''})`
      : esExterna
        ? `Form. DM-11 Solicitud de Atención Externa (${ic.especialidad?.nombre || ''})`
        : `Boleta de Interconsulta Interna (${ic.especialidad?.nombre || ''})`,
    revision: registro.revisionDe(snapshot),
    versionPlantilla: esExterna ? '3' : '1',
    usuarioId: usuario?.id ?? null,
    nombre,
    renderizar,
  }));
}

module.exports = { hojaDerivacion };
