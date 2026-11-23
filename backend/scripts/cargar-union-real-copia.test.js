const {construirPlan,validarBase,prismaData}=require('./cargar-union-real-copia');
const f=(name,type='Int',extra={})=>({name,type,kind:'scalar',isRequired:true,...extra});
const model=(name,fields)=>({name,fields,uniqueFields:[]});
const rel=(name,type,from)=>({name,type,kind:'object',relationFromFields:[from],relationToFields:['id']});
const cliente=model('Cliente',[f('id','Int',{isId:true}),f('documento','String',{isUnique:true}),f('nombre','String')]);
const factura=model('Factura',[f('id','Int',{isId:true}),f('numero','String',{isUnique:true}),f('clienteId'),rel('cliente','Cliente','clienteId')]);
test('reasigna PK y FK y ordena padres antes de hijos al unir filas nuevas',()=>{
 const a={Cliente:[{id:1,documento:'P',nombre:'principal'}],Factura:[]};
 const b={Cliente:[{id:1,documento:'H',nombre:'hospital'}],Factura:[{id:1,numero:'F-H',clienteId:1}]};
 const r=construirPlan([cliente,factura],a,b,{mapas:{}});
 expect(r.orden.map(r=>r.modelo)).toEqual(['Cliente','Factura']);
 expect(r.orden[0].data.id).not.toBe(1);expect(r.orden[1].data.clienteId).toBe(r.orden[0].data.id);
 expect(a.Cliente[0].nombre).toBe('principal');
});
test('un documento único empareja la entidad, preserva ambas versiones y sus referencias',()=>{
 const a={Cliente:[{id:10,documento:'A',nombre:'principal'}],Factura:[]};
 const b={Cliente:[{id:1,documento:'A',nombre:'hospital'}],Factura:[{id:1,numero:'F',clienteId:1}]};
 const r=construirPlan([cliente,factura],a,b,{mapas:{}});
 expect(r.orden).toHaveLength(1);expect(r.orden[0].data.clienteId).toBe(10);
 expect(r.conflictos[0]).toMatchObject({principal:{nombre:'principal'},hospitalOriginal:{nombre:'hospital'}});
});
test('el mapa explícito de personas impide volver a unir los registros separados',()=>{
 const m={...cliente,name:'Persona'};
 const a={Persona:[{id:109,documento:'A',nombre:'principal'}]},b={Persona:[{id:109,documento:'A',nombre:'hospital'}]};
 const r=construirPlan([m],a,b,{mapas:{Persona:[{idHospital:109,idPrincipal:null,idPropuesto:173}]}});
 expect(r.orden[0].data.id).toBe(173);expect(r.conflictos).toHaveLength(0);
});
test('rechaza claves de negocio contradictorias y referencias sin mapa',()=>{
 const m=model('Entidad',[f('id','Int',{isId:true}),f('codigo','String',{isUnique:true}),f('documento','String',{isUnique:true})]);
 expect(()=>construirPlan([m],{Entidad:[{id:1,codigo:'A',documento:'X'},{id:2,codigo:'B',documento:'Y'}]},{Entidad:[{id:3,codigo:'A',documento:'Y'}]},{mapas:{}})).toThrow(/distintos/);
 expect(()=>construirPlan([cliente,factura],{Cliente:[],Factura:[]},{Cliente:[],Factura:[{id:1,numero:'F',clienteId:99}]},{mapas:{}})).toThrow(/sin mapa/);
});
test('resuelve ciclos opcionales sin desactivar controles y bloquea ciclos obligatorios',()=>{
 const m=model('Nodo',[f('id','Int',{isId:true}),f('padreId','Int',{isRequired:false}),rel('padre','Nodo','padreId')]);
 const b={Nodo:[{id:1,padreId:2},{id:2,padreId:1}]};
 const r=construirPlan([m],{Nodo:[]},b,{mapas:{}});expect(r.orden).toHaveLength(2);expect(r.diferidas).toHaveLength(1);
 m.fields[1].isRequired=true;expect(()=>construirPlan([m],{Nodo:[]},b,{mapas:{}})).toThrow(/Ciclo/);
});
test('admite diferencias en claves compuestas y conserva tipos JSON NULL y binarios',()=>{
 const m=model('Valor',[f('id','Int',{isId:true}),f('json','Json',{isRequired:false}),f('bytes','Bytes')]);
 const P={DbNull:'DB_NULL',JsonNull:'JSON_NULL'};
 expect(prismaData(m,{json:null,bytes:{type:'Buffer',data:[0,1]}},P,{json:false})).toEqual({json:'JSON_NULL',bytes:Buffer.from([0,1])});
 expect(prismaData(m,{json:null},P,{json:true})).toEqual({json:'DB_NULL'});
 expect(()=>prismaData(m,{json:null},P)).toThrow(/NULL/);
 expect(()=>validarBase('integra')).toThrow();
});

test('mantiene los IDs institucionales aun cuando los estados activos son locales',()=>{
 const m=model('Establecimiento',[f('id','Int',{isId:true}),f('nombre','String'),f('departamento','String'),f('estado','String')]);
 const a={Establecimiento:[{id:18,nombre:'Hospital',departamento:'LP',estado:'activo'}]},b={Establecimiento:[{id:18,nombre:'Hospital',departamento:'LP',estado:'inactivo'}]};
 const r=construirPlan([m],a,b,{mapas:{}});expect(r.orden).toHaveLength(0);expect(r.identidades[0].destino).toEqual([18]);expect(r.conflictos).toHaveLength(1);
});

test('una matrícula única y los datos de identidad completos evitan duplicar personas sin documento',()=>{
 const m=model('Persona',[f('id','Int',{isId:true}),f('matricula','String',{isUnique:true})]);
 const p={id:1,matricula:'M1',nombres:'PRUEBA',primerApellido:'PRUEBA',segundoApellido:null,fechaNacimiento:'2000-01-01',sexo:'F'};
 const r=construirPlan([m],{Persona:[p]},{Persona:[{...p,id:5}]},{mapas:{Persona:[{idHospital:5,idPrincipal:null,idPropuesto:6,estado:'sin_identidad_documental'}]}});
 expect(r.orden).toHaveLength(0);expect(r.identidades[0].destino).toEqual([1]);
});

test('remapea las claves compuestas de tablas de relación sin duplicar el vínculo',()=>{
 const vinculo={...model('Vinculo',[f('clienteId'),f('codigo','String'),rel('cliente','Cliente','clienteId')]),primaryKey:{fields:['clienteId','codigo']}};
 const a={Cliente:[{id:10,documento:'A',nombre:'igual'}],Vinculo:[{clienteId:10,codigo:'ROL'}]};
 const b={Cliente:[{id:1,documento:'A',nombre:'igual'}],Vinculo:[{clienteId:1,codigo:'ROL'}]};
 const r=construirPlan([cliente,vinculo],a,b,{mapas:{}});expect(r.orden).toHaveLength(0);expect(r.identidades.find(r=>r.modelo==='Vinculo').destino).toEqual([10,'ROL']);
});
