const { validar, cte, sumar, presentarDetalle, consultar, referencia } = require('./matriz-general');
const empresa = () => ({ id: 1, razonSocial: 'Empresa de prueba', nit: 'QA-1', direccion: 'La Paz', telefono: '000', sector: 'SALUD', tipoEmpleador: 'PRIVADO', estado: 'activo', accesoPortal: { numeroPatronal: '730-01-0046' }, matrizAportes: [], planillasSalarios: [], notasAviso: [], notasCargo: [], declaracionesGestion: [] });
const periodo = (extra = {}) => ({ mes: 9, estado: 'POR_PAGAR', cobrado: '100.01', liquidado: '330.03', saldo: '230.02', deudaMatriz: null, saldoRecibos: '230.02', estadoOficial: null, ...extra });
const declaracion = () => ({ id: 'd1', periodo: '2026-09', estado: 'APROBADA', total: '330.03', codigo: 'CUT-1', datos: {}, decision: { tipo: 'APROBADA', recibo: { id: 'r1', numero: 'REC-1', fecha: new Date('2026-11-20T13:00:00Z'), total: '330.03', datos: { af06: { salario: '3300.30', trabajadores: 2, aporte: '330.03', actualizacion: '0.00' } } } } });
test('valida gestión, mes, estados y paginación; rechaza coerciones y filtros desconocidos', () => {
  for (const q of [{}, { gestion: 2300 }, { gestion: 2026, mes: 0 }, { gestion: 2026, tamano: 200 }, { gestion: 2026, estado: 'pagada' }, { gestion: 2026, sql: 'x' }, { gestion: 2026, q: ['x'] }]) expect(() => validar(q)).toThrow();
  expect(validar({ gestion: '2026', tamano: '30' })).toMatchObject({ gestion: 2026, pagina: 1, tamano: 30 });
});
test('búsqueda literal parametrizada, período y empresa restringidos en SQL', () => {
  const sql = cte(validar({ gestion: 2026, q: "Árbol%_'", mes: 9, sector: 'SALUD' }), 12);
  expect(sql.text).not.toContain("Árbol%_'"); expect(sql.values).toContain("%Arbol\\%\\_'%"); expect(sql.values).toContain(12);
  expect(sql.text).toContain("d.estado = 'APROBADA'"); expect(sql.text).toContain('coalesce(m.mca_monto_adeudado, c.liquidado - c.cobrado)');
});
test('mantiene centavos y no transforma campos incompletos en total cero', () => {
  expect(sumar([{ n: '0.10' }, { n: '0.20' }], 'n')).toBe('0.30');
  expect(sumar([{ n: '0.00' }, { n: null }], 'n')).toBeNull(); expect(sumar([], 'n')).toBeNull();
});
test('conserva los 179 encabezados, solo pagos completos y cero confirmado; no inventa deducciones', () => {
  const e = empresa(), incompleta = declaracion(); incompleta.decision.recibo.total = '100.01'; e.declaracionesGestion = [declaracion(), incompleta];
  const d = presentarDetalle(e, [periodo()], { gestion: 2026 });
  expect(d.camposReferencia).toHaveLength(179);
  expect(d.meses[0].campos).toMatchObject({ salario: '3300.30', trabajadores: 2, actualizacion: '0.00', bajasMedicas: null, minSalud: null });
  expect(d.meses[0].recibos).toHaveLength(1); expect(d.meses[0].recibos[0]).toMatchObject({ cobrado: '330.03', saldo: '0.00' });
  expect(d.devengados.aporte).toBeNull(); expect(d.retroactivo.aporte).toBeNull(); expect(d.ficha.patronal).toBe('730-01-0046');
  expect(d.camposReferencia.find(c => c.letra === 'FT').valor).toBe('230.02');
  expect(referencia.hojas).toHaveLength(13);
  expect(d.hojasAuxiliares.find(h => h.nombre === 'Hoja2').campos.find(c => c.etiqueta === 'TELEFONO').valor).toBeNull();
  expect(d.camposReferencia.find(c => c.letra === 'DR').tipo).toBe('dinero');
});
test('los meses excluidos del filtro se distinguen de un campo sin fuente', () => {
  const d = presentarDetalle(empresa(), [periodo()], { gestion: 2026, mes: 9 });
  expect(d.camposReferencia.find(c => c.letra === 'T').valor).toBe('Fuera del filtro');
  expect(d.camposReferencia.find(c => c.letra === 'FK').valor).toBe('Fuera del filtro');
  expect(d.camposReferencia.find(c => c.letra === 'DP').valor).toBeNull();
});
test('varios recibos no duplican trabajadores y salario; ausencia de datos mantiene nulos', () => {
  const e = empresa(), uno = declaracion(), dos = declaracion(); dos.id = 'd2'; dos.decision.recibo.id = 'r2';
  e.declaracionesGestion = [uno, dos];
  const d = presentarDetalle(e, [periodo(), periodo({ mes: 10, cobrado: null, liquidado: null, saldo: null })], { gestion: 2026 });
  expect(d.meses[0].campos.trabajadores).toBeNull(); expect(d.meses[0].campos.salario).toBeNull();
  expect(d.meses[0].campos.aporte).toBe('660.06'); expect(d.meses[1].campos.aporte).toBeNull(); expect(d.totalGeneral).toBeNull();
});
test('la impresión acota empresas antes de cargar detalles y nunca trunca silenciosamente', async () => {
  const tx = { $queryRaw: jest.fn().mockResolvedValue([{ total: 201 }]) };
  await expect(consultar(tx, validar({ gestion: 2026 }), true)).rejects.toMatchObject({ status: 422 });
  expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
});
test('PDF conserva los grupos completos y pagina observaciones largas', async () => {
  const e = empresa(); e.razonSocial = 'Empresa con nombre extenso '.repeat(9); e.declaracionesGestion = [declaracion()];
  e.notasAviso = [{ id: 1, numeroNota: 'AV-QA', fechaEmision: new Date('2026-11-20'), fechaVencimiento: new Date('2026-11-30'), montoNotificado: '230.02', estado: 'EMITIDA', observaciones: 'Observación extensa '.repeat(1000) }];
  const d = presentarDetalle(e, Array.from({ length: 12 }, (_, i) => periodo({ mes: i + 1 })), { gestion: 2026 });
  const bytes = await require('./matriz-general-pdf').generar({ filtros: validar({ gestion: 2026 }), consultadoEn: '2026-11-20T12:00:00Z', total: 1, resumen: { cobrado: '100.01', liquidado: '330.03', saldo: '230.02', mesesSinImporte: 11, diferencias: 0 }, detalles: [d] });
  const pdf = await require('pdf-lib').PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBeGreaterThan(4); expect(pdf.getPage(0).getSize().width).toBe(1190.55);
});
