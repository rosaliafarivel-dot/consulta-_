const {describirError}=require('./transporte-eventos-reales-v2');
test('identifica el archivo ausente sin mostrar el contenido ni cambiar claves',()=>{
 expect(describirError({code:'ENOENT',path:'/home/kdu/integra-piloto-sync/secretos-piloto.json'})).toEqual({completado:false,codigo:'ENOENT',archivoFaltante:'/home/kdu/integra-piloto-sync/secretos-piloto.json'});
 const e={message:'Unexpected token clave PRIVADA abcdef in JSON'};
 expect(JSON.stringify(describirError(e))).not.toContain('abcdef');expect(describirError(e).codigo).toBe('CONFIGURACION_O_PROTOCOLO_INVALIDO');
});
