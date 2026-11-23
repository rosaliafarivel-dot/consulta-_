const {validar}=require('./preparar-copia-sincronizacion-real');
test('exige el servidor correcto y la base integra local, sin usar la contraseña',()=>{
 expect(validar('principal','postgresql://kdu:secreto@localhost:5432/integra?schema=public','hyperium-hpelitedesk800g2twr')).toEqual({port:5432,rol:'kdu'});
 expect(()=>validar('hospital','postgresql://u:p@localhost/integra','hyperium-hpelitedesk800g2twr')).toThrow(/mercury/);
 for(const url of ['postgresql://u:p@remoto/integra','postgresql://u:p@localhost/otra','https://localhost/integra'])expect(()=>validar('hospital',url,'mercury-systemproductname')).toThrow();
 expect(()=>validar('otro','postgresql://u:p@localhost/integra','x')).toThrow();
});
