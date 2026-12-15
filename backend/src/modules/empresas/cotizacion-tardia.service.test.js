jest.mock('../../config/prisma-client', () => ({
  baja: { findMany: jest.fn() }, matrizControlAportes: { findMany: jest.fn() }, afiliacion: { findMany: jest.fn() },
}));
const prisma = require('../../config/prisma-client');
const { avisoCotizacion } = require('./cotizacion-tardia.service');

it('cuenta las bajas fuera de plazo sin consultar salarios', async () => {
  const baja = (afiliacionId,fechaPresentacion) => ({ afiliacionId, fechaHechoGenerador:'2026-01-01', fechaPresentacion });
  prisma.baja.findMany.mockResolvedValue([baja(1,'2026-01-31'), baja(2,'2026-02-01'), baja(3,'2026-02-02')]);
  prisma.matrizControlAportes.findMany.mockResolvedValue([]);
  await expect(avisoCotizacion(12)).resolves.toEqual({tramites:2, adeudos:[]});
  expect(prisma.afiliacion.findMany).not.toHaveBeenCalled();
  expect(prisma.matrizControlAportes.findMany.mock.calls[0][0].where).toMatchObject({empresaId:12, estadoAporte:{in:['EN_MORA','EN_CONVENIO','COACTIVO']}, montoAdeudado:{gt:0}});
  expect(prisma.baja.findMany.mock.calls[0][0].where).toMatchObject({empresaId:12,estado:'REGISTRADA',tipo:'TITULAR'});
});
