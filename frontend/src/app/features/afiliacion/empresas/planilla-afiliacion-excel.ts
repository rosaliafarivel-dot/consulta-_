import { CAMPOS_PLANILLA, CAMPOS_PLANILLA_ANTERIOR } from './planilla-campos';
import { EXPEDICIONES, TIPOS_DOCUMENTO } from '../estados-afiliacion';

export interface FilaAfiliadoExcel {
  campos?: string[];
  id: string;
  nombre: string;
  documento: string;
}

export interface FilaAfiliadoRevisada extends FilaAfiliadoExcel {
  fila: number;
  errores: string[];
}

export const COLUMNAS_AFILIACION = ['ID', 'Nombre', 'Número de carnet'] as const;
const NS_HOJA = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_PAQUETE = 'http://schemas.openxmlformats.org/package/2006/relationships';
const NS_OFICINA = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MIME_EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const MAX_BYTES_ARCHIVO = 6 * 1024 * 1024;
const MAX_BYTES_XML = 20 * 1024 * 1024;
const MAX_FILAS = 20_000;

const prefijo = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const elementos = (origen: Document | Element, etiqueta: string): Element[] =>
  Array.from(origen.getElementsByTagNameNS('*', etiqueta));

function xmlSeguro(texto: string): string {
  return texto.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function filasXml(filas: readonly FilaAfiliadoExcel[], camposDetalle: readonly string[]): string {
  const datos = filas.every(fila => !!fila.campos)
    ? [camposDetalle, ...filas.map(fila => Array.from({ length: camposDetalle.length }, (_, i) => fila.campos?.[i] ?? ''))]
    : [COLUMNAS_AFILIACION, ...filas.map(fila => [fila.id, fila.nombre, fila.documento])];
  return datos.map((fila, indice) => {
    const renglon = indice + 1;
    const celdas = fila.map((dato, columna) => {
      const referencia = String.fromCharCode(65 + columna) + renglon;
      const estilo = indice === 0 ? 2 : 1;
      return `<c r="${referencia}" t="inlineStr" s="${estilo}"><is><t xml:space="preserve">${xmlSeguro(dato)}</t></is></c>`;
    }).join('');
    return `<row r="${renglon}">${celdas}</row>`;
  }).join('');
}

/** Escribe las celdas como texto para conservar ceros iniciales y códigos. */
export async function crearExcelAfiliacion(filas: readonly FilaAfiliadoExcel[]): Promise<Blob> {
  const { strToU8, zipSync } = await import('fflate');
  const tieneDatosDetallados = !filas.length || filas.some(fila => !!fila.campos);
  const camposDetalle = filas.find(fila => !!fila.campos)?.campos?.length === CAMPOS_PLANILLA_ANTERIOR.length
    ? CAMPOS_PLANILLA_ANTERIOR : CAMPOS_PLANILLA;
  const ultimaColumnaDetalle = camposDetalle.length === CAMPOS_PLANILLA_ANTERIOR.length ? 'Q' : 'V';
  const hoja = `<worksheet xmlns="${NS_HOJA}">
    <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols><col min="1" max="1" width="14" style="1" customWidth="1"/><col min="2" max="2" width="46" style="1" customWidth="1"/>
    <col min="3" max="${CAMPOS_PLANILLA.length}" width="24" style="1" customWidth="1"/></cols>
    <sheetData>${filasXml(filas, camposDetalle)}</sheetData><autoFilter ref="A1:${tieneDatosDetallados ? ultimaColumnaDetalle : "C"}${filas.length + 1}"/>
  </worksheet>`;
  const estilos = `<styleSheet xmlns="${NS_HOJA}">
    <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
    <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
      <xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
      <xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`;
  const aXml = (contenido: string) => strToU8(prefijo + contenido);
  const archivos = {
    '[Content_Types].xml': aXml(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
    </Types>`),
    '_rels/.rels': aXml(`<Relationships xmlns="${NS_PAQUETE}"><Relationship Id="rId1" Type="${NS_OFICINA}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': aXml(`<workbook xmlns="${NS_HOJA}" xmlns:r="${NS_OFICINA}"><sheets><sheet name="Afiliados" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': aXml(`<Relationships xmlns="${NS_PAQUETE}">
      <Relationship Id="rId1" Type="${NS_OFICINA}/worksheet" Target="worksheets/sheet1.xml"/>
      <Relationship Id="rId2" Type="${NS_OFICINA}/styles" Target="styles.xml"/>
    </Relationships>`),
    'xl/styles.xml': aXml(estilos),
    'xl/worksheets/sheet1.xml': aXml(hoja),
  };
  return new Blob([Uint8Array.from(zipSync(archivos, { level: 3 }))], { type: MIME_EXCEL });
}

function abrirXml(texto: string): Document {
  if (/<!DOCTYPE/i.test(texto)) throw new Error('El libro contiene XML no válido');
  const xml = new DOMParser().parseFromString(texto, 'application/xml');
  if (elementos(xml, 'parsererror').length) throw new Error('El libro contiene XML no válido');
  return xml;
}

function destinoHoja(libro: Document, relaciones: Document): string {
  const hojas = elementos(libro, 'sheet').filter(hoja => !/hidden/i.test(hoja.getAttribute('state') ?? ''));
  const hoja = hojas.find(item => item.getAttribute('name')?.trim().toLowerCase() === 'afiliados') ?? hojas[0];
  const referencia = hoja?.getAttributeNS(NS_OFICINA, 'id') ?? hoja?.getAttribute('r:id');
  const relacion = elementos(relaciones, 'Relationship').find(item => !!referencia && item.getAttribute('Id') === referencia);
  const destino = relacion?.getAttribute('Target');
  if (!destino || relacion?.getAttribute('TargetMode') === 'External') {
    throw new Error('El libro no contiene una hoja visible de afiliados');
  }
  const ruta = destino.startsWith('/') ? destino.slice(1) : 'xl/' + destino;
  return ruta.replace(/\/\.\//g, '/');
}

interface Celda {
  texto: string;
  problema: string | null;
}

const SIN_CELDA: Celda = { texto: '', problema: null };
const textoAgrupado = (nodos: Element[]): string =>
  nodos.filter(nodo => nodo.parentElement?.localName !== 'rPh').map(nodo => nodo.textContent ?? '').join('');

function leerCelda(nodo: Element, textos: string[]): Celda {
  if (elementos(nodo, 'f').length) return { texto: '', problema: 'contiene una fórmula' };
  const tipo = nodo.getAttribute('t') ?? 'n';
  const valor = elementos(nodo, 'v')[0]?.textContent ?? '';
  if (tipo === 's') return { texto: textos[Number(valor)] ?? '', problema: null };
  if (tipo === 'inlineStr') return { texto: textoAgrupado(elementos(nodo, 't')), problema: null };
  if (!valor) return SIN_CELDA;
  if (tipo === 'str' || (tipo === 'n' && /^\d{1,15}$/.test(valor))) return { texto: valor, problema: null };
  return { texto: valor, problema: 'debe escribirse como texto' };
}

function nombreCanonico(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function buscarColumnas(celdas: Map<string, Celda>): string[] {
  const nombres = [
    ['ID'],
    ['NOMBRE', 'NOMBRECOMPLETO'],
    ['NUMERODECARNET', 'NRODECARNET', 'NCARNET', 'CARNET', 'CI', 'CEDULADEIDENTIDAD'],
  ];
  const encabezados = [...celdas.values()].map(c => nombreCanonico(c.texto));
  const detallada = encabezados.includes('DOCUMENTO');
  const versionDetalle = detallada
    ? [CAMPOS_PLANILLA, CAMPOS_PLANILLA_ANTERIOR].find(version =>
      version.every(campo => encabezados.includes(nombreCanonico(campo))))
    : undefined;
  if (detallada && !versionDetalle) throw new Error('La planilla no corresponde al formato vigente de afiliaciones. Descarga la plantilla actualizada.');
  return (detallada ? versionDetalle!.map(c => [nombreCanonico(c)]) : nombres).map(candidatos => {
    const coincidencias = [...celdas.entries()].filter(([, celda]) => candidatos.includes(nombreCanonico(celda.texto)));
    if (coincidencias.length !== 1) {
      if (detallada) throw new Error('Columna ausente o repetida: ' + candidatos[0]);
      throw new Error('La primera fila con datos debe tener las columnas ID, Nombre y Número de carnet una sola vez');
    }
    return coincidencias[0][0];
  });
}

function revisarHoja(hoja: Document, textos: string[], calendario1904: boolean): FilaAfiliadoRevisada[] {
  const datos: FilaAfiliadoRevisada[] = [];
  let columnas: string[] | undefined;
  elementos(hoja, 'row').forEach((renglon, indice) => {
    const celdas = new Map(elementos(renglon, 'c').map(nodo => [
      nodo.getAttribute('r')?.match(/^([A-Z]+)\d+$/)?.[1] ?? '', leerCelda(nodo, textos),
    ]));
    if (!columnas) {
      if ([...celdas.values()].some(celda => celda.texto.trim() || celda.problema)) columnas = buscarColumnas(celdas);
      return;
    }
    const valores = columnas.map(columna => celdas.get(columna) ?? SIN_CELDA);
    if (valores.every(celda => !celda.texto.trim() && !celda.problema)) return;
    if (datos.length >= MAX_FILAS) throw new Error(`La planilla admite hasta ${MAX_FILAS.toLocaleString('es-BO')} filas`);
    const errores: string[] = [];
    if (columnas.length === CAMPOS_PLANILLA.length || columnas.length === CAMPOS_PLANILLA_ANTERIOR.length) {
      const fila = Number(renglon.getAttribute('r')) || indice + 1;
      const campos = valores.map(c => c.texto.trim());
      valores.forEach((c, i) => { if (c.problema) errores.push(CAMPOS_PLANILLA[i] + ' ' + c.problema); });
      const alias: Record<string,string> = {CN:'CERT_NAC', P:'PAS'};
      const documentoEntrada = alias[campos[0].toUpperCase()] ?? campos[0];
      const tipo = TIPOS_DOCUMENTO.find(t => [t.valor,t.etiqueta].some(v => nombreCanonico(v) === nombreCanonico(documentoEntrada)));
      if (!tipo) errores.push('Revise el tipo de documento');
      if (campos[3] && !EXPEDICIONES.includes(campos[3].toUpperCase())) errores.push('Revise el código del lugar de expedición');
      if (campos[8] && !['M','F','MASCULINO','FEMENINO'].includes(campos[8].toUpperCase())) errores.push('Sexo: use M o F');
      if (campos[9] && !['S','C','D','V','SOLTERO','CASADO','DIVORCIADO','VIUDO'].includes(campos[9].toUpperCase())) {
        errores.push('Estado civil: use S, C, D o V');
      }
      if (!(tipo?.valor === 'CI' ? /^\d{1,10}$/ : /^[a-z0-9-]{1,40}$/i).test(campos[1])) errores.push('Revise el número de documento');
      if (!/^[a-z0-9]{0,16}$/i.test(campos[2])) errores.push('Revise el complemento');
      if (!campos[4] || !campos[5]) errores.push('Complete nombres y primer apellido');
      const nombre = campos.slice(4,7).filter(Boolean).join(' ');
      if (nombre.length > 200 || !/^[-\p{L}\p{M} ,.'’]+$/u.test(nombre)) errores.push('Revise el nombre');
      if (campos.some(v => v.length > 300)) errores.push('Un campo supera los 300 caracteres');
      for (const indiceFecha of [7, 20, 21]) {
        if (campos[indiceFecha] && /^\d{1,5}$/.test(campos[indiceFecha])) {
          const base = calendario1904 ? Date.UTC(1904,0,1) : Date.UTC(1899,11,Number(campos[indiceFecha]) < 60 ? 31 : 30);
          campos[indiceFecha] = new Date(base + Number(campos[indiceFecha]) * 86400000).toISOString().slice(0,10);
        }
      }
      if (columnas.length === CAMPOS_PLANILLA.length) {
        const modalidad = nombreCanonico(campos[18]);
        if (campos[18] && !['INDEFINIDO','LABORALEVENTUAL','EVENTUAL'].includes(modalidad)) {
          errores.push('Tipo de contrato: use Indefinido o Laboral eventual');
        }
        if (campos[19] && !/^\d{1,12}(?:[.,]\d{1,2})?$/.test(campos[19])) errores.push('Salario mensual: escriba un monto numérico con hasta dos decimales');
        for (const indiceFecha of [20, 21]) {
          if (campos[indiceFecha] && !/^\d{4}-\d{2}-\d{2}$/.test(campos[indiceFecha]) &&
              !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(campos[indiceFecha])) {
            errores.push(`${CAMPOS_PLANILLA[indiceFecha]}: use día/mes/año`);
          }
        }
        for (const indiceFecha of [20, 21]) {
          const partes = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(campos[indiceFecha]);
          if (partes) campos[indiceFecha] = `${partes[3]}-${partes[2].padStart(2,'0')}-${partes[1].padStart(2,'0')}`;
          const valor = campos[indiceFecha];
          if (valor && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
            const fecha = new Date(`${valor}T00:00:00.000Z`);
            if (!Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== valor) {
              errores.push(`${CAMPOS_PLANILLA[indiceFecha]}: revise que la fecha exista`);
            }
          }
        }
        const contratos: Record<string, string> = { LABORALEVENTUAL: 'LABORAL_EVENTUAL', EVENTUAL: 'LABORAL_EVENTUAL' };
        if (contratos[modalidad]) campos[18] = contratos[modalidad];
        else if (modalidad === 'INDEFINIDO') campos[18] = modalidad;
        if (campos[19]) campos[19] = campos[19].replace(',', '.');
      }
      const documento = [campos[1],campos[2]].filter(Boolean).join('-').toUpperCase();
      const id = [tipo?.valor,campos[1],campos[2]].join(':').toUpperCase();
      datos.push({fila, id, nombre, documento, campos, errores});
      return;
    }
    valores.forEach(({ texto, problema }, i) => {
      if (problema) errores.push(`${COLUMNAS_AFILIACION[i]} ${problema}`);
      else if (!texto.trim()) errores.push(`Falta ${COLUMNAS_AFILIACION[i]}`);
    });
    const [id, nombre, documento] = valores.map(({ texto }) => texto.trim().replace(/\s+/g, ' '));
    const carnet = documento.toUpperCase().replace(/^CI\s+/, '').replace(/\s*-\s*/, '-');
    if (id.length > 80) errores.push('El ID supera los 80 caracteres');
    if (nombre && (nombre.length > 200 || !/^[-\p{L}\p{M} ,.'’]+$/u.test(nombre) || !/\p{L}/u.test(nombre))) {
      errores.push('Revise el nombre de la persona');
    }
    if (carnet && !/^\d{1,10}(?:-[A-Z0-9]{1,16})?$/.test(carnet)) {
      errores.push('Escriba el CI como 5765312 o 5765312-1A');
    }
    const fila = Number(renglon.getAttribute('r')) || indice + 1;
    datos.push({ fila, id, nombre, documento: carnet, errores });
  });
  if (!columnas) throw new Error('La hoja está vacía. Descarga la plantilla para ver los encabezados.');
  if (columnas.length === CAMPOS_PLANILLA.length || columnas.length === CAMPOS_PLANILLA_ANTERIOR.length) {
    verificarDuplicados(datos, 'id', 'Documento');
    return datos;
  }
  verificarDuplicados(datos, 'id', 'ID');
  verificarDuplicados(datos, 'documento', 'Número de carnet');
  return datos;
}

function verificarDuplicados(filas: FilaAfiliadoRevisada[], campo: 'id' | 'documento', etiqueta: string): void {
  const repetidos = new Map<string, FilaAfiliadoRevisada[]>();
  for (const fila of filas) {
    const clave = fila[campo].normalize('NFKC').toUpperCase().replace(/\s+/g, '');
    if (!clave) continue;
    const grupo = repetidos.get(clave);
    if (grupo) grupo.push(fila);
    else repetidos.set(clave, [fila]);
  }
  for (const grupo of repetidos.values()) {
    if (grupo.length < 2) continue;
    for (const fila of grupo) {
      const otra = grupo[0] === fila ? grupo[1] : grupo[0];
      fila.errores.push(`${etiqueta} duplicado con fila ${otra.fila}`);
    }
  }
}

export async function revisarExcelAfiliacion(archivo: Blob): Promise<FilaAfiliadoRevisada[]> {
  if (!archivo.size || archivo.size > MAX_BYTES_ARCHIVO) throw new Error('Selecciona un Excel de hasta 6 MB');
  const { strFromU8, unzipSync } = await import('fflate');
  let bytesXml = 0;
  const zip = unzipSync(new Uint8Array(await archivo.arrayBuffer()), {
    filter(entrada) {
      if (!entrada.name.startsWith('xl/') || !/\.(xml|rels)$/i.test(entrada.name)) return false;
      bytesXml += entrada.originalSize;
      if (bytesXml > MAX_BYTES_XML) throw new Error('La planilla expandida supera el tamaño permitido');
      return true;
    },
  });
  const leer = (ruta: string) => {
    if (!zip[ruta]) throw new Error('Descarga la plantilla y guarda el archivo en formato Excel (.xlsx)');
    return abrirXml(strFromU8(zip[ruta]));
  };
  const rutaHoja = destinoHoja(leer('xl/workbook.xml'), leer('xl/_rels/workbook.xml.rels'));
  const textos = zip['xl/sharedStrings.xml']
    ? elementos(leer('xl/sharedStrings.xml'), 'si').map(nodo => textoAgrupado(elementos(nodo, 't')))
    : [];
  const calendario = elementos(leer('xl/workbook.xml'), 'workbookPr')[0]?.getAttribute('date1904');
  return revisarHoja(leer(rutaHoja), textos, calendario === '1' || calendario === 'true');
}
