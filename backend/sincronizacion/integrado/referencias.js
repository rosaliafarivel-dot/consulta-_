'use strict';
const {parar}=require('./valores');
class Numero {constructor(texto){this.texto=texto;}}
function parsear(texto){let p=0;
  const ws=()=>{while(/\s/.test(texto[p]||'')&&p<texto.length)p++;};
  function valor(){ws();const inicio=p,c=texto[p];
    if(c==='"'){p++;let escape=false;while(p<texto.length){const x=texto[p++];if(!escape&&x==='"')return JSON.parse(texto.slice(inicio,p));if(!escape&&x==='\\')escape=true;else escape=false;}parar('JSON_INCOMPLETO');}
    if(c==='['){p++;const a=[];ws();if(texto[p]===']'){p++;return a;}while(true){a.push(valor());ws();if(texto[p++]===']')return a;if(texto[p-1]!==',')parar('JSON_INVALIDO');}}
    if(c==='{'){p++;const o=Object.create(null);ws();if(texto[p]==='}'){p++;return o;}while(true){const k=valor();if(typeof k!=='string')parar('JSON_INVALIDO');ws();if(texto[p++]!==':')parar('JSON_INVALIDO');if(Object.hasOwn(o,k))parar('JSON_CLAVE_DUPLICADA');o[k]=valor();ws();if(texto[p++]==='}')return o;if(texto[p-1]!==',')parar('JSON_INVALIDO');}}
    for(const [literal,v] of [['null',null],['true',true],['false',false]])if(texto.startsWith(literal,p)){p+=literal.length;return v;}
    const n=/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(texto.slice(p));if(!n)parar('JSON_INVALIDO');p+=n[0].length;return new Numero(n[0]);
  }
  const v=valor();ws();if(p!==texto.length)parar('JSON_INVALIDO');return v;
}
function serializar(v){return v instanceof Numero?v.texto:Array.isArray(v)?'['+v.map(serializar).join(',')+']'
  :v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+serializar(v[k])).join(',')+'}':JSON.stringify(v);}
// Los cierres son copias congeladas para impresión. Sus IDs internos describen
// el censo de origen; no son enlaces a pacientes o camas actuales del destino.
const HISTORICOS=new Set(['PadronLegado','RrhhAuditoria','AuditoriaAfiliacion','BitacoraAlmacen','ValidacionIdentidad','CierreCensoEnfermeria']);
function reglas(metas){
  const ids=new Map(),tipos=new Map();
  for(const m of metas.values()){
    for(const nombre of [m.modelo,m.tabla,m.modelo.replace(/([a-z0-9])([A-Z])/g,'$1_$2')])tipos.set(nombre.toLowerCase(),m.modelo);
    for(const r of m.relaciones)if(r.desde.length===1){const f=m.campos.find(f=>f.columna===r.desde[0]);if(!f)continue;
      if(!ids.has(f.campo))ids.set(f.campo,new Set());ids.get(f.campo).add(r.destino);}
  }
  for(const m of metas.values())if(m.modelo.startsWith('Rrhh'))tipos.set(m.modelo.replace(/([a-z0-9])([A-Z])/g,'$1_$2').toLowerCase().replace(/^rrhh_/,''),m.modelo);
  return{ids,tipos};
}
function tipoEntidad(c,m,fila){
  const f=m.campos.find(f=>['entidadTipo','entidad'].includes(f.campo));if(!f||fila[f.columna].sqlNull)return null;
  const raw=JSON.parse(fila[f.columna].json),tipo=String(raw).trim().toLowerCase();
  const rrhh={empleado:'PersonalEmpleado',contrato:'ContratoPersonal',asistencia:'AsistenciaPersonal',solicitud_vacacion:'SolicitudVacacionPersonal',regional:'RrhhRegional',tipo_contrato:'RrhhTipoContrato',tipo_permiso:'RrhhTipoPermiso',tipo_documento:'RrhhTipoDocumento',feriado:'RrhhFeriado'};
  if(m.modelo==='RrhhAuditoria'&&rrhh[tipo])return rrhh[tipo];
  if(m.modelo==='BitacoraAlmacen')return({almacen:'Almacen',ingreso:'IngresoCabecera',remision:'RemisionCabecera',remisión:'RemisionCabecera',transferencia:'TransferenciaCabecera',baja:'BajaCabecera',inventario:'InventarioFisicoCabecera',lote:'LoteAlmacen',proveedor:'Proveedor',minimo:'StockMinimoAlmacen'})[tipo]||null;
  return c.reglas.tipos.get(tipo)||null;
}
function extras(c,m,fila){
  const refs=[];
  if(m.modelo==='AmbulanciaProgramacion'){
    const col=m.campos.find(f=>f.campo==='personalIds').columna,dm=c.metas.get('PersonalAmbulancia');
    if(!fila[col].sqlNull)parsear(fila[col].json).forEach((x,i)=>{
      if(!(x instanceof Numero)||!/^\d+$/.test(x.texto))parar('REFERENCIA_DE_LISTA_INVALIDA');
      refs.push({destino:dm.modelo,clave:'{'+JSON.stringify(dm.claves[0])+':'+x.texto+'}',ruta:[col,i]});
    });
  }
  if(['NotificacionEpidemiologica','ConsentimientoProcedimiento'].includes(m.modelo)){
    const col=m.campos.find(f=>f.campo==='origenId').columna,tipo=m.campos.find(f=>f.campo==='origenTipo').columna;
    if(!fila[col].sqlNull){
      const origen=JSON.parse(fila[tipo].json);
      // Referencia histórica externa, no es una FK del esquema actual. Se
      // conserva el par tipo/ID tal como fue registrado y no se enlaza por
      // coincidencia numérica con una cirugía u otro episodio local.
      if(!(m.modelo==='ConsentimientoProcedimiento'&&origen==='procedimiento_invasivo')){
        const destino=({triaje:'Triaje',internacion:'PacienteInternado',cirugia:'Cirugia'})[origen];
        if(!destino)parar('REFERENCIA_DE_ORIGEN_REQUIERE_REVISION');
        refs.push({destino,clave:'{'+JSON.stringify(c.metas.get(destino).claves[0])+':'+fila[col].json+'}',columna:col});
      }
    }
  }
  const f=m.campos.find(f=>f.campo==='entidadId');
  if(f&&!fila[f.columna].sqlNull){const destino=tipoEntidad(c,m,fila);if(!destino)parar('REFERENCIA_POLIMORFICA_DESCONOCIDA');
    const dm=c.metas.get(destino);if(!dm||dm.claves.length!==1)parar('REFERENCIA_POLIMORFICA_INCOMPATIBLE');
    refs.push({destino,clave:'{'+JSON.stringify(dm.claves[0])+':'+fila[f.columna].json+'}',columna:f.columna});}
  if(HISTORICOS.has(m.modelo))return refs;
  const visitar=(v,ruta=[])=>{
    if(!v||typeof v!=='object'||v instanceof Numero)return;
    if(Array.isArray(v)){v.forEach((x,i)=>visitar(x,[...ruta,i]));return;}
    for(const [k,x] of Object.entries(v)){
      if(x instanceof Numero&&/Id$|_id$/.test(k)&&x.texto!=='0'){
        const tipos=c.reglas.ids.get(k);if(!tipos||tipos.size!==1)parar('REFERENCIA_JSON_AMBIGUA');
        const destino=[...tipos][0],dm=c.metas.get(destino);
        if(!dm||dm.claves.length!==1||!/^\d+$/.test(x.texto))parar('REFERENCIA_JSON_INCOMPATIBLE');
        refs.push({destino,clave:'{'+JSON.stringify(dm.claves[0])+':'+x.texto+'}',ruta:[...ruta,k]});
      }else visitar(x,[...ruta,k]);
    }
  };
  for(const f of m.campos.filter(f=>f.tipo==='Json'&&!fila[f.columna].sqlNull))visitar(parsear(fila[f.columna].json),[f.columna]);
  return refs;
}
async function traducirExtras(c,m,fila,resolver){
  const refs=extras(c,m,fila),jsons=new Map();
  for(const r of refs){const dm=c.metas.get(r.destino),local=await resolver(dm,r.clave),obj=parsear(local),nuevo=obj[dm.claves[0]];
    if(r.columna){fila[r.columna]={json:serializar(nuevo),sqlNull:false};continue;}
    const [col,...camino]=r.ruta;if(!jsons.has(col))jsons.set(col,parsear(fila[col].json));
    let v=jsons.get(col);for(const k of camino.slice(0,-1))v=v[k];v[camino.at(-1)]=nuevo;
  }
  for(const[col,v]of jsons)fila[col]={json:serializar(v),sqlNull:false};
  return fila;
}
module.exports={Numero,parsear,serializar,reglas,extras,traducirExtras};
