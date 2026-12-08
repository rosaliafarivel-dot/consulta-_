jest.mock('../../config/prisma-client', () => ({
  baja: { findMany: jest.fn() }, afiliacion: { findMany: jest.fn() },
}));
const prisma = require('../../config/prisma-client');
const { avisoCotizacion } = require('./cotizacion-tardia.service');

it('excluye el día 30, prorratea el exceso, redondea por baja y distingue salarios faltantes', async () => {
  const baja = (afiliacionId,fechaPresentacion) => ({ afiliacionId, fechaHechoGenerador:'2026-01-01', fechaPresentacion });
  prisma.baja.findMany.mockResolvedValue([baja(1,'2026-01-31'), baja(2,'2026-02-01'), baja(3,'2026-02-02')]);
  prisma.afiliacion.findMany.mockResolvedValue([{id:2,totalGanado:'3001.50'}]);
  await expect(avisoCotizacion(12)).resolves.toEqual({tramites:2,sinBase:1,estimado:10.01});
  expect(prisma.baja.findMany.mock.calls[0][0].where).toMatchObject({empresaId:12,estado:'REGISTRADA',tipo:'TITULAR'});
});
