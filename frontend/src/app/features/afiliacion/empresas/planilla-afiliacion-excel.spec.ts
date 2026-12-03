import { strToU8, unzipSync, zipSync } from 'fflate';
import { crearExcelAfiliacion, revisarExcelAfiliacion } from './planilla-afiliacion-excel';

const nombre = 'ANA QUISPE ÑAUPA';
const rutaHoja = 'xl/worksheets/sheet1.xml';

describe('Planilla digital de afiliación', () => {
  it('crea una plantilla con encabezados y sin registros ficticios', async () => {
    const excel = await crearExcelAfiliacion([]);
    expect(await revisarExcelAfiliacion(excel)).toEqual([]);
  });

  it('conserva ceros iniciales, complemento y caracteres del nombre', async () => {
    const filas = [{ id: '0001', nombre: nombre + ' & ASOCIADOS', documento: '001234-1A' }];
    const excel = await crearExcelAfiliacion(filas);
    expect(await revisarExcelAfiliacion(excel)).toEqual([{ ...filas[0], fila: 2, errores: [] }]);
  });

  it('marca todas las ocurrencias duplicadas y las celdas vacías', async () => {
    const excel = await crearExcelAfiliacion([
      { id: '1', nombre, documento: '000123-1A' },
      { id: '2', nombre, documento: '000123-1a' },
      { id: '2', nombre: '', documento: '345' },
    ]);
    const filas = await revisarExcelAfiliacion(excel);
    expect(filas[0].errores).toEqual(['Número de carnet duplicado con fila 3']);
    expect(filas[1].errores).toEqual(['ID duplicado con fila 4', 'Número de carnet duplicado con fila 2']);
    expect(filas[2].errores).toEqual(['Falta Nombre', 'ID duplicado con fila 3']);
  });

  it('identifica fórmulas y admite una hoja de Excel con textos compartidos', async () => {
    const origen = await crearExcelAfiliacion([]);
    const archivos = unzipSync(new Uint8Array(await origen.arrayBuffer()));
    archivos[rutaHoja] = strToU8('<worksheet><sheetData>'
      + '<row r="1"><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>0</v></c><c r="A1" t="s"><v>2</v></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>4</v></c><c r="C2"><f>1+1</f><v>2</v></c></row>'
      + '</sheetData></worksheet>');
    archivos['xl/sharedStrings.xml'] = strToU8('<sst><si><t>ID</t></si><si><t>Nombre</t></si>'
      + '<si><t>Número de carnet</t></si><si><t>00001</t></si><si><r><t>ANA </t></r><r><t>QUISPE</t></r></si></sst>');
    const revisadas = await revisarExcelAfiliacion(new Blob([Uint8Array.from(zipSync(archivos))]));
    expect(revisadas).toEqual([{ fila: 2, id: '', nombre: 'ANA QUISPE', documento: '00001', errores: ['ID contiene una fórmula'] }]);
  });
});
