const {metadatos,generarSql,validarNodo}=require('./instalar-captura-real');
const m=(name,extra=[])=>({name,dbName:name.toLowerCase(),fields:[{name:'id',type:'Int',kind:'scalar',isId:true},...extra]});
test('excluye cuentas, permisos, navegación y estado local de sedes',()=>{
 const x=metadatos(['Usuario','ModuloRol','ItemMenu','Establecimiento','ApiToken','Persona','Empresa'].map(n=>m(n)),{Empresa:'legal'});
 expect(x.map(m=>m.modelo)).toEqual(['Persona','Empresa']);expect(x[1].global).toBe(true);
});
test('identifica sede y conserva metadatos de campos JSON y FK',()=>{
 const x=metadatos([m('Persona',[{name:'establecimientoId',dbName:'per_establecimiento_id',type:'Int',kind:'scalar'},{name:'detalle',type:'Json',kind:'scalar'}])],{});
 expect(x[0].columnaSede).toBe('per_establecimiento_id');expect(x[0].huella).toMatch(/^[a-f0-9]{64}$/);
 const sql=generarSql('hospital',x);expect(sql).toContain('BEGIN;');expect(sql.trim().endsWith('COMMIT;')).toBe(true);
 expect(sql).toContain('AFTER INSERT OR UPDATE OR DELETE');expect(sql).toContain('a=d AND na=nd');expect(sql).toContain("integra.sync_aplicando_remoto");
 expect(sql).not.toContain('DROP TRIGGER');expect(sql).not.toContain('ALTER TABLE');
});
test('bloquea equipo, base y conexión incorrectos',()=>{
 expect(validarNodo('hospital',new URL('postgresql://u:p@localhost/integra'),'mercury-systemproductname')).toBe(5432);
 expect(()=>validarNodo('hospital',new URL('postgresql://u:p@localhost/integra'),'hyperium-hpelitedesk800g2twr')).toThrow();
 expect(()=>validarNodo('principal',new URL('postgresql://u:p@remoto/integra'),'hyperium-hpelitedesk800g2twr')).toThrow();
 expect(()=>generarSql('principal',metadatos([m('Empresa')],{}),'otra')).toThrow();
});
