'use strict';
const V=require('./valores'),S=require('./semillas'),R=require('./referencias');
const {Prisma}=require('@prisma/client'),globales=require('../../config/catalogos-globales-sede.json').modelos;
const metas=V.especificaciones(Prisma,globales),key=Buffer.alloc(32,1);
test.each(['principal','hospital'])('genera WorkingDirectory sin comillas para %s',nodo=>{
  const backend='/home/kdu/Una carpeta/INTEGRA/backend';
  const usuario=jest.spyOn(require('node:os'),'userInfo').mockReturnValue({username:'kdu'});
  try {
    const unidades=require('./instalador').unidades({nodo,backend,directorio:'/home/kdu/integra-sync-integrado'},'/home/kdu/release');
    const servicio=Object.entries(unidades).find(([nombre])=>nombre.endsWith('.service'))[1];
    expect(servicio).toContain('\nWorkingDirectory='+backend+'\n');
    expect(servicio).toContain('ReadWritePaths="/home/kdu/integra-sync-integrado" "');
  } finally {
    usuario.mockRestore();
  }
});
test.each([[],[1],[2,17]].map(ids=>[ids]))('listas numéricas %j generan la misma firma en snapshot y PostgreSQL',ids=>{
  const m={modelo:'Fixture',claves:[],tecnicos:[],relaciones:[],campos:[{campo:'ids',columna:'ids',tipo:'Int',lista:true,requerido:true}]};
  const fila={ids:{json:JSON.stringify(ids),sqlNull:false}};
  expect(()=>V.validarFila(fila,m)).not.toThrow();
  expect(S.guarda(m,{ids},key,true)).toBe(S.guarda(m,fila,key));
  expect(V.iguales(fila.ids,fila.ids,m.campos[0])).toBe(true);
});
test('conserva el orden y distingue listas numéricas diferentes',()=>{
  const f={tipo:'Int',lista:true};
  expect(V.iguales(V.celda([1,2]),V.celda([2,1]),f)).toBe(false);
  expect(()=>V.validarFila({ids:V.celda(['1'])},{campos:[{columna:'ids',tipo:'Int',lista:true}]})).toThrow('ENTERO_DE_LISTA_INVALIDO');
});
test('el esquema reconoce Int[] sin cambiar huellas de captura instaladas',()=>{
  expect(metas.get('AmbulanciaProgramacion').campos.find(f=>f.campo==='personalIds').lista).toBe(true);
  const originales=require('./captura-anterior').metadatos(Prisma.dmmf.datamodel.models,globales);
  for(const m of originales)expect(metas.get(m.modelo).huella).toBe(m.huella);
});
test('personalIds traduce cada ID al personal de ambulancias del destino',async()=>{
  const m=metas.get('AmbulanciaProgramacion'),col=m.campos.find(f=>f.campo==='personalIds').columna;
  const fila=Object.fromEntries(m.campos.map(f=>[f.columna,V.celda(null)]));fila[col]=V.celda([7,9]);
  const c={metas,reglas:R.reglas(metas)},dm=metas.get('PersonalAmbulancia');
  const destinos=[];await R.traducirExtras(c,m,fila,async(modelo,pk)=>{destinos.push(modelo.modelo);const v=JSON.parse(pk)[dm.claves[0]];return JSON.stringify({[dm.claves[0]]:v+100});});
  expect(destinos).toEqual(['PersonalAmbulancia','PersonalAmbulancia']);expect(JSON.parse(fila[col].json)).toEqual([107,109]);
});
test('la recuperación intenta arrancar el temporizador aunque falle un paso SQL',async()=>{
  const acciones=[];const errores=await require('./instalador').recuperar([
    ['deshabilitar_configuracion',async()=>{throw Object.assign(Error(),{codigo:'SIN_PERMISO'});}],
    ['recuperar_servicio',async()=>acciones.push('servicio')],['recuperar_timer',async()=>acciones.push('timer')]
  ]);
  expect(acciones).toEqual(['servicio','timer']);expect(errores).toEqual([expect.objectContaining({paso:'deshabilitar_configuracion',codigo:'SIN_PERMISO'})]);
});
test('las horas de PostgreSQL equivalen a las fechas base de Prisma',()=>{
  const campo={campo:'horaEntrada',columna:'hora',tipo:'DateTime',requerido:false};
  expect(V.fechaCanon('08:30:00')).toBe('1970-01-01T08:30:00.000Z');
  expect(V.iguales(V.celda('08:30:00'),V.celda('1970-01-01T08:30:00.000Z'),campo)).toBe(true);
  const m={modelo:'AsistenciaPersonal',claves:[],tecnicos:[],relaciones:[],campos:[campo]};
  expect(S.guarda(m,{hora:V.celda('08:30:00')},key)).toBe(S.guarda(m,{horaEntrada:'1970-01-01T08:30:00.000Z'},key,true));
  expect(()=>V.fechaCanon('no-es-fecha')).toThrow('FECHA_INVALIDA');
});
test('una unidad ausente e inactiva no se intenta detener',()=>{
  const {detenerUnidad}=require('./instalador'),llamadas=[];
  detenerUnidad('integra-sync-intercambio.service',(_,args)=>{llamadas.push(args);return 'LoadState=not-found\nActiveState=inactive\nMainPID=0\n';});
  expect(llamadas).toHaveLength(1);expect(llamadas[0]).toContain('show');
});
test('una unidad activa se detiene y un error real de stop no se oculta',()=>{
  const {detenerUnidad}=require('./instalador'),acciones=[];
  expect(()=>detenerUnidad('integra-sync-intercambio.timer',(_,args)=>{
    acciones.push(args[2]);if(args.includes('show'))return 'LoadState=loaded\nActiveState=active\nMainPID=0\n';
    throw Object.assign(Error(),{salida:5,codigo:'COMANDO_NO_COMPLETADO'});
  })).toThrow();expect(acciones).toEqual(['show','stop','show']);
});
test('show permite unidad ausente sólo si informa explícitamente que está inactiva',()=>{
  const {detenerUnidad}=require('./instalador');
  expect(()=>detenerUnidad('integra-sync-intercambio.service',()=>{throw Object.assign(Error(),{salida:1,salidaEstandar:'LoadState=not-found\nActiveState=inactive\nMainPID=0\n'});})).not.toThrow();
  expect(()=>detenerUnidad('integra-sync-intercambio.service',()=>{throw Object.assign(Error(),{salida:1,salidaEstandar:''});})).toThrow();
});
