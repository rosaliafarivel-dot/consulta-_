const { planificar } = require('./importar-padron-legado');

const fila = (id, extra = {}) => ({
  id: String(id),
  cedula: `${1000000 + id} LP`,
  name: 'Ruth',
  lastname: 'Rada Mamani',
  gender: 'F',
  day_of_birth: '10/5/1980',
  tdesangre: 'O RH +',
  matricula: '80-0510-RMR',
  address: 'CALLE 5',
  phone: '77012345',
  tafiliado: 'TITULAR',
  estado: 'ACTIVO',
  ecivil: 'CASAD@',
  ...extra,
});

const estadoVacio = (extra = {}) => ({
  yaImportados: new Set(),
  rechazadasPrevias: new Set(),
  documentos: new Map(),
  matriculas: new Set(),
  ...extra,
});

describe('importar-padron-legado — planificar', () => {
  it('separa las filas que entran de las que se rechazan, con su motivo', async () => {
    const plan = await planificar([fila(1), fila(2, { gender: 'N/A' }), fila(3, { day_of_birth: '31/2/1980' })], estadoVacio());
    expect(plan.importar.map((r) => r.legado.legadoId)).toEqual([1]);
    expect(plan.conteoRechazo).toEqual({ SEXO_INVALIDO: 1, FECHA_INVALIDA: 1 });
  });

  it('salta lo ya importado', async () => {
    const plan = await planificar([fila(1), fila(2)], estadoVacio({ yaImportados: new Set([1]) }));
    expect(plan.saltadas).toBe(1);
    expect(plan.importar.map((r) => r.legado.legadoId)).toEqual([2]);
  });

  it('rechaza el segundo de dos documentos iguales y avisa si el nombre difiere', async () => {
    const plan = await planificar([
      fila(1, { cedula: '5555555 LP' }),
      fila(2, { cedula: '5555555 LP' }),
      fila(3, { cedula: '5555555 LP', name: 'Otra', lastname: 'Persona Distinta' }),
    ], estadoVacio());
    expect(plan.importar.map((r) => r.legado.legadoId)).toEqual([1]);
    expect(plan.rechazar.map((r) => r.legadoId)).toEqual([2, 3]);
    expect(plan.rechazar[0].detalle).toContain('mismo nombre');
    expect(plan.rechazar[1].detalle).toContain('NOMBRE DISTINTO');
  });

  it('rechaza un documento que ya existe en la base y apunta a esa persona', async () => {
    const documentos = new Map([['CI|5555555|', 900]]);
    const plan = await planificar([fila(1, { cedula: '5555555 LP' })], estadoVacio({ documentos }));
    expect(plan.importar).toHaveLength(0);
    expect(plan.rechazar[0]).toMatchObject({ motivo: 'DOCUMENTO_DUPLICADO', coincideConPersonaId: 900 });
  });

  it('la duplicidad se decide por orden de id, no por orden del archivo', async () => {
    const plan = await planificar([fila(9, { cedula: '7777777 LP' }), fila(2, { cedula: '7777777 LP' })], estadoVacio());
    expect(plan.importar.map((r) => r.legado.legadoId)).toEqual([2]);
  });

  it('varias personas sin CI entran todas: sin documento no hay duplicado', async () => {
    const plan = await planificar([fila(1, { cedula: 'N/A' }), fila(2, { cedula: 'N/A' })], estadoVacio());
    expect(plan.importar).toHaveLength(2);
  });

  it('dos personas con la misma fecha, sexo e iniciales reciben matrículas distintas', async () => {
    const plan = await planificar([fila(1), fila(2)], estadoVacio());
    const m = plan.importar.map((r) => r.matricula);
    expect(m[0]).toBeTruthy();
    expect(new Set(m).size).toBe(2);
  });

  it('una matrícula ya tomada en la base no se reutiliza', async () => {
    const libre = (await planificar([fila(1)], estadoVacio())).importar[0].matricula;
    const plan = await planificar([fila(1)], estadoVacio({ matriculas: new Set([libre]) }));
    expect(plan.importar[0].matricula).not.toBe(libre);
  });

  it('una fila rechazada antes y ya corregida se vuelve a evaluar y se marca como reintento', async () => {
    const plan = await planificar([fila(4)], estadoVacio({ rechazadasPrevias: new Set([4]) }));
    expect(plan.saltadas).toBe(0);
    expect(plan.importar[0]).toMatchObject({ eraRechazada: true });
  });

  it('una fila rechazada antes que sigue mal vuelve a la cola, no se pierde', async () => {
    const plan = await planificar([fila(4, { gender: 'N/A' })], estadoVacio({ rechazadasPrevias: new Set([4]) }));
    expect(plan.importar).toHaveLength(0);
    expect(plan.rechazar[0]).toMatchObject({ legadoId: 4, motivo: 'SEXO_INVALIDO' });
  });

  it('una fila nueva no se marca como reintento', async () => {
    const plan = await planificar([fila(1)], estadoVacio());
    expect(plan.importar[0].eraRechazada).toBe(false);
  });
});
