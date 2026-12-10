const { Router } = require('express');
const asyncHandler = require('../../middleware/async-handler');
const { autenticarApiToken, requireScope } = require('../../middleware/api-token');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const router = Router();

router.get('/whoami', autenticarApiToken, (req, res) => res.json({
  data: { consumidor: req.apiToken.consumidor, tipo: req.apiToken.tipo, empresa: req.apiToken.empresa, scopes: req.apiToken.scopes },
}));

router.get('/catalogo', autenticarApiToken, (req, res) => res.json({
  data: { version: '1.0', recursos: ['empresas', 'derechos', 'catalogos'] },
}));

router.get('/empresas', autenticarApiToken, requireScope('empresas:lectura'), asyncHandler(async (req, res) => {
  const where = req.apiToken.tipo === 'empresa' ? { id: req.apiToken.empresaId } : {};
  const data = await prisma.empresa.findMany({
    where,
    select: { id: true, razonSocial: true, nit: true, estado: true, tipoEmpleador: true },
    take: 200,
  });
  res.json({ data });
}));

router.get('/derechos', autenticarApiToken, requireScope('afiliacion:lectura'), asyncHandler(async (req, res) => {
  const documento = String(req.query.documento ?? '').trim();
  if (!documento) throw new ApiError(400, 'datos_invalidos', 'El parámetro documento es obligatorio');
  if (req.apiToken.tipo === 'empresa' && !req.apiToken.empresaId) {
    throw new ApiError(403, 'empresa_token_sin_empresa', 'El token de empresa ya no está asociado a una empresa vigente');
  }
  const empresaId = req.apiToken.tipo === 'empresa' ? req.apiToken.empresaId : undefined;
  const persona = await prisma.persona.findFirst({
    where: { numeroDocumento: documento },
    include: {
      afiliaciones: {
        where: { estado: 'ACTIVA', ...(empresaId ? { empleadorId: empresaId } : {}) },
        include: { empleador: true },
      },
    },
  });
  res.json({ data: persona ? {
    personaId: persona.id,
    nombre: `${persona.primerApellido} ${persona.nombres}`.trim(),
    vigente: persona.afiliaciones.length > 0,
    empleador: persona.afiliaciones[0]?.empleador?.razonSocial ?? null,
  } : null });
}));

router.get('/catalogos/establecimientos', autenticarApiToken, requireScope('catalogos:lectura'), asyncHandler(async (req, res) => {
  const data = await prisma.establecimiento.findMany({ where: { estado: 'activo' } });
  res.json({ data });
}));

module.exports = router;
