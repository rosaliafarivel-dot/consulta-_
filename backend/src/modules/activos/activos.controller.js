const asyncHandler = require('../../middleware/async-handler');
const service = require('./activos.service');

const ctx = (req) => ({ usuarioId: req.usuario?.id, usuario: req.usuario });

// ── Catálogos ────────────────────────────────────────────────────────
const catalogo = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerCatalogo({ usuario: req.usuario }) });
});

const listarCatalogo = (nombre) =>
  asyncHandler(async (req, res) => {
    res.json({ data: await service.listarCatalogo(nombre, { usuario: req.usuario }) });
  });

const crearCatalogo = (nombre) =>
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.crearCatalogo(nombre, req.body || {}) });
  });

const actualizarCatalogo = (nombre) =>
  asyncHandler(async (req, res) => {
    if (nombre === 'zonas') await service.exigirZonaPermitida(req.params.id, req.usuario);
    res.json({ data: await service.actualizarCatalogo(nombre, req.params.id, req.body || {}) });
  });

const eliminarCatalogo = (nombre) =>
  asyncHandler(async (req, res) => {
    if (nombre === 'zonas') await service.exigirZonaPermitida(req.params.id, req.usuario);
    await service.eliminarCatalogo(nombre, req.params.id);
    res.status(204).send();
  });

// ── Custodios ────────────────────────────────────────────────────────
const listarCustodios = asyncHandler(async (req, res) => {
  const { q, areaId, incluirInactivos } = req.query;
  res.json({ data: await service.listarCustodios({ q, areaId, incluirInactivos: incluirInactivos === '1' }) });
});

const crearCustodio = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crearCustodio(req.body || {}) });
});

const actualizarCustodio = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizarCustodio(req.params.id, req.body || {}) });
});

const eliminarCustodio = asyncHandler(async (req, res) => {
  res.json({ data: await service.eliminarCustodio(req.params.id) });
});

// ── Activos ──────────────────────────────────────────────────────────
const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar(req.query, { usuario: req.usuario }) });
});

const misActivos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarMisActivos(req.usuario.id, req.query, req.usuario) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id, ctx(req)) });
});

const crear = asyncHandler(async (req, res) => {
  await service.exigirZonaPermitida(req.body?.zonaId, req.usuario);
  res.status(201).json({ data: await service.crear(req.body || {}, ctx(req)) });
});

const actualizar = asyncHandler(async (req, res) => {
  await service.exigirZonaPermitida(req.body?.zonaId, req.usuario);
  res.json({ data: await service.actualizar(req.params.id, req.body || {}) });
});

const eliminar = asyncHandler(async (req, res) => {
  await service.eliminar(req.params.id);
  res.status(204).send();
});

const asignar = asyncHandler(async (req, res) => {
  res.json({ data: await service.asignar(req.params.id, req.body || {}, ctx(req)) });
});

const devolver = asyncHandler(async (req, res) => {
  res.json({ data: await service.devolver(req.params.id, req.body || {}, ctx(req)) });
});

const asignarMultiple = asyncHandler(async (req, res) => {
  res.json({ data: await service.asignarMultiple(req.body || {}, ctx(req)) });
});

const registrarSalida = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.registrarSalida(req.params.id, req.body || {}, ctx(req)) });
});

const registrarRetorno = asyncHandler(async (req, res) => {
  res.json({ data: await service.registrarRetorno(req.params.salidaId) });
});

const listarSalidas = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarSalidas(req.query, { usuario: req.usuario }) });
});

const darDeBaja = asyncHandler(async (req, res) => {
  res.json({ data: await service.darDeBaja(req.params.id, req.body || {}) });
});

// ── Fotos ────────────────────────────────────────────────────────────
const listarFotos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarFotos(req.params.id, ctx(req)) });
});

const subirFoto = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.subirFoto(req.params.id, req.file, ctx(req)) });
});

const verFoto = asyncHandler(async (req, res) => {
  const { rutaAbsoluta, mime } = await service.obtenerFoto(req.params.fotoId, ctx(req));
  res.type(mime).sendFile(rutaAbsoluta);
});

const eliminarFoto = asyncHandler(async (req, res) => {
  await service.eliminarFoto(req.params.fotoId);
  res.status(204).send();
});

// ── Reportes ─────────────────────────────────────────────────────────
const resumen = asyncHandler(async (req, res) => {
  res.json({ data: await service.resumen({ usuario: req.usuario }) });
});

const reportePorArea = asyncHandler(async (req, res) => {
  res.json({ data: await service.reportePorArea({ usuario: req.usuario }) });
});

// ── Zonas: comprobación previa por ruta ──────────────────────────────
// Un usuario con zonas asignadas sólo opera sobre activos de ellas. Va antes del resto de la ruta
// (incluida la subida de archivos) para no hacer nada —ni guardar una foto— si no corresponde.
const zonaDelActivo = asyncHandler(async (req, res, next) => {
  await service.exigirZonaDeActivo(req.params.id, req.usuario);
  next();
});

const zonaDeLaSalida = asyncHandler(async (req, res, next) => {
  await service.exigirZonaDeSalida(req.params.salidaId, req.usuario);
  next();
});

const zonaDeLaFoto = asyncHandler(async (req, res, next) => {
  await service.exigirZonaDeFoto(req.params.fotoId, req.usuario);
  next();
});

module.exports = {
  zonaDelActivo,
  zonaDeLaSalida,
  zonaDeLaFoto,
  catalogo,
  listarCatalogo,
  crearCatalogo,
  actualizarCatalogo,
  eliminarCatalogo,
  listarCustodios,
  crearCustodio,
  actualizarCustodio,
  eliminarCustodio,
  listar,
  misActivos,
  obtener,
  crear,
  actualizar,
  eliminar,
  asignar,
  asignarMultiple,
  devolver,
  registrarSalida,
  registrarRetorno,
  listarSalidas,
  darDeBaja,
  listarFotos,
  subirFoto,
  verFoto,
  eliminarFoto,
  resumen,
  reportePorArea,
};
