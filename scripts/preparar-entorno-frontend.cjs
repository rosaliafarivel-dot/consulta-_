const fs=require('node:fs');
const path=require('node:path');
function prepararEntornoFrontend(){
  const dir=path.resolve(__dirname,'../frontend/src/environments');
  const plantilla=fs.readFileSync(path.join(dir,'environment.example.ts'),'utf8');
  for(const [archivo,produccion] of [['environment.ts',false],['environment.prod.ts',true]]){
    const destino=path.join(dir,archivo);
    if(!fs.existsSync(destino)) fs.writeFileSync(destino,produccion?plantilla.replace('production: false','production: true'):plantilla);
  }
}
if(require.main===module) prepararEntornoFrontend();
module.exports=prepararEntornoFrontend;
