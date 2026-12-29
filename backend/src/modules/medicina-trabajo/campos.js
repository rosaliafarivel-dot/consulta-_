/**
 * Campos de los formularios clínicos, con las opciones y textos iniciales del sistema original.
 * La pantalla y la impresión se arman con esta misma lista, así no se repiten en cada tipo de examen.
 */
const c = require('./comun');

const t = (clave, etiqueta, inicial = '', max = 100) => ({ clave, etiqueta, tipo: 'texto', inicial, max });
const a = (clave, etiqueta, inicial = '', max = 3000) => ({ clave, etiqueta, tipo: 'area', inicial, max });
const lista = (clave, etiqueta, opciones, inicial = '') => ({ clave, etiqueta, tipo: 'lista', inicial, opciones: opciones.map((o) => (Array.isArray(o) ? o : [o, o])) });
/** Texto libre con sugerencias. */
const sug = (clave, etiqueta, sugerencias, inicial = '', max = 100) => ({ ...t(clave, etiqueta, inicial, max), sugerencias });
const seccion = (titulo, campos, extra = {}) => ({ titulo, campos, ...extra });

const ESTADO_CIVIL = [['SOLTERO', 'Soltero/a'], ['CASADO', 'Casado/a'], ['DIVORCIADO', 'Divorciado/a'], ['VIUDO', 'Viudo/a'], ['UNION_LIBRE', 'Unión libre']];
const DOMINANCIA = [['DIESTRO', 'Diestro'], ['ZURDO', 'Zurdo'], ['AMBIDIESTRO', 'Ambidiestro']];
const GRUPO = [['A+', 'A Positivo'], ['A-', 'A Negativo'], ['B+', 'B Positivo'], ['B-', 'B Negativo'], ['AB+', 'AB Positivo'], ['AB-', 'AB Negativo'], ['O+', 'O Positivo'], ['O-', 'O Negativo']];
const FRECUENCIA = ['NIEGA', 'OCASIONAL', 'MENSUAL', 'QUINCENAL', 'SEMANAL', 'INTERDIARIO', 'DIARIO'];
const CONCLUSION = { APTO: 'APTO PARA EL CARGO', APTO_R: 'APTO CON RESTRICCIONES', NO_APTO: 'NO APTO PARA EL CARGO' };
const ROL_LABORAL = [
  ['ACTIVO_SIN_ALTERACION', 'Activo-Sin Alteración'], ['ROL_RECORTADO', 'Rol Laboral Recortado'], ['ROL_ADAPTADO', 'Rol Laboral Adaptado'],
  ['CAMBIO_ROL', 'Cambio de Rol Laboral'], ['ROL_CONDICIONES_ESPECIALES', 'Rol Laboral En Condiciones Especiales'], ['SIN_POSIBILIDAD_ROL', 'Sin posibilidad De Rol Laboral'],
];

// ── Certificados de Pre, Post y Control ──────────────────────────

const CARGO = { PRE: 'Cargo al que postula', POST: 'Cargo ocupado', CONTROL: 'Cargo actual' };

const certificado = (tipo) => [
  seccion('Datos del examen', [t('cargo', CARGO[tipo], '', 200), lista('dominancia', 'Dominancia', DOMINANCIA, 'DIESTRO')], { clave: 'datos' }),
  seccion('Antecedentes personales patológicos', [
    a('enfermedades', 'Enfermedades', 'NIEGA ENFERMEDADES PREVIAS'), a('cirugias', 'Cirugías', 'NIEGA CIRUGIAS PREVIAS'), a('accidentes', 'Accidentes', 'NINGUNO'),
    a('transfusiones', 'Transfusiones', 'NINGUNO'), a('alergias', 'Alergias', 'NINGUNO'), a('antecedentes_familiares', 'Antecedentes familiares', 'NINGUNO'),
  ], { clave: 'patologicos' }),
  seccion('Antecedentes no patológicos (hábitos)', [
    t('alcohol_anios', 'Alcohol: años de exposición', '', 20), lista('alcohol_frecuencia', 'Alcohol: frecuencia', FRECUENCIA),
    t('cigarrillo_anios', 'Cigarrillo: años de exposición', '', 20), lista('cigarrillo_frecuencia', 'Cigarrillo: frecuencia', FRECUENCIA),
    t('drogas_anios', 'Drogas: años de exposición', '', 20), lista('drogas_frecuencia', 'Drogas: frecuencia', FRECUENCIA), t('drogas_descripcion', 'Drogas: descripción', '', 300),
    t('otros_habitos', 'Otros hábitos', '', 300), a('deportes', 'Deportes', 'NINGUNO'),
  ], { clave: 'habitos' }),
  seccion('Antecedentes ginecológicos', [
    t('menarca', 'Menarca', '', 20), t('fum', 'F.U.M.', '', 50), t('ritmo', 'Ritmo', '', 20), t('gesta', 'Gesta', '', 10), t('para', 'Para', '', 10), t('abortos', 'Abortos', '', 10),
    t('cesareas', 'Cesáreas', '', 10), t('hijos_vivos', 'Hijos vivos', '', 10), t('ultimo_pap', 'Último PAP', '', 50),
  ], { clave: 'ginecologicos', soloMujer: true }),
  seccion('Examen físico', [
    a('estado_general', 'Estado general / Anamnesis', 'BUEN ESTADO DE SALUD, REFIERE SENTIRSE BIEN DE SALUD'), a('piel', 'Piel', 'NORMOCOLOREADA'),
    a('ojos', 'Ojos', 'AGUDEZA VISUAL CONSERVADA'), a('oidos', 'Oídos', 'AGUDEZA AUDITIVA CONSERVADA'), a('nariz_boca_faringe', 'Nariz, boca y faringe', 'NORMOCOLOREADA'),
    a('corazon', 'Corazón', 'RUIDOS CARDIACOS NORMO FONETICOS, SIN SOBRE AGREGADOS'), a('pulmones', 'Pulmones', 'MURMULLO VESICULAR CONSERVADO'),
    a('ap_digestivo', 'Ap. digestivo', 'RHA(+) NORMOACTIVOS, NO DOLOROSO'), a('ap_locomotor', 'Ap. locomotor', 'TONO Y TROFISMO CONSERVADO SIN LIMITACION EN EXTREMIDADES'),
    a('ap_vascular', 'Ap. vascular', 'SIN PARTICULARIDAD'), a('ap_genitourinario', 'Ap. genitourinario', 'PUÑO PERCUSION(-), PUNTOS URETERALES (-)'),
    a('estado_psiquico', 'Estado psíquico mental', 'ACTIVO, REACTIVO Y FUNCIONES MENTALES SUPERIORES CONSERVADAS'),
    a('radiografia_torax', 'Rad. P.A. tórax', 'INFORME REPORTA TORAX RADIOLOGICAMENTE NORMAL'),
    a('diagnostico_laboratorial', 'Exámenes de diagnóstico laboratorial', tipo === 'CONTROL' ? '' : 'EXAMENES DE LABORATORIO DENTRO DE PARAMETROS NORMALES'),
    lista('grupo_sanguineo', 'Grupo sanguíneo', GRUPO),
  ], { clave: 'fisico' }),
  seccion('Impresión diagnóstica y recomendaciones', [a('diagnostico_propio', 'Diagnóstico propio'), a('recomendaciones', 'Recomendaciones')], { clave: 'final' }),
];

// ── Revisión médica de incapacidad ───────────────────────────────

const REVISION_INCAP = [
  seccion('Datos generales', [
    t('ci', 'C.I.', '', 20), t('ocupacion', 'Ocupación', '', 200), t('domicilio', 'Domicilio', '', 300), lista('estado_civil', 'Estado civil', ESTADO_CIVIL),
    t('lugar_nacimiento', 'Lugar de nacimiento', '', 200), t('fuente_informacion', 'Fuente de información', 'PACIENTE Y FOTOSTÁTICA DEL HISTORIAL CLÍNICO', 300),
  ], { clave: 'datos' }),
  seccion('Antecedentes personales no patológicos', [a('antecedentes_no_patologicos', 'Antecedentes', 'NIEGA CONSUMO DE SUSTANCIAS ADICTIVAS.')], { clave: 'no_patologicos' }),
  seccion('Antecedentes familiares', [a('familia_madre', 'Madre'), a('familia_padre', 'Padre'), a('familia_hermanos', 'Hermanos'), a('familia_conyuge', 'Esposa/Cónyuge'), a('familia_hijos', 'Hijos')], { clave: 'familiares' }),
  seccion('Antecedentes personales patológicos', [
    a('antecedente_quirurgico', 'Antecedente quirúrgico', 'NIEGA CIRUGÍAS PREVIAS'), a('enfermedades_previas', 'Enfermedades previas', 'NIEGA ENFERMEDADES PREVIAS'), a('alergias', 'Alergias', 'NINGUNO'),
  ], { clave: 'patologicos' }),
  seccion('Antecedentes ginecoobstétricos', [
    t('menarca', 'Menarca', '', 20), t('fum', 'F.U.M.', '', 50), t('ritmo', 'Ritmo', '', 20), t('gesta', 'Gesta', '', 10), t('para', 'Para', '', 10), t('cesareas', 'Cesáreas', '', 10), t('abortos', 'Abortos', '', 10),
  ], { clave: 'ginecologicos', soloMujer: true }),
  seccion('Accidente de trabajo (si corresponde)', [
    { clave: 'accidente_fecha', etiqueta: 'Fecha del accidente', tipo: 'fecha', inicial: '' }, t('accidente_hora', 'Hora del accidente', '', 20), t('accidente_lugar', 'Lugar donde ocurrió', '', 300),
    a('accidente_como', 'Cómo ocurrió el accidente'), a('accidente_causas', 'Causas del accidente'), a('accidente_descripcion', 'Descripción completa del accidente'),
    a('accidente_labor', 'Labor que realizaba en ese momento'), t('accidente_fuente', 'Fuente (copia del formulario de accidente)', '', 300),
  ], { clave: 'accidente' }),
  seccion('Historia de la enfermedad', [a('historia_enfermedad', 'Historia', '', 8000)], { clave: 'historia' }),
  seccion('Examen físico general', [
    a('examen_fisico_general', 'Examen general', 'PACIENTE DE REGULAR A MAL ESTADO GENERAL CON PIEL Y MUCOSAS HIDRATADAS NORMOCOLOREADAS, ORIENTADO/A EN TIEMPO ESPACIO Y PERSONA.'),
    lista('dominancia', 'Dominancia', DOMINANCIA, 'DIESTRO'), lista('grupo_sanguineo', 'Grupo sanguíneo', GRUPO),
  ], { clave: 'general' }),
  seccion('Examen físico segmentario', [
    a('seg_cabeza', 'Cabeza', 'NORMOCÉFALA, NO SE PALPAN DEPRESIONES NI EMINENCIAS. OJOS: PUPILAS ISOCÓRICAS FOTOREACTIVAS, AGUDEZA VISUAL CONSERVADA. PABELLONES AURICULARES NORMOIMPLANTADOS, AGUDEZA AUDITIVA CONSERVADA.'),
    a('seg_cuello', 'Cuello', 'CILÍNDRICO SIMÉTRICO, NO INGURGITACIÓN YUGULAR, NO SE PALPA TIROIDES. MOVILIDAD CONSERVADA, ARCOS DE MOVIMIENTO CONSERVADOS SIN RESTRICCIONES.'),
    a('seg_torax', 'Tórax', 'SIMÉTRICO. CORAZÓN: RUIDOS CARDÍACOS RÍTMICOS Y NORMOFONÉTICOS, NO SE AUSCULTA SOPLO. PULMONES: MURMULLO VESICULAR CONSERVADO.'),
    a('seg_abdomen', 'Abdomen', 'PLANO, BLANDO DEPRESIBLE, RHA (+) NORMOACTIVOS, NO VISCEROMEGALIAS, NO CIRCULACIÓN COLATERAL.'),
    a('seg_genitourinario', 'Genitourinario', 'PUNTOS URETERALES SUPERIOR Y MEDIO (-) BILATERAL. PUÑO PERCUSIÓN LUMBAR (-) BILATERAL.'),
    a('seg_extremidades', 'Extremidades', 'EJES CLÍNICOS CONSERVADOS, ARCOS DE MOVIMIENTO SIN RESTRICCIÓN. BM 5/5 PARA MIEMBROS SUPERIORES E INFERIORES. TONO Y TROFISMO CONSERVADO. ROTs (++) NORMAL. REALIZA MARCHA NORMAL.'),
    a('seg_columna_dorso_lumbar', 'Columna dorso lumbar'),
    a('seg_neurologico', 'Neurológico', 'PACIENTE VIGIL. ORIENTADO EN TIEMPO, ESPACIO Y PERSONA. MEMORIA ANTERÓGRADA Y RETRÓGRADA CONSERVADA. SENSIBILIDAD SUPERFICIAL Y PROFUNDA CONSERVADA. BM 5/5. ROTs (++) NORMAL. PARES CRANEALES SIN ALTERACIÓN. CONTROL DE ESFÍNTERES CONSERVADO. GLASGOW 15/15. ROMBERG (-). REALIZA MARCHA NORMAL.'),
    a('examen_mental', 'Examen mental', 'LÚCIDO, ORIENTADO EN LAS TRES ESFERAS DE LA MENTE. MEMORIAS ANTERÓGRADAS Y RETRÓGRADAS CONSERVADAS. ATENCIÓN CONSERVADA. JUICIO DE REALIDAD CONSERVADO. INTROSPECCIÓN DE CURSO REGULAR.'),
  ], { clave: 'segmentario' }),
  seccion('Pérdida de la capacidad laboral', [
    lista('rol_laboral', 'Rol laboral', ROL_LABORAL), a('avd_labor', 'Labor habitual'), a('avd_tareas', 'Tareas y operaciones'), a('avd_componentes', 'Componentes del desempeño'),
    a('avd_tiempo', 'Tiempo de ejecución'), a('avd_integracion', 'Forma de integración laboral'),
  ], { clave: 'capacidad' }),
  seccion('Actividades y exámenes', [
    a('actividades_ocupacionales', 'Actividades ocupacionales'), a('actividades_sociales', 'Actividades sociales'), a('examenes_lab_gabinete', 'Exámenes de laboratorio y gabinete', 'EN FOTOSTÁTICA DEL HISTORIAL CLÍNICO.'),
  ], { clave: 'actividades' }),
  seccion('Conclusión y recomendaciones', [a('diagnostico_propio', 'Conclusión', '', 8000), a('recomendaciones', 'Recomendaciones', '', 8000)], { clave: 'final' }),
];

// ── Informes ─────────────────────────────────────────────────────

const CUALITATIVO = ['NEGATIVO', 'TRAZAS', 'POSITIVO (+)', 'POSITIVO (++)', 'POSITIVO (+++)'];
const CANTIDAD = ['NO SE OBSERVAN', 'ESCASAS', 'MODERADAS', 'ABUNDANTES'];

const LAB = [
  seccion('Datos generales', [
    lista('rpr', 'RPR', ['NO REACTIVO', 'REACTIVO'], 'NO REACTIVO'), lista('grupo_sanguineo', 'Grupo sanguíneo', ['A', 'B', 'AB', 'O']), lista('factor_rh', 'Factor Rh', [['POSITIVO', 'Positivo (+)'], ['NEGATIVO', 'Negativo (-)']]),
  ]),
  seccion('Química sanguínea', [{ ...t('glicemia', 'Glicemia', '', 50), unidad: 'mg/dL', referencia: '70 - 110' }, { ...t('creatinina', 'Creatinina', '', 50), unidad: 'mg/dL', referencia: '0.5 - 1.3' }]),
  seccion('Examen general de orina: físico', [
    sug('orina_volumen', 'Volumen (mL)', ['10', '20', '30', '40', '50', '60', '80', '100', '150', '200']),
    lista('orina_color', 'Color', ['AMARILLO', 'AMARILLO CLARO', 'AMARILLO OSCURO', 'ÁMBAR', 'ANARANJADO', 'ROJO', 'MARRÓN'], 'AMARILLO'),
    lista('orina_aspecto', 'Aspecto', ['LIGERAMENTE OPALESCENTE', 'LÍMPIDO', 'OPALESCENTE', 'TURBIO'], 'LÍMPIDO'),
    lista('orina_densidad', 'Densidad', ['1.005', '1.010', '1.015', '1.020', '1.025', '1.030'], '1.015'),
    lista('orina_ph', 'pH', ['5.0', '5.5', '6.0', '6.5', '7.0', '7.5', '8.0', '8.5', '9.0'], '6.0'),
  ]),
  seccion('Examen general de orina: químico', [
    lista('orina_glucosa', 'Glucosa', CUALITATIVO, 'NEGATIVO'), lista('orina_cetonas', 'Cetonas', CUALITATIVO, 'NEGATIVO'), sug('orina_proteinas', 'Proteínas', CUALITATIVO, 'NEGATIVO'),
    lista('orina_nitritos', 'Nitritos', CUALITATIVO, 'NEGATIVO'), sug('orina_urobilinogeno', 'Urobilinógeno', ['NORMAL', 'ELEVADO'], 'NORMAL'), sug('orina_bilirrubina', 'Bilirrubina', CUALITATIVO, 'NEGATIVO'),
    lista('orina_hemoglobina', 'Hemoglobina', CUALITATIVO, 'NEGATIVO'),
  ]),
  seccion('Examen general de orina: microscópico', [
    sug('orina_eritrocitos', 'Eritrocitos', ['0 - 2 /CAMPO', '3 - 5 /CAMPO', '6 - 10 /CAMPO', '11 - 20 /CAMPO', '> 20 /CAMPO', 'ABUNDANTES']),
    sug('orina_leucocitos', 'Leucocitos', ['0 - 5 /CAMPO', '6 - 10 /CAMPO', '11 - 20 /CAMPO', '21 - 50 /CAMPO', '> 50 /CAMPO', 'ABUNDANTES']),
    sug('orina_piocitos', 'Piocitos', ['0 - 2 /CAMPO', '3 - 5 /CAMPO', '6 - 10 /CAMPO', '> 10 /CAMPO', 'ABUNDANTES']),
    sug('orina_cel_epiteliales', 'Cél. epiteliales', CANTIDAD.slice(1)), sug('orina_cel_renal', 'Cél. renal', CANTIDAD), lista('orina_bacterias', 'Bacterias', CANTIDAD, 'NO SE OBSERVAN'),
    sug('orina_cilindros', 'Cilindros', CANTIDAD),
    sug('orina_cristales', 'Cristales', ['DE ÁCIDO ÚRICO', 'FOSFATOS AMORFOS', 'MICRO OXALATO DE CALCIO', 'OXALATO DE CALCIO', 'SE OBSERVA URATOS AMORFOS ABUNDANTE', 'SE OBSERVA URATOS AMORFOS ESCASO', 'SE OBSERVA URATOS AMORFOS MODERADOS']),
    lista('orina_filamento', 'Filamento', ['NO SE OBSERVA', 'DE MUCINA'], 'DE MUCINA'), sug('orina_levaduras', 'Levaduras', CANTIDAD),
    sug('orina_otros', 'Otros', ['NO SE OBSERVA', 'SE OBSERVA', 'SE OBSERVA ACÚMULOS CELULARES', 'SE OBSERVA ACÚMULOS LEUCOCITARIOS', 'SE SOLICITA']), sug('orina_otros_cantidad', 'Cantidad (otros)', ['ABUNDANTE', 'ESCASO', 'MODERADO']),
  ]),
  seccion('Conclusión', [a('conclusion', 'Conclusión', 'EXÁMENES DE LABORATORIO DENTRO DE PARÁMETROS NORMALES'), a('observaciones', 'Observaciones')]),
];

const conRango = (clave, etiqueta, unidad, minimo, maximo) => ({ ...t(clave, etiqueta, '', 50), unidad, minimo, maximo, referencia: `${minimo} - ${maximo}` });
const HEMO = [
  seccion('Serie blanca y fórmula leucocitaria', [
    conRango('wbc', 'WBC', '10³/µL', 4, 10), conRango('neu_pct', 'Neu%', '%', 40, 70), conRango('lym_pct', 'Lym%', '%', 20, 40), conRango('mon_pct', 'Mon%', '%', 3, 12), conRango('eos_pct', 'Eos%', '%', 0.5, 5), conRango('bas_pct', 'Bas%', '%', 0, 1),
  ]),
  seccion('Serie roja', [conRango('rbc', 'RBC', '10⁶/µL', 3.5, 5.5), conRango('hgb', 'HGB', 'g/dL', 11, 18.5), conRango('hct', 'HCT', '%', 45, 57)]),
  seccion('Serie plaquetaria', [conRango('plt', 'PLT', '10³/µL', 150, 450)]),
];

const PROYECCION = [['PA', 'Posteroanterior (PA)'], ['LATERAL', 'Lateral'], ['PA_LATERAL', 'PA + Lateral']];
const RX = [
  seccion('Datos del estudio', [lista('proyeccion', 'Proyección', PROYECCION, 'PA'), t('residente', 'Elaborado por (residente)', '', 200)], { clave: 'estudio' }),
  seccion('Hallazgos', [
    a('tejidos_blandos', 'Tejidos blandos y pared torácica', 'SIN ALTERACIONES SIGNIFICATIVAS'),
    a('estructuras_oseas', 'Estructuras óseas', 'ESTRUCTURAS ÓSEAS ÍNTEGRAS, SIN LESIONES LÍTICAS NI BLÁSTICAS'),
    a('diafragma', 'Diafragma y senos', 'CÚPULAS DIAFRAGMÁTICAS DE MORFOLOGÍA NORMAL, SENOS COSTOFRÉNICOS Y CARDIOFRÉNICOS LIBRES'),
    a('mediastino', 'Mediastino', 'MEDIASTINO CENTRADO, SIN ENSANCHAMIENTO. TRÁQUEA EN LÍNEA MEDIA'),
    a('silueta_cardiaca', 'Silueta cardíaca', 'SILUETA CARDÍACA DE TAMAÑO Y MORFOLOGÍA NORMAL. ÍNDICE CARDIOTORÁCICO DENTRO DE PARÁMETROS NORMALES'),
    a('hilios_pulmonares', 'Hilios pulmonares', 'HILIOS PULMONARES DE TAMAÑO Y MORFOLOGÍA NORMAL'),
    a('campos_pulmonares', 'Campos pulmonares', 'CAMPOS PULMONARES CON ADECUADA TRANSPARENCIA, SIN IMÁGENES DE CONSOLIDACIÓN, INFILTRADOS NI MASAS'),
    a('espacios_pleurales', 'Espacios pleurales', 'ESPACIOS PLEURALES LIBRES BILATERALMENTE'),
  ], { clave: 'hallazgos' }),
  seccion('Conclusión', [a('conclusion', 'Conclusión / Impresión diagnóstica', 'TÓRAX RADIOLÓGICAMENTE NORMAL'), a('observaciones', 'Observaciones adicionales')], { clave: 'conclusion' }),
];

const FORMULARIOS = { PRE: certificado('PRE'), POST: certificado('POST'), CONTROL: certificado('CONTROL'), INCAP: REVISION_INCAP, LAB, HEMO, RX };

/** Las secciones de un formulario; los antecedentes ginecológicos solo aparecen en mujeres. */
const seccionesDe = (formulario, sexo) => FORMULARIOS[formulario].filter((s) => !s.soloMujer || sexo === 'F');

const iniciales = (secciones) => Object.fromEntries(secciones.flatMap((s) => s.campos).map((f) => [f.clave, f.inicial]));

/** Mayúsculas, conservando los saltos de línea. */
const parrafo = (valor, max) => String(valor ?? '').replace(/\r/g, '').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max).toLocaleUpperCase('es');

/** Revisa lo escrito contra la lista de campos; lo que no está en ella no se guarda. */
function leerCampos(secciones, cuerpo) {
  const datos = {};
  for (const f of secciones.flatMap((s) => s.campos)) {
    const valor = cuerpo?.[f.clave] ?? '';
    if (f.tipo === 'lista') {
      if (valor !== '' && !f.opciones.some(([codigo]) => codigo === valor)) throw c.invalido(`${f.etiqueta}: selecciona una opción de la lista.`);
      datos[f.clave] = valor;
    } else if (f.tipo === 'fecha') datos[f.clave] = valor ? c.leerFecha(valor, f.etiqueta) : '';
    else datos[f.clave] = f.tipo === 'area' ? parrafo(valor, f.max) : c.mayusculas(valor, f.max);
  }
  return datos;
}

// ── Tablas que se agregan al certificado ─────────────────────────

const RIESGOS = [['fisico', 'Físico'], ['quimico', 'Químico'], ['biologico', 'Biológico'], ['psicologico', 'Psicológico'], ['ergonomico', 'Ergonómico']];
const LABORAL = {
  certificado: [['anios', 'Años', 10], ['meses', 'Meses', 10], ['empresa', 'Empresa', 200], ['ocupacion', 'Ocupación', 200]],
  incapacidad: [['institucion', 'Institución', 200], ['ocupacion', 'Ocupación', 200], ['gestiones', 'Gestiones', 20], ['meses', 'Meses', 20], ['ente', 'Ente asegurador', 200]],
};
const laboralDe = (tipo) => (tipo === 'INCAP' ? { columnas: LABORAL.incapacidad, riesgos: [] } : { columnas: LABORAL.certificado, riesgos: RIESGOS });

function leerLaborales(tipo, filas) {
  const { columnas, riesgos } = laboralDe(tipo);
  if (!Array.isArray(filas)) return [];
  return filas.slice(0, 40).map((fila) => ({
    ...Object.fromEntries(columnas.map(([clave, , max]) => [clave, c.mayusculas(fila?.[clave], max)])),
    ...Object.fromEntries(riesgos.map(([clave]) => [clave, fila?.[clave] === true])),
  })).filter((fila) => columnas.some(([clave]) => fila[clave]));
}

module.exports = { ESTADO_CIVIL, GRUPO, CONCLUSION, CARGO, PROYECCION, seccionesDe, iniciales, leerCampos, laboralDe, leerLaborales };
