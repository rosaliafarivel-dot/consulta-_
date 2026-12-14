const prisma = require('../../config/prisma-client');
const { listarModulos, listarMenusDeModulo } = require('../modulos/modulos.service');
const { sedes } = require('../../../config/sedes-institucionales.json');
const ApiError = require('../../utils/api-error');

const regionalPorSede = {
  'LP-OFICINA-NACIONAL': 'OFICINA_NACIONAL',
  'LP-HOSP-OBRAJES': 'HOSPITAL_LA_PAZ',
  'LP-REGIONAL-SOPOCACHI': 'LA_PAZ',
  'LP-OFICINA-REGIONAL': 'LA_PAZ',
  'LP-POLICLINICO-EL-ALTO': 'LA_PAZ',
  'CB-REGIONAL': 'COCHABAMBA',
  'SC-REGIONAL': 'SANTA_CRUZ',
  'OR-REGIONAL': 'ORURO',
  'PT-REGIONAL': 'POTOSI',
  'PT-POLICONSULTORIO-UYUNI': 'POTOSI',
  'PT-REGIONAL-TUPIZA': 'TUPIZA',
  'CH-REGIONAL': 'CHUQUISACA',
  'TJ-REGIONAL': 'TARIJA',
  'TJ-OFICINA-YACUIBA': 'TARIJA_YACUIBA',
  'BN-REGIONAL': 'BENI',
  'BN-REGIONAL-RIBERALTA': 'BENI_RIBERALTA',
  'PD-REGIONAL': 'PANDO',
};

async function sesionPersonal(req, res) {
  res.set('Cache-Control', 'private, no-store');
  const { id, rolId, rolCodigo, establecimientoId } = req.usuario;
  const sedeId = req.sedeOperacionId ?? establecimientoId;
  if (!(sedeId > 0)) throw new ApiError(400, 'sede_requerida', 'Seleccione una sucursal de operación en INTEGRA.');
  const [usuario, sede, modulos] = await Promise.all([
    prisma.usuario.findUnique({ where: { id }, select: {
      nombre: true, apellido: true, estado: true, rolId: true, rol: { select: { codigo: true, estado: true } },
    } }),
    prisma.establecimiento.findUnique({ where: { id: sedeId }, select: { nombre: true, estado: true } }),
    listarModulos({ rolId, usuarioId: id }),
  ]);
  const rrhh = modulos.find(m => m.mdl_ruta === '/rrhh');
  if (!rrhh || usuario?.estado !== 'activo' || usuario.rolId !== rolId ||
      usuario.rol.codigo !== rolCodigo || usuario.rol.estado !== 'activo' ||
      !(await listarMenusDeModulo(rrhh.mdl_id, rolId, rolCodigo)).some(m => m.mns_ruta === '/rrhh/control-personal')) {
    throw new ApiError(403, 'sin_acceso_personal', 'Sin acceso a Control de personal.');
  }
  const codigo = sedes.find(s => s.nombre === sede?.nombre)?.codigo;
  const regional = regionalPorSede[codigo];
  if (sede?.estado !== 'activo' || !regional) throw new ApiError(403, 'regional_invalida', 'La sede no tiene una regional de personal habilitada.');
  res.json({ data: { id, rol: rolCodigo, nombre: [usuario.nombre, usuario.apellido].filter(Boolean).join(' '), regional } });
}

module.exports = { sesionPersonal };
