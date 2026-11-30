'use strict';
const {parar,sha}=require('./valores');
// Una firma clínica requiere conservar al autor. Estas filas son referencias
// inactivas locales; no copian credenciales, cuentas habilitadas ni permisos.
async function referencia(c,tx,m,fila,origen,remota){
  const get=n=>JSON.parse(fila[m.campos.find(f=>f.campo===n).columna].json);
  const codigo='__sync_actor_v3_'+c.nodo;
  let rol=await tx.rol.findUnique({where:{codigo}});
  if(!rol)rol=await tx.rol.create({data:{nombre:'Referencia de autor externo sin acceso',codigo,
    descripcion:'Sólo historial importado. No conceder permisos ni habilitar cuentas.',estado:'inactivo'}});
  if(rol.estado!=='inactivo'||await tx.moduloRol.count({where:{rolId:rol.id}})||await tx.menuRol.count({where:{rolId:rol.id}}))parar('ROL_TECNICO_MODIFICADO');
  const token=sha(origen+':'+remota).slice(0,24),usuario='__sync_'+origen+'_'+token;
  let actor=await tx.usuario.findUnique({where:{usuario}});
  if(actor){if(actor.estado!=='inactivo'||actor.rolId!==rol.id)parar('ACTOR_TECNICO_MODIFICADO');}
  else actor=await tx.usuario.create({data:{usuario,email:token+'@referencia-sync.invalid',
    nombre:get('nombre'),apellido:get('apellido'),rolId:rol.id,estado:'inactivo',
    passwordHash:await c.req('bcrypt').hash(require('node:crypto').randomBytes(64).toString('hex'),10),
    biografia:'Autor de registros de '+origen+'. Referencia inactiva, sin inicio de sesión ni permisos.'}});
  return'{"srs_id":'+actor.id+'}';
}
module.exports={referencia};
