const { mapPaciente, calcularEdad, calcularDerechos } = require('./paciente.mapper');

const base = {
  id: 1,
  tipoDocumento: 'CI',
  numeroDocumento: '7123456',
  complemento: null,
  lugarExpedicion: 'LP',
  nombres: 'Juan Carlos',
  primerApellido: 'Mamani',
  segundoApellido: 'Quispe',
  fechaNacimiento: '1985-03-15',
  sexo: 'M',
  estadoIdentidad: 'VALIDADO',
  afiliaciones: [],
  relacionComoBeneficiario: [],
};

const afiliacion = (extra = {}) => ({
  id: 1, estado: 'ACTIVA', fechaFin: null, enteGestor: 'CNS', empleador: null, ...extra,
});

describe('mapPaciente — derechos', () => {
  it('evalúa el vencimiento de una hija desde su cumpleaños en Bolivia y respeta la ampliación vigente', () => {
    jest.useFakeTimers();
    try {
      const ficha = { ...base, fechaNacimiento: '2007-12-09', relacionComoBeneficiario: [{
        estado: 'VALIDADA', fechaFin: null, parentesco: 'HIJA', titularPersonaId: 2,
        titular: { ...base, afiliaciones: [afiliacion()] },
      }] };
      jest.setSystemTime(new Date('2026-12-09T03:59:59Z'));
      expect(mapPaciente(ficha).derechos.vigente).toBe(true);
      jest.setSystemTime(new Date('2026-12-09T04:00:00Z'));
      expect(mapPaciente(ficha).derechos.vigente).toBe(false);
      ficha.relacionComoBeneficiario[0].prorrogaEstudiosHasta = '2027-03-09';
      expect(mapPaciente(ficha).derechos.vigente).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('titular con afiliación activa tiene derechos vigentes', () => {
    const p = mapPaciente({ ...base, afiliaciones: [afiliacion()] });
    expect(p.rol).toBe('TITULAR');
    expect(p.derechos.vigente).toBe(true);
    expect(p.derechos.estadoAfiliacion).toBe('ACTIVA');
  });

  it('la identidad observada NO quita los derechos, sólo se informa', () => {
    const p = mapPaciente({
      ...base,
      estadoIdentidad: 'OBSERVADO',
      afiliaciones: [afiliacion()],
    });
    expect(p.derechos.vigente).toBe(true);
    expect(p.derechos.estadoIdentidad).toBe('OBSERVADO');
  });

  it('beneficiario hereda la vigencia de la afiliación del titular', () => {
    const p = mapPaciente({
      ...base,
      id: 5,
      fechaNacimiento: new Date(),
      afiliaciones: [],
      relacionComoBeneficiario: [{
        estado: 'VALIDADA', fechaFin: null, parentesco: 'HIJO', titularPersonaId: 1,
        titular: { nombres: 'Juan', primerApellido: 'Mamani', segundoApellido: null, afiliaciones: [afiliacion()] },
      }],
    });
    expect(p.rol).toBe('BENEFICIARIO');
    expect(p.parentesco).toBe('HIJO');
    expect(p.derechos.vigente).toBe(true);
  });

  it('beneficiario pierde los derechos si el titular fue desafiliado', () => {
    const p = mapPaciente({
      ...base,
      id: 5,
      fechaNacimiento: new Date(),
      relacionComoBeneficiario: [{
        estado: 'VALIDADA', fechaFin: null, parentesco: 'HIJO', titularPersonaId: 1,
        titular: {
          nombres: 'Juan', primerApellido: 'Mamani', segundoApellido: null,
          afiliaciones: [afiliacion({ estado: 'DESAFILIADA' })],
        },
      }],
    });
    expect(p.derechos.vigente).toBe(false);
    expect(p.derechos.motivo).toMatch(/titular/i);
  });

  it('un vínculo terminado no otorga derechos', () => {
    const p = mapPaciente({
      ...base,
      id: 5,
      fechaNacimiento: new Date(),
      relacionComoBeneficiario: [{
        estado: 'TERMINADA', fechaFin: null, parentesco: 'CONYUGE', titularPersonaId: 1,
        titular: { nombres: 'Juan', primerApellido: 'Mamani', segundoApellido: null, afiliaciones: [afiliacion()] },
      }],
    });
    expect(p.derechos.vigente).toBe(false);
  });

  it('distingue "desafiliado" de "nunca tuvo afiliación"', () => {
    const desafiliado = mapPaciente({
      ...base,
      afiliaciones: [afiliacion({ estado: 'DESAFILIADA', fechaFin: '2026-06-30' })],
    });
    expect(desafiliado.rol).toBe('TITULAR');
    expect(desafiliado.derechos.motivo).toBe('Desafiliado desde 30/06/2026');

    const nunca = mapPaciente(base);
    expect(nunca.rol).toBeNull();
    expect(nunca.derechos.motivo).toMatch(/Sin afiliación/);
  });

  it('arma el nombre completo y tolera la falta de segundo apellido', () => {
    expect(mapPaciente(base).nombreCompleto).toBe('Mamani Quispe, Juan Carlos');
    expect(mapPaciente({ ...base, segundoApellido: null }).nombreCompleto).toBe('Mamani, Juan Carlos');
  });

  it('un recién nacido sin documento se mapea igual', () => {
    const p = mapPaciente({ ...base, numeroDocumento: null, lugarExpedicion: null });
    expect(p.numeroDocumento).toBeNull();
    expect(p.nombreCompleto).toBeTruthy();
  });
});

describe('calcularEdad', () => {
  it('descuenta el año si aún no cumplió', () => {
    const hoy = new Date();
    const casiUnAnio = new Date(hoy.getFullYear() - 5, hoy.getMonth() + 1, 15);
    expect(calcularEdad(casiUnAnio)).toBe(4);
  });
});

describe('cesantía: el dado de baja sigue teniendo derecho a atención', () => {
  const hoy = new Date();
  const enDias = (n) => {
    const d = new Date(hoy);
    d.setDate(d.getDate() + n);
    return d;
  };

  const cerrada = (extra = {}) => ({
    id: 9, estado: 'DESAFILIADA', fechaInicio: new Date('2020-01-01'),
    fechaFin: new Date('2026-09-01'), cesantiaHasta: null, ...extra,
  });

  it('dentro de la ventana, el titular queda vigente y el motivo lo dice', () => {
    const d = calcularDerechos({
      afiliacionPropia: null,
      afiliacionCerrada: cerrada({ cesantiaHasta: enDias(20) }),
      relacion: null, afiliacionDelTitular: null, afiliacionCerradaDelTitular: null,
      estadoIdentidad: 'VALIDADO',
    });
    expect(d.vigente).toBe(true);
    expect(d.enCesantia).toBe(true);
    expect(d.motivo).toMatch(/cesant/i);
  });

  it('vencida la cesantía vuelve a no estar vigente', () => {
    const d = calcularDerechos({
      afiliacionPropia: null,
      afiliacionCerrada: cerrada({ cesantiaHasta: enDias(-1) }),
      relacion: null, afiliacionDelTitular: null, afiliacionCerradaDelTitular: null,
      estadoIdentidad: 'VALIDADO',
    });
    expect(d.vigente).toBe(false);
    expect(d.enCesantia).toBe(false);
    expect(d.motivo).toMatch(/Desafiliado/);
  });

  it('sin cesantía concedida, una baja sigue siendo una baja', () => {
    const d = calcularDerechos({
      afiliacionPropia: null,
      afiliacionCerrada: cerrada({ cesantiaHasta: null }),
      relacion: null, afiliacionDelTitular: null, afiliacionCerradaDelTitular: null,
      estadoIdentidad: 'VALIDADO',
    });
    expect(d.vigente).toBe(false);
  });

  it('el beneficiario arrastrado hereda la cesantía de su titular', () => {
    const d = calcularDerechos({
      afiliacionPropia: null, afiliacionCerrada: null,
      relacion: null, afiliacionDelTitular: null,
      afiliacionCerradaDelTitular: cerrada({ cesantiaHasta: enDias(20) }),
      estadoIdentidad: 'VALIDADO',
    });
    expect(d.vigente).toBe(true);
    expect(d.enCesantia).toBe(true);
    expect(d.motivo).toMatch(/Beneficiario en período de cesantía/);
  });

  it('una afiliación abierta manda sobre cualquier cesantía vieja', () => {
    const d = calcularDerechos({
      afiliacionPropia: { estado: 'ACTIVA' },
      afiliacionCerrada: cerrada({ cesantiaHasta: enDias(20) }),
      relacion: null, afiliacionDelTitular: null, afiliacionCerradaDelTitular: null,
      estadoIdentidad: 'VALIDADO',
    });
    expect(d.vigente).toBe(true);
    expect(d.enCesantia).toBe(false);
    expect(d.motivo).toBe('Titular con afiliación activa');
  });

  it('un beneficiario con relación vigente no pasa por la rama de cesantía', () => {
    const d = calcularDerechos({
      afiliacionPropia: null, afiliacionCerrada: null,
      relacion: { estado: 'VALIDADA' },
      afiliacionDelTitular: { estado: 'ACTIVA' },
      afiliacionCerradaDelTitular: null,
      estadoIdentidad: 'VALIDADO',
    });
    expect(d.vigente).toBe(true);
    expect(d.enCesantia).toBe(false);
  });

  it('quien nunca tuvo vínculo no entra en cesantía por accidente', () => {
    const d = calcularDerechos({
      afiliacionPropia: null, afiliacionCerrada: null, relacion: null,
      afiliacionDelTitular: null, afiliacionCerradaDelTitular: null,
      estadoIdentidad: 'PENDIENTE',
    });
    expect(d.vigente).toBe(false);
    expect(d.enCesantia).toBe(false);
    expect(d.motivo).toMatch(/Sin afiliación/);
  });
});
