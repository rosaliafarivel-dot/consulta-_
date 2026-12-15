const { Router } = require('express');
const { z } = require('zod/v4');
const asyncHandler = require('../../middleware/async-handler');
const { autenticarCotizaciones } = require('../cotizaciones/acceso-interno');
const accesoPortal = require('../gestion-planillas/acceso-portal');
const gestion = require('../gestion-planillas/gestion.service');
const ApiError = require('../../utils/api-error');
const documentos = require('./documentos.service');
const { alcancePortal } = require('./portal');
const origenesMora = ['COBRANZA_MORA', 'REPORTES_MORA', 'CORTE_MORA', 'CONVENIO_PAGO', 'ORDEN_PAGO_CONVENIO'];

const publica = Router();
const interna = Router();
const portal = Router();
const solicitudes = new Map();
let limpiarEn = 0;

publica.get('/:uuid', asyncHandler(async (req, res) => {
  const ahora = Date.now();
  if (ahora >= limpiarEn) {
    for (const [ip, ventana] of solicitudes) if (ventana.vence <= ahora) solicitudes.delete(ip);
    limpiarEn = ahora + 60000;
  }
  const previa = solicitudes.get(req.ip);
  const ventana = previa && previa.vence > ahora ? previa : { total: 0, vence: ahora + 60000 };
  if (++ventana.total > 60 || (!previa && solicitudes.size >= 10000)) {
    return res.set('Retry-After', '60').status(429).json({ error: { message: 'Espere un minuto antes de consultar nuevamente.' } });
  }
  solicitudes.set(req.ip, ventana);
  res.set('Cache-Control', 'no-store');
  const documento = await documentos.verificar(req.params.uuid);
  if (!documento) throw new ApiError(404, 'documento_no_encontrado', 'Documento no encontrado.');
  res.json({ data: documento });
}));

function consultas(router, alcance, mostrarUsuario = false) {
  router.get('/:uuid/relacionados', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.json({ data: await documentos.consultar(req.params.uuid, await alcance(req), false, mostrarUsuario) });
  }));
  router.get('/:uuid/archivo', asyncHandler(async (req, res) => {
    documentos.enviar(res, await documentos.consultar(req.params.uuid, await alcance(req), true));
  }));
}

interna.use(autenticarCotizaciones);
consultas(interna, async req => {
  const actor = await gestion.actor(req.usuario);
  return ['admin', 'cotizaciones', 'juridica'].includes(actor.rolCodigo)
    ? {} : { expediente: { origen: { notIn: origenesMora } } };
}, true);
interna.patch('/:uuid/anular', asyncHandler(async (req, res) => {
  const actor = await gestion.actor(req.usuario);
  if (!actor.administra) throw new ApiError(403, 'sin_permiso', 'La anulación documental requiere permisos de administración.');
  const entrada = z.object({ motivo: z.string().trim().min(8).max(400) }).strict().safeParse(req.body);
  if (!entrada.success) throw new ApiError(400, 'motivo_invalido', 'Indique un motivo de 8 a 400 caracteres.');
  res.json({ data: await documentos.anular(req.params.uuid, entrada.data.motivo, actor.id) });
}));
portal.use(accesoPortal.autenticarPeticion);
consultas(portal, req => alcancePortal(req.portal.empresaId));

module.exports = { publica, interna, portal };
