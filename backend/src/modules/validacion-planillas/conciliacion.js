const { normalizarTipoDocumento } = require('../../utils/documento-identidad');
const { CAMPOS, ETIQUETAS_CAMPOS, CLAVES, SALARIOS, normalizar } = require('./excel');
const { compararNombreSigep } = require('./sigep');

const IDENTIDAD = CLAVES.slice(0, 6);
const IDENTIDAD_SIGEP = ['numeroDocumento', 'complemento', 'nombreCompleto'];
const SALARIOS_SIGEP = ['diasPagados', 'haberBasico', 'bonoAntiguedad', 'otrosIngresos', 'rcIva', 'afp', 'otrosDescuentos'];
const TIPOS = new Set(['CI', 'CIE', 'PAS', 'CERT_NAC', 'OTRO']);
const documento = (datos) => !datos?.documentoInvalidoExcel
  && typeof datos?.numeroDocumento === 'string'
  && /^[\p{L}\d][\p{L}\d ./-]{0,39}$/u.test(datos.numeroDocumento.trim());
const tipoValido = (datos) => typeof datos.tipoDocumento === 'string'
  && !!datos.tipoDocumento && TIPOS.has(normalizarTipoDocumento(datos.tipoDocumento));
const complementoValido = (datos) => datos.complemento == null
  || (typeof datos.complemento === 'string' && /^[\p{L}\d /-]{0,16}$/u.test(datos.complemento));
const parteDoc = (valor) => String(valor ?? '').trim().toUpperCase();
const clave = (datos) => JSON.stringify([normalizarTipoDocumento(datos.tipoDocumento), parteDoc(datos.numeroDocumento), parteDoc(datos.complemento)]);
const nombreCompleto = (datos) => datos.nombreCompleto || [datos.nombres, datos.primerApellido, datos.segundoApellido].filter(Boolean).join(' ');
const importe = (valor) => typeof valor === 'number' ? valor : /^\d{1,12}(?:[.,]\d{1,2})?$/.test(String(valor ?? ''))
  ? Number(String(valor).replace(',', '.')) : NaN;
const SALARIO_REQUERIDO = new Set(['diasPagados', 'haberBasico']);
const mensajeAfiliacion = 'No se encontró una afiliación válida para esta empresa y período';

function parecido(valor, oficial) {
  const a = [...normalizar(valor)], b = [...normalizar(oficial)];
  if (!a.length || !b.length || a.length > 160 || b.length > 160 || Math.abs(a.length - b.length) > 2) return false;
  let anterior = b.map((_, i) => i + 1);
  anterior.unshift(0);
  for (const [i, letra] of a.entries()) {
    const actual = [i + 1];
    for (const [j, otra] of b.entries()) {
      actual.push(Math.min(anterior[j + 1] + 1, actual[j] + 1, anterior[j] + Number(letra !== otra)));
    }
    anterior = actual;
  }
  return anterior[b.length] <= 2;
}

function conciliar(filas, padron, metadatos = null) {
  const pendientes = [], validadas = [], subsanables = {}, omitidas = [];
  const porDocumento = new Map(), porClave = new Map(), declaradas = new Set();
  const activas = filas.filter(fila => !fila.retirada);
  const esFormatoSigep = metadatos?.formato === 'SIGEP' || filas.some(f => f.datos?.formato === 'SIGEP');
  const duplicados = new Map();
  for (const fila of activas) {
    if (!documento(fila.datos)) continue;
    const k = clave(fila.datos);
    duplicados.set(k, (duplicados.get(k) ?? 0) + 1);
  }
  for (const afiliado of padron) {
    if (!afiliado.verificada || !documento(afiliado.identidad)
      || !tipoValido(afiliado.identidad) || !complementoValido(afiliado.identidad)) continue;
    const k = clave(afiliado.identidad);
    const d = parteDoc(afiliado.identidad.numeroDocumento);
    porClave.set(k, [...(porClave.get(k) ?? []), afiliado]);
    porDocumento.set(d, [...(porDocumento.get(d) ?? []), afiliado]);
  }
  function observar(fila, codigo, campo, detalle, accion, oficial = null, editables = [], regularizar = false) {
    const obs = {
      id: `${fila.id}:${codigo}:${campo}`, registroId: fila.id, codigo, campo,
      etiqueta: ETIQUETAS_CAMPOS[campo] ?? CAMPOS[campo] ?? 'Afiliación', detalle, accion, oficial, regularizar,
      hoja: fila.hoja, fila: fila.fila, celda: fila.celdas[campo] ?? null,
      documento: fila.datos.numeroDocumento ?? '', nombre: nombreCompleto(fila.datos), estado: 'Pendiente',
    };
    pendientes.push(obs);
    const camposBase = fila.datos?.formato === 'SIGEP' || esFormatoSigep ? [...SALARIOS, ...SALARIOS_SIGEP] : SALARIOS;
    const anterior = subsanables[fila.id] ?? { id: fila.id, hoja: fila.hoja, fila: fila.fila, datos: fila.datos, omitida: !!fila.omitida, campos: [], observaciones: [] };
    const permitidos = fila.origenPadron ? editables.filter(c => camposBase.includes(c)) : editables;
    anterior.campos = [...new Set([...anterior.campos, ...permitidos])];
    anterior.observaciones.push(obs.id);
    subsanables[fila.id] = anterior;
  }

  for (const obsPlanilla of metadatos?.observacionesPlanilla || []) {
    observar(
      { id: 'planilla', hoja: filas[0]?.hoja || 'Planilla de Sueldos', fila: null, celdas: {}, datos: {} },
      obsPlanilla.codigo,
      obsPlanilla.etiqueta || 'planilla',
      obsPlanilla.detalle,
      obsPlanilla.accion,
    );
  }

  for (const fila of activas) {
    const antes = pendientes.length;
    const { datos } = fila;
    const esSigep = datos?.formato === 'SIGEP';
    const camposIdentidad = esSigep ? IDENTIDAD_SIGEP : IDENTIDAD;
    const camposSalario = esSigep ? SALARIOS_SIGEP : SALARIOS;

    for (const campo of fila.invalidas) {
      observar(fila, 'CELDA_NO_PERMITIDA', campo, 'La celda contiene una fórmula, un valor no admitido o texto demasiado largo.', 'Reemplácela con un valor literal.', null, [campo]);
    }
    const docValido = documento(datos);
    if (!tipoValido(datos)) observar(fila, 'TIPO_DOCUMENTO', 'tipoDocumento', 'El tipo de documento está vacío o no está reconocido.', 'Indique el tipo registrado en Afiliaciones.', null, ['tipoDocumento']);
    if (!docValido) observar(fila, 'DOCUMENTO', 'numeroDocumento', 'El documento está vacío o su formato no es válido. Debe estar escrito como texto.', 'Corrija el documento conservando sus ceros iniciales.', null, camposIdentidad);
    if (!complementoValido(datos)) observar(fila, 'COMPLEMENTO', 'complemento', 'El complemento no tiene un formato válido.', 'Ingrese el complemento correctamente.', null, ['complemento']);

    if (esSigep) {
      const nom = datos.nombreCompleto;
      if (typeof nom !== 'string' || !nom || !/^[\p{L}\p{M} .’'-]{2,200}$/u.test(nom)) {
        observar(fila, 'NOMBRE_INVALIDO', 'nombreCompleto', 'El nombre completo está incompleto o contiene caracteres no admitidos.', 'Ingrese los apellidos y nombres tal como figuran en Afiliaciones.', null, ['nombreCompleto']);
      }
      for (const errArit of datos.erroresAritmeticos || []) {
        observar(fila, 'SALARIO_INVALIDO', errArit.campo, errArit.detalle, 'Corrija los importes o descuentos para garantizar consistencia exacta.', null, ['haberBasico', 'bonoAntiguedad', 'otrosIngresos', 'rcIva', 'afp', 'otrosDescuentos']);
      }
    } else {
      for (const campo of IDENTIDAD.slice(3)) {
        const valor = datos[campo];
        if ((valor == null || valor === '') && campo === 'segundoApellido') continue;
        if (typeof valor !== 'string' || !valor || !/^[\p{L}\p{M} .’'-]{1,160}$/u.test(valor)) {
          observar(fila, 'NOMBRE_INVALIDO', campo, 'El nombre o apellido está incompleto o contiene caracteres no admitidos.', 'Ingrese el texto tal como figura en Afiliaciones.', null, [campo]);
        }
      }
    }

    for (const campo of camposSalario) {
      if (fila.invalidas.includes(campo)) continue;
      const valor = datos[campo];
      if (!SALARIO_REQUERIDO.has(campo) && (valor == null || valor === '')) continue;
      const numero = importe(valor);
      const valido = campo === 'diasPagados' ? Number.isInteger(numero) && numero >= 0 && numero <= 31
        : Number.isFinite(numero) && numero >= 0 && numero < 1e12 && Math.abs(numero - Math.round(numero * 100) / 100) < 1e-9;
      if (!valido) observar(fila, 'SALARIO_INVALIDO', campo, campo === 'diasPagados' ? 'Se espera un número entero de 0 a 31 días.' : 'Se espera un importe no negativo con hasta dos decimales.', 'Corrija el dato salarial en el borrador.', null, [campo]);
    }

    if (tipoValido(datos) && docValido && complementoValido(datos)) {
      const k = clave(datos);
      if (duplicados.get(k) > 1) {
        observar(fila, 'DUPLICADO', 'numeroDocumento', 'El documento y su complemento se repiten en el borrador.', 'Corrija la identidad o retire la fila duplicada.', null, camposIdentidad);
      }
      const coincidencias = porClave.get(k) ?? [];
      if (coincidencias.length === 1) {
        const afiliado = coincidencias[0];
        declaradas.add(afiliado.id);
        if (esSigep) {
          const cmp = compararNombreSigep(datos.nombreCompleto, afiliado.identidad, parecido);
          if (!cmp.coincide) {
            observar(fila, cmp.cercano ? 'POSIBLE_ERROR_ESCRITURA' : 'IDENTIDAD_INCOMPATIBLE', 'nombreCompleto',
              cmp.cercano ? 'Posible error ortográfico en el nombre completo declarado.' : 'El nombre completo declarado difiere de Afiliaciones.',
              'Corrija el nombre completo o solicite la regularización en Afiliaciones.', cmp.oficial, ['nombreCompleto']);
          }
        } else {
          for (const campo of IDENTIDAD.slice(3)) {
            const oficial = afiliado.identidad[campo];
            if (normalizar(datos[campo]) === normalizar(oficial)) continue;
            const posible = parecido(datos[campo], oficial);
            observar(fila, posible ? 'POSIBLE_ERROR_ESCRITURA' : 'IDENTIDAD_INCOMPATIBLE', campo,
              posible ? 'Posible error ortográfico en el dato declarado.' : 'El dato declarado difiere de Afiliaciones.',
              'Corrija el borrador o solicite la regularización en Afiliaciones.', oficial, [campo]);
          }
        }
      } else {
        const mismoDoc = porDocumento.get(parteDoc(datos.numeroDocumento)) ?? [];
        const falloComplemento = !coincidencias.length && mismoDoc.some(a => a.identidad.tipoDocumento === normalizarTipoDocumento(datos.tipoDocumento));
        observar(fila, coincidencias.length ? 'IDENTIDAD_AMBIGUA' : falloComplemento ? 'COMPLEMENTO_NO_VERIFICADO' : 'SIN_AFILIACION_VALIDA',
          falloComplemento ? 'complemento' : 'numeroDocumento',
          coincidencias.length ? 'La identidad es ambigua en el padrón del período.' : mensajeAfiliacion,
          'Revise el documento y el complemento. Si son correctos, regularice la afiliación por el canal institucional.', null, camposIdentidad, true);
      }
    }
    if (pendientes.length === antes) validadas.push(fila.id);
  }

  for (const afiliado of padron) {
    if (declaradas.has(afiliado.id)) continue;
    const identidadPadron = esFormatoSigep
      ? {
        formato: 'SIGEP',
        ...afiliado.identidad,
        nombreCompleto: [afiliado.identidad.primerApellido, afiliado.identidad.segundoApellido, afiliado.identidad.nombres].filter(Boolean).join(' '),
        documentoOriginal: [afiliado.identidad.numeroDocumento, afiliado.identidad.complemento].filter(Boolean).join('-'),
        cargo: afiliado.cargo || 'EMPLEADO',
      }
      : afiliado.identidad;
    const fila = { id: afiliado.id, hoja: null, fila: null, omitida: true, celdas: {}, datos: identidadPadron };
    if (!afiliado.verificada || !documento(fila.datos) || porClave.get(clave(fila.datos))?.length !== 1) {
      observar({ ...fila, datos: {} }, 'PADRON_NO_VERIFICABLE', 'afiliacion', 'Un registro del padrón del período carece de patronal o identidad verificable.', 'Solicite una revisión del padrón en Afiliaciones.', null, [], true);
      continue;
    }
    omitidas.push(fila.id);
    observar(fila, 'OMITIDA', 'afiliacion', 'Un trabajador del padrón del período falta en la planilla.', 'Complete los datos salariales del afiliado identificado.', null, esFormatoSigep ? SALARIOS_SIGEP : SALARIOS);
  }
  if (!activas.length && !pendientes.length) {
    observar({ id: 'planilla', datos: {}, celdas: {}, hoja: null, fila: null }, 'SIN_REGISTROS', 'afiliacion',
      'El borrador quedó sin registros verificables.', 'Cargue una nueva planilla con los trabajadores del período.');
  }
  const incorrectas = activas.length - validadas.length;
  const denominador = activas.length + padron.length - declaradas.size;
  return {
    estado: !pendientes.length ? 'VALIDADA' : pendientes.some(o => o.regularizar) ? 'PENDIENTE_REGULARIZACION' : 'OBSERVADA',
    pendientes, validadas, subsanables,
    resumen: {
      declaradas: activas.length, validadas: validadas.length, incorrectas, omitidas: omitidas.length,
      duplicadas: activas.filter(f => documento(f.datos) && duplicados.get(clave(f.datos)) > 1).length,
      observaciones: pendientes.length, subsanadas: activas.filter(f => f.subsanada && !subsanables[f.id]).length,
      avance: denominador ? Math.floor(100 * validadas.length / denominador) : 0,
    },
  };
}

module.exports = { conciliar };
