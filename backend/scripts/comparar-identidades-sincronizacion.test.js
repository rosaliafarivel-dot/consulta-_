const {protegerFilas}=require('./exportar-conciliacion-identidades');
const {compararIdentidades,sqlRevision}=require('./comparar-identidades-sincronizacion');
const clave=Buffer.alloc(32,1);
const datos=()=>({Persona:[{id:109,tipoDocumento:'CI',numeroDocumento:'A',nombres:'UNO',primerApellido:'PRUEBA',segundoApellido:null,fechaNacimiento:new Date('2000-01-01'),sexo:'M'}],
  PersonalEmpleado:[{id:10,ci:'EMP',codigo:'E',idOrigen:1}],
  ContratoPersonal:[{id:20,empleadoId:10,numero:'C',tipo:'LAB',fechaInicio:new Date('2026-01-01')}]});
test('asocia empleados con IDs distintos y normaliza la referencia del contrato',()=>{
  const a=datos(),b=datos();b.PersonalEmpleado[0].id=600;b.ContratoPersonal[0].empleadoId=600;
  const p=compararIdentidades(protegerFilas(a,clave,'principal'),protegerFilas(b,clave,'hospital'));
  expect(p.modelos.PersonalEmpleado.correspondencias[0]).toMatchObject({idPrincipal:10,idHospital:600,autorizaFusion:false});
  expect(p.modelos.ContratoPersonal.correspondencias[0].camposDeNegocioDiferentes).toEqual([]);
});
test('bloquea el mismo ID con documento y nombres diferentes; SQL sólo lectura',()=>{
  const a=datos(),b=datos();b.Persona[0].numeroDocumento='B';b.Persona[0].nombres='OTRO';
  const p=compararIdentidades(protegerFilas(a,clave,'principal'),protegerFilas(b,clave,'hospital'));
  expect(p.modelos.Persona.colisionesDeId[0]).toMatchObject({idLocal:109,anclaCoincide:false,estado:'bloqueado_para_escritura_por_id'});
  expect(p.modelos.Persona.correspondencias).toHaveLength(0);expect(p.modelos.Persona.candidatos).toHaveLength(0);
  expect(sqlRevision(p)).toContain('BEGIN TRANSACTION READ ONLY');expect(sqlRevision(p)).toContain('IN (109)');expect(p.autorizaAplicacion).toBe(false);
});
test('no fusiona candidatos de nombres iguales ni identidades duplicadas',()=>{
  const a=datos(),b=datos();b.Persona[0].tipoDocumento='CN';
  const p=compararIdentidades(protegerFilas(a,clave,'principal'),protegerFilas(b,clave,'hospital'));
  expect(p.modelos.Persona.correspondencias).toHaveLength(0);expect(p.modelos.Persona.candidatos[0].autorizaFusion).toBe(false);
  a.PersonalEmpleado.push({...a.PersonalEmpleado[0],id:11});
  const ambiguo=compararIdentidades(protegerFilas(a,clave,'principal'),protegerFilas(b,clave,'hospital'));
  expect(ambiguo.modelos.PersonalEmpleado.correspondencias).toHaveLength(0);expect(ambiguo.modelos.PersonalEmpleado.ambiguos).toHaveLength(1);
});
test('claves diferentes no se comparan',()=>{
  expect(()=>compararIdentidades(protegerFilas(datos(),clave,'principal'),protegerFilas(datos(),Buffer.alloc(32,2),'hospital'))).toThrow(/diferentes/);
});

test('distingue contratos del mismo empleado y fecha por número aunque cambien los tipos',()=>{
 const a=datos(),b=datos();
 a.ContratoPersonal=[{...a.ContratoPersonal[0],id:148,numero:'LAB-0053'}, {...a.ContratoPersonal[0],id:149,numero:'CON-0069'}];
 b.ContratoPersonal=[{...b.ContratoPersonal[0],id:213,numero:'CON-0069',tipo:'CONSULTOR'}, {...b.ContratoPersonal[0],id:313,numero:'LAB-0053',tipo:'EVENTUAL'}];
 const r=compararIdentidades(protegerFilas(a,clave,'principal'),protegerFilas(b,clave,'hospital')).modelos.ContratoPersonal;
 expect(r.ambiguos).toHaveLength(0);
 expect(r.candidatos.map(c=>[c.idPrincipal,c.idHospital])).toEqual([[148,313],[149,213]]);
 expect(r.candidatos.every(c=>c.autorizaFusion===false&&c.camposDeNegocioDiferentes.includes('tipo'))).toBe(true);
});

test('no usa un número ausente para resolver contratos del mismo empleado y fecha',()=>{
 const a=datos(),b=datos();
 a.ContratoPersonal=[{...a.ContratoPersonal[0],id:148,numero:null},{...a.ContratoPersonal[0],id:149,numero:null}];
 b.ContratoPersonal=[{...b.ContratoPersonal[0],id:213,numero:null},{...b.ContratoPersonal[0],id:313,numero:null}];
 const r=compararIdentidades(protegerFilas(a,clave,'principal'),protegerFilas(b,clave,'hospital')).modelos.ContratoPersonal;
 expect(r.candidatos).toHaveLength(0);expect(r.ambiguos).toHaveLength(1);
});
