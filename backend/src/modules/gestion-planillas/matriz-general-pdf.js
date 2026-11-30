const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { etiquetas } = require('./matriz-general');
const PAGINA = [1190.55, 841.89]; // A3 horizontal, con dos columnas de secciones legibles.
const azul = rgb(.16, .35, .48), gris = rgb(.32, .41, .47), claro = rgb(.93, .95, .97);
const nombres = { identificacion: 'Identificación', devengados: 'Devengados anteriores', retroactivo: 'Retroactivo', totalGeneral: 'Total general', resumenDeuda: 'Resumen de deuda' };
const numero = v => v === null || v === undefined || v === '' ? 'Sin dato' : typeof v === 'number' || /^-?\d+\.\d{2}$/.test(String(v))
  ? new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v)) : String(v);
async function generar(datos) {
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle(`Matriz de aportes ${datos.filtros.gestion}`); pdf.setAuthor('INTEGRA - CSCyRA');
  let pagina, y, inicioContenido, izquierda = 36, empresa = '';
  const ancho = (PAGINA[0] - 90) / 2;
  const seguro = valor => [...String(valor ?? 'Sin dato')].map(c => { try { normal.encodeText(c); return c; } catch { return '?'; } }).join('');
  const envolver = (texto, w, font = normal, size = 9) => {
    const lineas = []; let linea = '';
    for (const palabra of seguro(texto).replace(/\s+/g, ' ').split(' ')) {
      if (font.widthOfTextAtSize((linea ? linea + ' ' : '') + palabra, size) <= w) linea += (linea ? ' ' : '') + palabra;
      else {
        if (linea) lineas.push(linea); linea = '';
        for (const c of palabra) {
          if (font.widthOfTextAtSize(linea + c, size) > w && linea) { lineas.push(linea); linea = ''; }
          linea += c;
        }
      }
    }
    if (linea || !lineas.length) lineas.push(linea);
    return lineas;
  };
  const nueva = () => {
    pagina = pdf.addPage(PAGINA); y = PAGINA[1] - 36; izquierda = 36;
    pagina.drawText('INTEGRA · MATRIZ DE APORTES', { x: 36, y, font: bold, size: 15, color: azul }); y -= 20;
    pagina.drawText(`Gestión ${datos.filtros.gestion} · ${datos.filtros.mes ? 'Mes ' + datos.filtros.mes : 'Todos los meses'} · Vista ${datos.filtros.vista}`, { x: 36, y, font: normal, size: 9, color: gris }); y -= 17;
    for (const l of envolver(empresa || 'Resumen de la consulta', PAGINA[0] - 72, bold, 11)) { pagina.drawText(l, { x: 36, y, font: bold, size: 11, color: azul }); y -= 14; }
    y -= 8; inicioContenido = y;
  };
  const siguiente = () => { if (izquierda === 36) { izquierda = 54 + ancho; y = inicioContenido; } else nueva(); };
  const texto = (valor, font = normal, size = 9) => {
    for (const l of envolver(valor, ancho, font, size)) {
      if (y < 50) siguiente(); pagina.drawText(l, { x: izquierda, y, font, size, color: gris }); y -= size + 4;
    }
    y -= 6;
  };
  const tabla = (titulo, filas, anchos = [.48, .52]) => {
    const tituloGrupo = () => {
      const lineas = envolver(titulo, ancho - 16, bold, 10), alto = lineas.length * 13 + 9;
      if (y - alto < 74) siguiente();
      pagina.drawRectangle({ x: izquierda, y: y - alto, width: ancho, height: alto, color: azul });
      lineas.forEach((l, i) => pagina.drawText(l, { x: izquierda + 8, y: y - 15 - i * 13, font: bold, size: 10, color: rgb(1, 1, 1) })); y -= alto;
    };
    if (y < 105) siguiente(); tituloGrupo();
    for (let i = 0; i < filas.length; i++) {
      const lineas = filas[i].map((c, j) => envolver(c, ancho * anchos[j] - 16));
      const cantidad = Math.max(...lineas.map(ls => ls.length));
      // Continúa incluso una observación extensa sin recortar el contenido.
      let inicio = 0;
      while (inicio < cantidad) {
        if (y < 74) { siguiente(); tituloGrupo(); }
        const caben = Math.max(1, Math.floor((y - 52 - 10) / 12));
        const tomar = Math.min(cantidad - inicio, caben), alto = tomar * 12 + 10;
        if (i % 2 === 0) pagina.drawRectangle({ x: izquierda, y: y - alto, width: ancho, height: alto, color: claro });
        let x = izquierda + 8;
        lineas.forEach((ls, j) => { ls.slice(inicio, inicio + tomar).forEach((l, k) => pagina.drawText(l, { x, y: y - 14 - k * 12, font: normal, size: 9, color: gris })); x += ancho * anchos[j]; });
        y -= alto; inicio += tomar;
      }
    }
    y -= 15;
  };
  nueva();
  texto(`Consulta: ${new Date(datos.consultadoEn).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })} (Bolivia).`);
  tabla('Totales de todas las empresas del filtro', [
    ['Empresas', String(datos.total)], ['Cobrado con recibo aprobado · Bs', numero(datos.resumen.cobrado)],
    ['Liquidado con recibo aprobado · Bs', numero(datos.resumen.liquidado)], ['Saldo registrado · Bs', numero(datos.resumen.saldo)],
    ['Períodos sin importe disponible', String(datos.resumen.mesesSinImporte)], ['Diferencias entre fuentes', String(datos.resumen.diferencias)],
  ]);
  texto(`Búsqueda: ${datos.filtros.q || 'Todas las empresas'} · Sector: ${datos.filtros.sector || 'Todos'} · Situación: ${etiquetas[datos.filtros.estado] || 'Todas'}.`);
  texto('Los saldos registrados no incluyen importes desconocidos. Sin dato no equivale a cero. No se recalculan recibos históricos. El padrón corresponde a Afiliaciones actual.');
  texto('Devengados, retroactivos, bajas médicas, deducciones de Ministerio de Salud y turnos asignados sin fuente integrada se conservan como Sin dato. Las fechas de los rótulos del libro son referencias de formato; la consulta corresponde a la gestión seleccionada.');
  for (const d of datos.detalles || []) {
    empresa = `${d.ficha.nombre} · Patronal ${d.ficha.patronal || 'Sin dato'}`; nueva();
    if (d.congelamientos?.length) tabla('CONGELAMIENTO JURÍDICO', d.congelamientos.map(c => [
      `Fecha efectiva ${c.fecha} · Bs ${numero(c.monto)}`, c.periodos.join(', '),
    ]));
    for (const grupo of [...new Set(d.camposReferencia.map(c => c.grupo))]) {
      const campos = d.camposReferencia.filter(c => c.grupo === grupo);
      tabla(nombres[grupo] || grupo.charAt(0).toUpperCase() + grupo.slice(1), campos.map(c => [`${c.letra} · ${c.etiqueta}`, c.tipo === 'dinero' ? numero(c.valor) : c.valor === null ? 'Sin dato' : String(c.valor)]));
    }
    tabla('Conciliación de saldos registrados · Bs', d.meses.map(m => [m.nombre, `Matriz: ${numero(m.deudaMatriz)} / Recibos: ${numero(m.saldoRecibos)} / Saldo registrado: ${numero(m.saldo)} / ${etiquetas[m.estado]}`]), [.2, .8]);
    tabla('Cronograma: vencimiento / turno asignado / pago registrado', d.meses.map(m => [m.nombre, `${m.vencimiento} (${m.vencimientoFuente}) / Sin dato / ${m.fechaPago || 'Sin dato'}`]), [.2, .8]);
    for (const hoja of d.hojasAuxiliares || []) {
      if (hoja.campos.length) tabla(`Referencia auxiliar: ${hoja.nombre}`, hoja.campos.map(c => [`${c.letra} · ${c.etiqueta}`, numero(c.valor)]));
    }
    for (const m of d.meses) {
      for (const r of m.recibos) tabla(`Recibo ${r.campos.recibo} · ${m.nombre}`, [
        ['CUT / expediente', r.codigo || r.declaracionId], ['Cobrado · Bs', numero(r.cobrado)], ['Estado', r.estado],
        ['Trabajadores', r.campos.trabajadores === null ? 'Sin dato' : String(r.campos.trabajadores)], ['Salario cotizable · Bs', numero(r.campos.salario)],
      ]);
      if (m.observaciones) tabla(`Observaciones · ${m.nombre}`, [['Registro oficial', m.observaciones]]);
    }
    if (!d.notificaciones.length) texto('Notificaciones: no hay notas de aviso o cargo emitidas en esta gestión.');
    for (const n of d.notificaciones) tabla(`${n.tipo} ${n.numero}`, [
      ['Emisión / vencimiento', `${n.emision} / ${n.vencimiento || 'Sin dato'}`], ['Estado / monto notificado · Bs', `${n.estado} / ${numero(n.monto)}`],
      ['Períodos consignados', n.periodos || 'Sin dato'], ['Observaciones', n.observaciones || 'Sin dato'],
      ['Entrega / receptor / firma', 'Sin dato / Sin dato / Sin dato'],
    ]);
  }
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => p.drawText(`Consulta de solo lectura · INTEGRA · Página ${i + 1} de ${paginas.length}`, { x: 36, y: 25, font: normal, size: 8, color: gris }));
  return Buffer.from(await pdf.save());
}
module.exports = { generar, PAGINA };
