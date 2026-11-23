const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {claves,prepararCabecera,descifrar,huella,baseValida}=require('./trasladar-copia-sincronizacion');
let dir;beforeEach(()=>{dir=fs.mkdtempSync(path.join(os.tmpdir(),'integra-traslado-test-'));});
afterEach(()=>{const r=path.resolve(dir);if(!r.startsWith(path.resolve(os.tmpdir())+path.sep)||!path.basename(r).startsWith('integra-traslado-test-'))throw Error('Ruta temporal inválida');fs.rmSync(r,{recursive:true});});
async function muestra(){
 const k=claves(),meta={nodo:'hospital',equipo:'mercury-systemproductname',base:'integra_revision_sedes_real_h_20261120201043_725cc8'};
 const {cipher,prefijo}=prepararCabecera(k.publicKey,meta),plano=Buffer.from('PGDMP\0PRUEBA SIN DATOS PERSONALES');
 const cifrado=Buffer.concat([prefijo,cipher.update(plano),cipher.final(),cipher.getAuthTag()]);
 const archivo=path.join(dir,'copia.enc'),privada=path.join(dir,'privada.pem');fs.writeFileSync(archivo,cifrado);fs.writeFileSync(privada,k.privateKey);
 return{archivo,privada,plano,cifrado,meta};
}
test('el traslado cifrado recupera exactamente el dump y no lo expone en claro',async()=>{
 const x=await muestra(),salida=path.join(dir,'resultado.dump');
 expect(x.cifrado.includes(x.plano)).toBe(false);
 await expect(descifrar(x.archivo,x.privada,salida,await huella(x.archivo))).resolves.toEqual({baseOrigen:x.meta.base});
 expect(fs.readFileSync(salida)).toEqual(x.plano);
 await expect(descifrar(x.archivo,x.privada,salida,await huella(x.archivo))).rejects.toThrow();
});
test('rechaza archivos alterados incluso con una nueva huella del contenido alterado',async()=>{
 const x=await muestra();x.cifrado[x.cifrado.length-17]^=1;fs.writeFileSync(x.archivo,x.cifrado);
 await expect(descifrar(x.archivo,x.privada,path.join(dir,'alterado.dump'),await huella(x.archivo))).rejects.toThrow();
});
test('rechaza huella errónea y destinos originales antes de restaurar',async()=>{
 const x=await muestra(),salida=path.join(dir,'no-creado.dump');
 await expect(descifrar(x.archivo,x.privada,salida,'0'.repeat(64))).rejects.toThrow(/huella/);
 expect(fs.existsSync(salida)).toBe(false);expect(()=>baseValida('integra')).toThrow();
 expect(()=>baseValida('integra;DROP DATABASE integra')).toThrow();
});
