const {verificar}=require('./verificar-union-real');
const modelos=[{name:'Persona',fields:[{name:'id',isId:true}]}];
test('comprueba conservación de filas y destinos hospitalarios con claves reordenadas',()=>{
 const r=verificar(modelos,{Persona:[{id:1,nombre:'A'}]},{Persona:[{id:9,nombre:'H'}]},{Persona:[{nombre:'A',id:1},{id:2,nombre:'H'}]},[{modelo:'Persona',original:[9],destino:[2]}],{aplicado:true,nuevasPorModelo:{Persona:1},totalFilasNuevas:1,conflictosConAmbasVersiones:0});
 expect(r.integridadDeLaUnion).toBe(true);expect(r.filasHospitalConDestino).toBe(1);expect(r.sincronizacionRealActiva).toBe(false);
});
test('rechaza filas originales alteradas y mapas sin destino',()=>{
 const r=verificar(modelos,{Persona:[{id:1,nombre:'A'}]},{Persona:[{id:9}]},{Persona:[{id:1,nombre:'CAMBIO'}]},[{modelo:'Persona',original:[9],destino:[2]}],{aplicado:true,nuevasPorModelo:{},totalFilasNuevas:0});
 expect(r.integridadDeLaUnion).toBe(false);expect(r.problemas.map(x=>x.tipo)).toEqual(['fila_principal_alterada_o_ausente','fila_hospital_sin_destino']);
});
