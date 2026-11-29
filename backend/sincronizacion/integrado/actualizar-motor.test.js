'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
test('actualizar el motor conserva la carga y configuración sin ejecutar migraciones ni escrituras de negocio',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'integra-update-it-'));
  const cargar=jest.fn(),inicializar=jest.fn(),consulta=jest.fn(async sql=>{
    if(!/^SELECT publicado FROM integra_sync_runtime.v3_control/.test(sql))throw Error('SQL_NO_PERMITIDO');return[{publicado:true}];
  }),desconectar=jest.fn(async()=>{}),ordenes=[];
  cargar.mockResolvedValue({nodo:'hospital',backend:'/srv/integra/backend',directorio:dir,p:{$queryRawUnsafe:consulta,$disconnect:desconectar}});
  const originalRead=fs.readFileSync,lectura=jest.spyOn(fs,'readFileSync').mockImplementation((f,...args)=>String(f).startsWith('/etc/systemd/system/')?Buffer.from('[Unit]\nDescription=INTEGRA\n'):originalRead(f,...args));
  const usuario=jest.spyOn(os,'userInfo').mockReturnValue({username:'kdu'});
  const proceso={connected:true,on(){return this;},disconnect(){this.connected=false;},kill:jest.fn()};
  try{
    await jest.isolateModulesAsync(async()=>{
      jest.doMock('./main',()=>({cargar,inicializar,estado:async()=>({cargaInicialPublicada:true,cambiosAutomaticos:true}),errorSeguro:e=>({codigo:e.codigo||e.message||'ERROR'})}));
      jest.doMock('node:child_process',()=>({spawn:()=>proceso,spawnSync:(exe,args)=>{
        ordenes.push({exe,args});return{status:0,stderr:'',stdout:args.includes('show')?'LoadState=loaded\nActiveState=inactive\nMainPID=0\n':''};
      }}));
      await require('./instalador').actualizarMotor('hospital','/home/kdu/release');
    });
    expect(inicializar).not.toHaveBeenCalled();expect(consulta).toHaveBeenCalledTimes(1);expect(desconectar).toHaveBeenCalledTimes(1);
    expect(ordenes.some(x=>x.args.includes('pg_dump')||x.args.includes('psql'))).toBe(false);
    expect(ordenes.some(x=>x.args.includes('start')&&x.args.includes('--no-block')&&x.args.includes('integra-sync-intercambio.service'))).toBe(true);
    expect(proceso.kill).toHaveBeenCalled();
  }finally{
    lectura.mockRestore();usuario.mockRestore();jest.dontMock('./main');jest.dontMock('node:child_process');
    const r=path.resolve(dir);if(path.dirname(r)!==path.resolve(os.tmpdir())||!path.basename(r).startsWith('integra-update-it-'))throw Error('LIMPIEZA_INVALIDA');fs.rmSync(r,{recursive:true});
  }
});
