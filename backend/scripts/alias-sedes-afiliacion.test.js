const { equivalencias, normalizar } = require('./generar-sql-afiliados-sede');

test('normaliza tildes y separadores sin usar coincidencias parciales entre sedes distintas', () => {
  const filas = equivalencias();
  const buscar = texto => filas.filter(f => f.claves.includes(normalizar(texto))).map(f => f.codigo);
  expect(buscar('BÉNI / Riberalta')).toEqual(['BN-REGIONAL-RIBERALTA']);
  expect(buscar('Beni')).toEqual(['BN-REGIONAL']);
  expect(buscar('Hospital - Obrajes')).toEqual(['LP-HOSP-OBRAJES']);
  expect(buscar('La Paz')).toEqual(['LP-REGIONAL-SOPOCACHI']);
  expect(buscar('Regional Tarija')).toEqual(['TJ-REGIONAL']);
  expect(buscar('Tarija Yacuiba')).toEqual(['TJ-OFICINA-YACUIBA']);
  expect(buscar('Oficina imaginaria')).toEqual([]);
});
