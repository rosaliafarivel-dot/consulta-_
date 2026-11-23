const {generarMapa,destinos}=require('./preparar-union-real-local');
const datos=()=>({Persona:[{id:1,tipoDocumento:'CI',numeroDocumento:'123',nombres:'PRUEBA',fechaNacimiento:'2000-01-01',sexo:'F'}],PersonalEmpleado:[{id:1,ci:'456',codigo:'P1'}],ContratoPersonal:[{id:1,empleadoId:1,numero:'LAB1',fechaInicio:'2026-01-01',tipo:'EVENTUAL'}]});
test('normaliza referencias del empleado y conserva versiones en conflicto sin cambiarlas',()=>{
 const a=datos(),b=datos();b.PersonalEmpleado[0].id=80;b.PersonalEmpleado[0].codigo='H80';b.ContratoPersonal[0].empleadoId=80;b.ContratoPersonal[0].id=91;b.ContratoPersonal[0].tipo='PLAZO FIJO';
 const r=generarMapa(a,b);expect(r.mapas.PersonalEmpleado[0].idPrincipal).toBe(1);expect(r.mapas.ContratoPersonal[0].idPrincipal).toBe(1);
 expect(r.conflictos.find(c=>c.modelo==='ContratoPersonal')).toMatchObject({principal:{tipo:'EVENTUAL'},hospital:{tipo:'PLAZO FIJO'}});expect(r.autorizaCarga).toBe(false);expect(a.ContratoPersonal[0].tipo).toBe('EVENTUAL');
});
test('separa 109 y 111 y no utiliza un ID igual para unir documentos distintos',()=>{
 const a=datos(),b=datos();a.Persona[0].id=109;b.Persona[0].id=109;
 expect(generarMapa(a,b).mapas.Persona[0]).toMatchObject({idPrincipal:null,estado:'independiente_por_decision'});
 a.Persona[0].id=1;b.Persona[0].id=1;b.Persona[0].numeroDocumento='OTRO';expect(generarMapa(a,b).mapas.Persona[0].idPrincipal).toBeNull();
});
test('bloquea identidades duplicadas y documentos con nombres distintos',()=>{
 const a=datos(),b=datos();b.Persona[0].nombres='OTRA';expect(generarMapa(a,b).mapas.Persona[0].estado).toBe('documento_con_identidad_discrepante');
 b.Persona.push({...b.Persona[0],id:2});expect(generarMapa(a,b).mapas.Persona.every(r=>r.estado==='clave_no_univoca')).toBe(true);
});
test('exige copias de las fases correctas y no admite la base original',()=>{
 const p='integra_revision_sedes_real_p_20261120201232_c58f4a',h='integra_revision_sedes_import_h_20261120203331_6766c2',u=new URL('postgresql://u:p@localhost/integra');
 expect(()=>destinos(p,h,u)).not.toThrow();expect(()=>destinos('integra',h,u)).toThrow();expect(()=>destinos(p,h,new URL('postgresql://u:p@remoto/integra'))).toThrow();
});
