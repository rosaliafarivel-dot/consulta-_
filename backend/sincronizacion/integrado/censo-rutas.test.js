'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const V=require('./valores'),R=require('./referencias'),F=require('./archivos');
test('el cierre conserva la copia histórica y sus identificadores de origen sin resolverlos como enlaces',async()=>{
  const m={modelo:'CierreCensoEnfermeria',campos:[{campo:'detalle',columna:'cce_detalle',tipo:'Json'}]};
  const json='{"filas":[{"id":1,"pacienteId":9223372036854775807,"tipoCama":"Internación"},{"id":2,"camaUtiId":2,"tipoCama":"UTI"}],"cierres":[{"id":3,"detalle":{"filas":[{"pacienteId":4}]}}]}';
  const fila={cce_detalle:{json,sqlNull:false}},resolver=jest.fn();
  expect(R.extras({reglas:{ids:new Map()}},m,fila)).toEqual([]);
  await R.traducirExtras({},m,fila,resolver);expect(resolver).not.toHaveBeenCalled();expect(fila.cce_detalle.json).toBe(json);
});
describe('rutas DICOM portables y prefijos legados',()=>{
  let dir,c,base;
  beforeEach(()=>{dir=fs.mkdtempSync(path.join(os.tmpdir(),'integra-rutas-it-'));c={backend:dir};base=path.join(dir,'uploads/dicom');fs.mkdirSync(path.join(base,'estudio'),{recursive:true});fs.writeFileSync(path.join(base,'estudio/imagen.dcm'),'ORIGINAL');});
  afterEach(()=>{const r=path.resolve(dir);if(path.dirname(r)!==path.resolve(os.tmpdir())||!path.basename(r).startsWith('integra-rutas-it-'))throw Error('LIMPIEZA_INVALIDA');fs.rmSync(r,{recursive:true});});
  test('encuentra el mismo archivo con separadores portables y de Windows',()=>{
    expect(F.rutaOrigen(c,'dicom','estudio/imagen.dcm')).toBe(fs.realpathSync(path.join(base,'estudio/imagen.dcm')));
    expect(F.rutaOrigen(c,'dicom','estudio\\imagen.dcm')).toBe(fs.realpathSync(path.join(base,'estudio/imagen.dcm')));
  });
  test('elimina el prefijo duplicado sólo cuando la ruta literal no existe',()=>{
    expect(F.rutaOrigen(c,'dicom','uploads/dicom/estudio/imagen.dcm')).toBe(fs.realpathSync(path.join(base,'estudio/imagen.dcm')));
    fs.mkdirSync(path.join(base,'uploads/dicom/estudio'),{recursive:true});fs.writeFileSync(path.join(base,'uploads/dicom/estudio/imagen.dcm'),'LITERAL');
    expect(fs.readFileSync(F.rutaOrigen(c,'dicom','uploads/dicom/estudio/imagen.dcm'),'utf8')).toBe('LITERAL');
  });
  test.each(['../externo.dcm','..\\externo.dcm','/externo.dcm','C:\\externo.dcm','\\\\servidor\\externo.dcm'])('rechaza escapar de uploads: %s',ruta=>{
    expect(()=>F.rutaOrigen(c,'dicom',ruta)).toThrow();
  });
  test('no considera disponible un archivo inexistente ni fabrica su contenido',()=>{
    expect(()=>F.rutaOrigen(c,'dicom','uploads/dicom/no-existe.dcm')).toThrow();expect(fs.existsSync(path.join(base,'no-existe.dcm'))).toBe(false);
  });
});
