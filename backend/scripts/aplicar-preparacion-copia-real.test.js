const {validar}=require('./aplicar-preparacion-copia-real');
const m={formato:1,nodo:'hospital',equipo:'mercury-systemproductname',base:'integra_revision_sedes_real_h_20261120195207_5d956c'};
test('la preparación se limita a la copia real hospital y al servidor esperado',()=>{
 const u=new URL('postgresql://u:p@localhost:5432/integra');
 expect(validar(m,u,m.equipo)).toBe(5432);
 expect(()=>validar({...m,base:'integra'},u,m.equipo)).toThrow();
 expect(()=>validar({...m,base:"integra_revision_sedes_real_h_x';DROP"},u,m.equipo)).toThrow();
 expect(()=>validar(m,u,'hyperium-hpelitedesk800g2twr')).toThrow();
 expect(()=>validar(m,new URL('postgresql://u:p@otro/integra'),m.equipo)).toThrow();
});
test('identifica el archivo ausente sin revelar contenido o mensajes internos',()=>{
 const {describirError}=require('./aplicar-preparacion-copia-real');
 expect(describirError({code:'ENOENT',path:'/home/kdu/integra-conciliacion/clave-conciliacion.bin',message:'contenido privado'})).toContain('/home/kdu/integra-conciliacion/clave-conciliacion.bin');
 expect(describirError({code:'ENOENT',path:'/ruta/archivo',message:'contenido privado'})).not.toContain('contenido privado');
});
