const{sello}=require('./exportar-conciliacion-identidades');
const{IDENTIDAD,validarPlan,validarFila,validarDestino}=require('./corregir-tipos-documento-conciliacion');
const crypto=require('crypto'),clave=Buffer.alloc(32,7);
const fila={id:66,tipoDocumento:'CIE',numeroDocumento:'PRUEBA',complemento:null,nombres:'PRUEBA',primerApellido:'UNO',segundoApellido:null,fechaNacimiento:new Date('1990-01-01'),sexo:'M',lugarExpedicion:'LP'};
const correccion={idHospital:66,valor:'CI',origenElegido:'principal',tipoDocumentoPrincipal:sello(clave,'Persona:tipoDocumento','CI'),tipoDocumentoHospital:sello(clave,'Persona:tipoDocumento','CIE'),identidadEsperada:Object.fromEntries(IDENTIDAD.map(c=>[c,sello(clave,'Persona:'+c,fila[c])]))};
const plan={formato:1,tipo:'decisiones_identidades',keyId:crypto.createHash('sha256').update(clave).digest('hex'),correcciones:[correccion],mantenerDistintos:[{idPrincipal:109,idHospital:109}]};
test('permite exclusivamente CI confirmado con identidad sin cambios y es repetible',()=>{
  expect(()=>validarPlan(plan,clave)).not.toThrow();expect(()=>validarFila(fila,correccion,clave)).not.toThrow();
  expect(()=>validarFila({...fila,tipoDocumento:'CI'},correccion,clave)).not.toThrow();
});
test('cambio de persona, documento o tipo concurrente detiene la operación',()=>{
  for(const cambio of [{nombres:'OTRA'},{numeroDocumento:'OTRO'},{tipoDocumento:'PAS'}])expect(()=>validarFila({...fila,...cambio},correccion,clave)).toThrow();
  expect(()=>validarPlan({...plan,mantenerDistintos:[{idPrincipal:66,idHospital:66}]},clave)).toThrow();
  expect(()=>validarPlan(plan,Buffer.alloc(32,1))).toThrow();
});
test('rechaza actuar en el original incluso si se presenta como copia',()=>{
  expect(()=>validarDestino('integra',new URL('postgresql://u:p@localhost/integra'))).toThrow();
  expect(()=>validarDestino('integra_revision_sedes_prueba',new URL('postgresql://u:p@localhost/integra_revision_sedes_prueba'))).toThrow();
  expect(()=>validarDestino('integra_revision_sedes_prueba',new URL('postgresql://u:p@localhost/integra'))).not.toThrow();
});
