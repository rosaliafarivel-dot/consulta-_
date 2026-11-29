const { normalizar, proponerCoincidencias, celdaCsv, leerCsvAsignaciones } = require('./fotos-activos');

describe('fotos de activos: apoyo de importación', () => {
  test('normaliza tildes, signos, extensión y los #U00xx de PHP', () => {
    expect(normalizar('Bano-maria-5-100#U00b0C-tienda.jpg')).toBe('bano maria 5 100 c tienda');
    expect(normalizar('  Báscula  SECA (01).PNG ')).toBe('bascula seca 01');
  });

  const activos = [
    { codigo: '11-1', nombre: 'COAGULOMETRO' },
    { codigo: '11-2', nombre: 'COAGULOMETRO SEMIAUTOMATICO' },
    { codigo: '11-3', nombre: 'DESFIBRILADOR' },
    { codigo: '11-4', nombre: 'MONITOR LED' },
  ];

  test('coincidencia exacta tiene prioridad sobre las parciales', () => {
    const [r] = proponerCoincidencias(['Coagulometro.jpg'], activos);
    expect(r.tipo).toBe('exacta');
    expect(r.activos.map((a) => a.codigo)).toEqual(['11-1']);
  });

  test('parcial: el activo contiene todas las palabras del archivo', () => {
    const [r] = proponerCoincidencias(['DESFIBRILADOR_D-100.jpg'], activos);
    // «d» y «100» no son palabras significativas; queda «desfibrilador»
    expect(r.tipo).toBe('parcial');
    expect(r.activos.map((a) => a.codigo)).toEqual(['11-3']);
  });

  test('sin parecido no propone nada y respeta el máximo por foto', () => {
    const [sin] = proponerCoincidencias(['Cama-manual.jpg'], activos);
    expect(sin).toMatchObject({ tipo: null, total: 0, activos: [] });
    const muchos = Array.from({ length: 5 }, (_, i) => ({ codigo: `X-${i}`, nombre: 'SILLA GIRATORIA' }));
    const [r] = proponerCoincidencias(['silla.jpg'], muchos, { maxPorFoto: 2 });
    expect(r.total).toBe(5);
    expect(r.activos).toHaveLength(2);
  });

  test('CSV: escribe y lee comillas, comas y cabecera', () => {
    expect(celdaCsv('a "b", c')).toBe('"a ""b"", c"');
    const csv = 'archivo,codigo\n"Coagulometro.jpg",11-1\r\n\nDVD.jpg, 11-9 \n"a ""x"", b.jpg","11-7"\nsolo-archivo.jpg,\n';
    expect(leerCsvAsignaciones(csv)).toEqual([
      { archivo: 'Coagulometro.jpg', codigo: '11-1' },
      { archivo: 'DVD.jpg', codigo: '11-9' },
      { archivo: 'a "x", b.jpg', codigo: '11-7' },
    ]);
  });
});
