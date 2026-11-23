const { protegerFilas,documento } = require('./exportar-conciliacion-identidades');
const clave = Buffer.alloc(32,9);
const datos = { Persona:[{id:1,tipoDocumento:'CE',numeroDocumento:'DOC_PRUEBA',nombres:'NOMBRE_PRIVADO'}],
  PersonalEmpleado:[{id:100,ci:'CI_PRIVADO',codigo:'COD_PRIVADO',idOrigen:0}],
  ContratoPersonal:[{id:20,empleadoId:100,numero:'CON_PRIVADO',tipo:'LABORAL',fechaInicio:new Date('2026-01-01')}] };

test('no exporta valores privados, sólo referencias locales y huellas con clave', () => {
  const r = protegerFilas(datos,clave,'hospital');
  for (const valor of ['DOC_PRUEBA','NOMBRE_PRIVADO','CI_PRIVADO','COD_PRIVADO','CON_PRIVADO']) expect(JSON.stringify(r)).not.toContain(valor);
  expect(r.modelos.ContratoPersonal[0].referencias.empleadoPorCi).toBe(r.modelos.PersonalEmpleado[0].identidades.ciEmpleado);
  expect(r.soloLectura).toBe(true); expect(r.autorizaFusion).toBe(false);
});
test('identifica empleados con IDs distintos sin confundir los tipos de documento', () => {
  const a = protegerFilas(datos,clave,'principal');
  const b = protegerFilas({...datos,PersonalEmpleado:[{...datos.PersonalEmpleado[0],id:800}]},clave,'hospital');
  expect(a.modelos.PersonalEmpleado[0].identidades.ciEmpleado).toBe(b.modelos.PersonalEmpleado[0].identidades.ciEmpleado);
  expect(documento({tipoDocumento:'CN',numeroDocumento:'123'})).toEqual(['CERT_NAC','123','']);
  expect(documento({tipoDocumento:'CI',numeroDocumento:'123'})).not.toEqual(documento({tipoDocumento:'CN',numeroDocumento:'123'}));
});
test('otra clave cambia las huellas y una clave inválida se rechaza', () => {
  expect(protegerFilas(datos,clave,'hospital').keyId).not.toBe(protegerFilas(datos,Buffer.alloc(32,8),'hospital').keyId);
  expect(() => protegerFilas(datos,Buffer.alloc(16),'hospital')).toThrow();
});
