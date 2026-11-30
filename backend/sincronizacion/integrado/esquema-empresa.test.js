'use strict';
const E=require('./esquema-empresa'),V=require('./valores');
const viejo=E.firmar({modelo:'Empresa',tabla:'empresas',claves:['mpr_id'],columnaSede:null,global:true,relaciones:[],campos:[
  {campo:'id',columna:'mpr_id',tipo:'Int',requerido:true},{campo:'numeroPatronal',columna:'mpr_numero_patronal',tipo:'String',requerido:false}]});
test('sólo admite las cuatro ampliaciones de texto opcional confirmadas',()=>{
  const actual=E.objetivo(viejo);expect(E.compatible(actual,viejo)).toBe(true);expect(E.versiones(actual).size).toBe(32);
  expect(E.compatible(actual,{...viejo,tabla:'otra'})).toBe(false);
  expect(E.compatible(actual,E.firmar({...viejo,campos:viejo.campos.map(f=>({...f,requerido:false}))}))).toBe(false);
});
test('admite la captura anterior a numeroPatronal y conserva valores nuevos de destino',()=>{
  const actual=E.objetivo(viejo),anterior=E.firmar({...viejo,campos:viejo.campos.filter(f=>f.campo!=='numeroPatronal')});
  expect(E.compatible(actual,anterior)).toBe(true);
  const evento={modelo:'Empresa',huella_modelo:anterior.huella,antes:{mpr_id:V.celda(1)},despues:{mpr_id:V.celda(1)},contexto:[]};
  const adaptado=E.adaptar({metas:new Map([['Empresa',actual]])},evento);
  expect(adaptado.antes.mpr_numero_patronal).toEqual(V.celda(null));
  const m={...actual,tecnicos:[]},local={...adaptado.despues,mpr_numero_patronal:V.celda('OFICIAL-EXISTENTE')};
  expect(require('./aplicar').cambios(m,adaptado.antes,adaptado.despues,local)).toEqual({data:{},conflicto:[]});
});
test('adapta un evento anterior sin alterar el original ni su identificador',()=>{
  const m=E.objetivo(viejo),antes={mpr_id:V.celda(1),mpr_numero_patronal:V.celda(null)};
  const evento={evento_id:'original',modelo:'Empresa',huella_modelo:viejo.huella,antes,despues:antes,contexto:[{modelo:'Empresa',fila:antes}]};
  const serial=V.canon(evento),adaptado=E.adaptar({metas:new Map([['Empresa',m]])},evento);
  expect(V.canon(evento)).toBe(serial);expect(adaptado.huella_origen).toBe(viejo.huella);expect(adaptado.evento_id).toBe('original');
  expect(adaptado.despues.mpr_correo_oficial).toEqual(V.celda(null));expect(adaptado.contexto[0].fila.mpr_regional_patronal).toEqual(V.celda(null));
});
test('no convierte errores de autenticación o datos en una espera por desconexión',()=>{
  const {redPendiente}=require('./main');expect(redPendiente({code:'ECONNREFUSED'})).toBe(true);
  expect(redPendiente({codigo:'RECEPTOR_HTTP_NO_DISPONIBLE',httpStatus:404})).toBe(true);
  expect(redPendiente({codigo:'RECEPTOR_HTTP_NO_DISPONIBLE',httpStatus:401})).toBe(false);
  expect(redPendiente({codigo:'RESPUESTA_NO_AUTENTICADA'})).toBe(false);expect(redPendiente({codigo:'P2002'})).toBe(false);
});
