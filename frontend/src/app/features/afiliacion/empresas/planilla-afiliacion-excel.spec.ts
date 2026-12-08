import { strToU8, unzipSync, zipSync } from 'fflate';
import { crearExcelAfiliacion, revisarExcelAfiliacion } from './planilla-afiliacion-excel';
import { PlanillaAfiliacionComponent } from './planilla-afiliacion.component';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';

const nombre = 'ANA QUISPE ÑAUPA';
const rutaHoja = 'xl/worksheets/sheet1.xml';

describe('Planilla digital de afiliación', () => {
  it('acepta los cuatro códigos de la guía con el mismo número de documento', async () => {
    const filas = ['CI', 'CN', 'P', 'CIE'].map(tipo => ({
      id: '', nombre: '', documento: '', campos: [tipo, '565443344', '', 'LP', 'Abel', 'Prado', 'Molero',
        '1990-02-09', 'M', 'S', 'BOLIVIANA', '', '', '', '', '', ''],
    }));
    const resultado = await revisarExcelAfiliacion(await crearExcelAfiliacion(filas));
    expect(resultado.map(f => f.errores)).toEqual([[], [], [], []]);
    expect(new Set(resultado.map(f => f.id)).size).toBe(4);
  });
  it('recupera el archivo y sus columnas al abrir nuevamente la misma empresa', async () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'post']);
    const abrir = () => {
      const componente = new PlanillaAfiliacionComponent(http);
      componente.empresa = { mpr_id: 7 } as typeof componente.empresa;
      return componente;
    };
    const campos = ['PASAPORTE','AB001','','EX','ANA','QUISPE','','2000-01-04','F',
      'SOLTERO','BOLIVIANA','','70012345','CENTRO','CALLE 1','O+','ana@example.test'];
    const excel = await crearExcelAfiliacion([{ campos, id: '', nombre: '', documento: '' }]);
    const archivo = new File([excel], 'personal.xlsx');
    http.post.and.returnValue(of({ data: { guardadas: 1 } }));
    const primera = abrir();
    await primera.cargar({ target: { files: [archivo], value: '' } } as unknown as Event);
    expect(primera.guardadas).toBe(1);
    const cuerpo = http.post.calls.mostRecent().args[1];
    http.get.and.returnValue(of({ data: cuerpo }));
    const segunda = abrir();
    await segunda.recuperarGuardada();
    expect(http.get.calls.mostRecent().args[0]).toContain('/empresas/7/planilla-afiliacion/guardada');
    expect(segunda.archivo).toBe('personal.xlsx');
    expect(segunda.filasVisibles[0].campos).toEqual(campos);
  });

  it('crea una plantilla con encabezados y sin registros ficticios', async () => {
    const excel = await crearExcelAfiliacion([]);
    expect(await revisarExcelAfiliacion(excel)).toEqual([]);
  });

  it('vuelve a leer los 17 campos incluso cuando dos tipos de documento comparten número', async () => {
    const campos = ['CÉDULA DE IDENTIDAD','001234','','LP','ANA','QUISPE','ÑAUPA','2000-01-04',
      'F','SOLTERO','BOLIVIANA','022345678','70012345','CENTRO','CALLE 1','O+','ana@example.test'];
    const pasaporte = [...campos];
    pasaporte[0] = 'PASAPORTE';
    const filas = [campos,pasaporte].map(c => ({ campos: c, id: '', nombre: '', documento: '' }));
    const revisadas = await revisarExcelAfiliacion(await crearExcelAfiliacion(filas));
    expect(revisadas.map(f => f.campos)).toEqual([campos,pasaporte]);
    expect(revisadas.map(f => f.errores)).toEqual([[],[]]);
  });

  it('conserva ceros iniciales, complemento y caracteres del nombre', async () => {
    const filas = [{ id: '0001', nombre: nombre + ' DE LA CRUZ', documento: '001234-1A' }];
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
