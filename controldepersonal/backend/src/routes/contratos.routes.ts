import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, requireEditable } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';

const router = Router();
const uploadDir = path.join(process.cwd(), 'uploads', 'contratos');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.pdf';
    cb(null, `ctr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

router.get('/', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const contratos = await prisma.contrato.findMany({
    where: { idRegional },
    include: {
      empleado: { include: { tipoContrato: true } },
      adendas: { orderBy: { creadoEn: 'desc' } },
    },
    orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }],
  });
  res.json(contratos);
});

function rangoPorVencer(dias: number) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() + dias);
  return { hoy, limite };
}

router.get('/por-vencer/count', authenticate, async (req: AuthRequest, res) => {
  const dias = Number(req.query.dias || 30);
  const { hoy, limite } = rangoPorVencer(dias);
  const total = await prisma.contrato.count({
    where: { idRegional: req.activeRegionalId!, estado: 'Vigente', fechaFin: { gte: hoy, lte: limite } },
  });
  res.json({ total, dias });
});

router.get('/por-vencer', authenticate, async (req: AuthRequest, res) => {
  const dias = Number(req.query.dias || 30);
  const { hoy, limite } = rangoPorVencer(dias);
  const idRegional = req.activeRegionalId!;
  const [porVencer, vencidos] = await Promise.all([
    prisma.contrato.findMany({
      where: { idRegional, estado: 'Vigente', fechaFin: { gte: hoy, lte: limite } },
      include: { empleado: { include: { tipoContrato: true } }, adendas: { orderBy: { creadoEn: 'desc' } } },
      orderBy: { fechaFin: 'asc' },
    }),
    prisma.contrato.findMany({
      where: { idRegional, estado: 'Vigente', fechaFin: { lt: hoy } },
      include: { empleado: { include: { tipoContrato: true } }, adendas: { orderBy: { creadoEn: 'desc' } } },
      orderBy: { fechaFin: 'desc' },
    }),
  ]);
  res.json({ porVencer, vencidos, dias });
});

// Detalle de contratos de un funcionario + documentos subidos desde su File
router.get('/empleado/:idEmpleado', authenticate, async (req: AuthRequest, res) => {
  const idEmpleado = Number(req.params.idEmpleado);
  const [empleado, contratos, expedientes] = await Promise.all([
    prisma.empleado.findUnique({
      where: { id: idEmpleado },
      include: { tipoContrato: true, regional: true },
    }),
    prisma.contrato.findMany({
      where: { idEmpleado },
      include: { adendas: { orderBy: { creadoEn: 'desc' } } },
      orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }],
    }),
    prisma.expedienteContratacion.findMany({
      where: { idEmpleado },
      include: {
        documentos: {
          include: { requisito: true },
          orderBy: { creadoEn: 'desc' },
        },
      },
    }),
  ]);

  if (!empleado) {
    res.status(404).json({ error: 'Empleado no encontrado' });
    return;
  }

  const documentosFile = expedientes.flatMap((ex) => ex.documentos);
  res.json({ empleado, contratos, documentosFile });
});

router.patch('/:id/estado', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const estado = String(req.body?.estado || '');
  if (!['Vigente', 'Concluido', 'Rescindido', 'Anulado'].includes(estado)) {
    res.status(400).json({ error: 'Estado inválido' });
    return;
  }
  const contrato = await prisma.contrato.update({ where: { id }, data: { estado } });
  await registrarAuditoria(req.user!.id, req.activeRegionalId!, 'ESTADO_CONTRATO', 'contratos', `Contrato ${contrato.nContrato || id} → ${estado}`);
  res.json(contrato);
});

router.post('/', authenticate, requireEditable, upload.single('archivo'), async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const { idEmpleado, nContrato, cargo, monto, fechaInicio, fechaFin, observaciones, tipoContratoNombre } = req.body;

  if (!idEmpleado || !fechaInicio) {
    res.status(400).json({ error: 'Empleado y fecha de inicio son obligatorios.' });
    return;
  }

  const emp = await prisma.empleado.findUnique({ where: { id: Number(idEmpleado) }, include: { tipoContrato: true } });
  const modTxt = `${tipoContratoNombre || emp?.tipoContrato?.nombre || ''}`.toUpperCase();
  const esItem = modTxt.includes('ITEM') || modTxt.includes('ÍTEM') || modTxt.includes('PLANTA');
  const esLaboral = modTxt.includes('LABORAL') || modTxt.includes('EVENTUAL');

  const inicioDate = new Date(fechaInicio);
  let finDate: Date | null = null;
  if (!esItem) {
    if (fechaFin) {
      finDate = new Date(fechaFin);
    } else if (esLaboral) {
      finDate = new Date(`${inicioDate.getUTCFullYear()}-12-31T00:00:00Z`);
    }
  }

  const contrato = await prisma.contrato.create({
    data: {
      idEmpleado: Number(idEmpleado),
      idRegional,
      nContrato: nContrato || null,
      cargo: cargo ? String(cargo).trim().toUpperCase() : null,
      monto: monto ? Number(monto) : 0,
      fechaInicio: inicioDate,
      fechaFin: finDate,
      archivoRuta: req.file ? `uploads/contratos/${req.file.filename}` : null,
      estado: 'Vigente',
      observaciones: observaciones || null,
    },
    include: { empleado: { include: { tipoContrato: true } }, adendas: true },
  });

  await registrarAuditoria(req.user!.id, idRegional, 'CREAR', 'contratos', `Registró contrato ${contrato.nContrato || contrato.id}`);
  res.status(201).json(contrato);
});

router.put('/:id', authenticate, requireEditable, upload.single('archivo'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const existente = await prisma.contrato.findUnique({ where: { id } });
  if (!existente) {
    res.status(404).json({ error: 'Contrato no encontrado' });
    return;
  }

  const { nContrato, cargo, monto, fechaInicio, fechaFin, estado, observaciones } = req.body;
  const actualizado = await prisma.contrato.update({
    where: { id },
    data: {
      nContrato: nContrato !== undefined ? (nContrato || null) : existente.nContrato,
      cargo: cargo !== undefined ? (cargo ? String(cargo).trim().toUpperCase() : null) : existente.cargo,
      monto: monto !== undefined && monto !== '' ? Number(monto) : existente.monto,
      fechaInicio: fechaInicio ? new Date(fechaInicio) : existente.fechaInicio,
      fechaFin: fechaFin !== undefined ? (fechaFin ? new Date(fechaFin) : null) : existente.fechaFin,
      estado: estado || existente.estado,
      observaciones: observaciones !== undefined ? (observaciones || null) : existente.observaciones,
      archivoRuta: req.file ? `uploads/contratos/${req.file.filename}` : existente.archivoRuta,
    },
    include: { empleado: { include: { tipoContrato: true } }, adendas: true },
  });

  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, 'EDITAR', 'contratos', `Editó contrato ${actualizado.nContrato || id}`);
  res.json(actualizado);
});

// Renovación anual de contrato LABORAL (marca el anterior como Concluido y crea el nuevo hasta 31/12)
router.post('/:id/renovar', authenticate, requireEditable, upload.single('archivo'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const anterior = await prisma.contrato.findUnique({
    where: { id },
    include: { empleado: { include: { tipoContrato: true } } },
  });
  if (!anterior) {
    res.status(404).json({ error: 'Contrato no encontrado.' });
    return;
  }

  const modTxt = (anterior.empleado?.tipoContrato?.nombre || '').toUpperCase();
  if (modTxt.includes('ITEM') || modTxt.includes('ÍTEM') || modTxt.includes('PLANTA')) {
    res.status(400).json({ error: 'Los contratos por ÍTEM son indefinidos y no requieren renovación anual.' });
    return;
  }

  const { nContrato, cargo, monto, fechaInicio, fechaFin, observaciones } = req.body;
  const anioBase = anterior.fechaFin ? anterior.fechaFin.getUTCFullYear() + 1 : new Date().getUTCFullYear();
  const inicioDate = fechaInicio ? new Date(fechaInicio) : new Date(`${anioBase}-01-01T00:00:00Z`);
  const finDate = fechaFin ? new Date(fechaFin) : new Date(`${inicioDate.getUTCFullYear()}-12-31T00:00:00Z`);

  const nuevo = await prisma.$transaction(async (tx) => {
    await tx.contrato.update({
      where: { id: anterior.id },
      data: { estado: 'Concluido' },
    });

    return tx.contrato.create({
      data: {
        idEmpleado: anterior.idEmpleado,
        idRegional: anterior.idRegional,
        nContrato: nContrato ? String(nContrato).trim() : null,
        cargo: cargo ? String(cargo).trim().toUpperCase() : anterior.cargo,
        monto: monto !== undefined && monto !== '' ? Number(monto) : anterior.monto,
        fechaInicio: inicioDate,
        fechaFin: finDate,
        archivoRuta: req.file ? `uploads/contratos/${req.file.filename}` : null,
        estado: 'Vigente',
        observaciones: observaciones ? String(observaciones).trim() : `Renovación del contrato ${anterior.nContrato || '#' + anterior.id}`,
      },
      include: { empleado: { include: { tipoContrato: true } }, adendas: true },
    });
  });

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? anterior.idRegional,
    'RENOVAR_CONTRATO',
    'contratos',
    `Renovó contrato ${anterior.nContrato || anterior.id} → ${nuevo.nContrato || nuevo.id} (${inicioDate.toISOString().slice(0, 10)} al ${finDate.toISOString().slice(0, 10)})`
  );
  res.status(201).json(nuevo);
});

router.post('/:id/adendas', authenticate, requireEditable, upload.single('archivo'), async (req: AuthRequest, res) => {
  const idContrato = Number(req.params.id);
  const idRegional = req.activeRegionalId!;
  const { nroAdenda, fechaInicioAmpliada, fechaFinAmpliada, montoAjustado, objetoAdenda } = req.body;

  const contrato = await prisma.contrato.findUnique({
    where: { id: idContrato },
    include: {
      empleado: { include: { tipoContrato: true } },
      adendas: { where: { estado: 'Vigente' }, select: { id: true } },
    },
  });
  if (!contrato) {
    res.status(404).json({ error: 'Contrato no encontrado' });
    return;
  }
  const esConsultor = (contrato.empleado?.tipoContrato?.nombre || '').toUpperCase().includes('CONSULTOR');
  const esItem = (contrato.empleado?.tipoContrato?.nombre || '').toUpperCase().includes('ITEM') ||
                 (contrato.empleado?.tipoContrato?.nombre || '').toUpperCase().includes('ÍTEM');
  if (!esConsultor && !esItem && !contrato.fechaFin) {
    res.status(400).json({ error: 'Los contratos laborales indefinidos no requieren renovación ni adenda de plazo.' });
    return;
  }
  if (esConsultor && contrato.adendas.length >= 2) {
    res.status(400).json({ error: 'Un contrato de consultoría admite como máximo 2 contratos modificatorios vigentes.' });
    return;
  }
  if (!fechaInicioAmpliada || !fechaFinAmpliada) {
    res.status(400).json({ error: 'Las fechas de inicio y fin ampliadas son obligatorias.' });
    return;
  }
  if (!esConsultor && !esItem) {
    const iniDate = new Date(fechaInicioAmpliada);
    const finDate = new Date(fechaFinAmpliada);
    if (finDate.getUTCFullYear() !== iniDate.getUTCFullYear()) {
      res.status(400).json({
        error: `En modalidad Laboral, la fecha fin ampliada solo puede llegar hasta el 31/12/${iniDate.getUTCFullYear()}. Para la siguiente gestión debe renovarse hasta el 31/12 del año siguiente.`,
      });
      return;
    }
  }

  const adenda = await prisma.adendaContrato.create({
    data: {
      idContrato,
      idEmpleado: contrato.idEmpleado,
      idRegional,
      nroAdenda: nroAdenda || `AD-${Date.now().toString().slice(-4)}`,
      fechaInicioAmpliada: new Date(fechaInicioAmpliada),
      fechaFinAmpliada: new Date(fechaFinAmpliada),
      montoAjustado: montoAjustado ? Number(montoAjustado) : null,
      objetoAdenda: objetoAdenda || 'Ampliación de plazo contractual',
      rutaArchivo: req.file ? `uploads/contratos/${req.file.filename}` : null,
      estado: 'Vigente',
      creadoPor: req.user!.id,
    },
  });

  await prisma.contrato.update({
    where: { id: idContrato },
    data: { fechaFin: new Date(fechaFinAmpliada) },
  });

  await registrarAuditoria(req.user!.id, idRegional, 'CREAR_ADENDA', 'adendas_contrato', `Registró adenda ${adenda.nroAdenda}`);
  res.status(201).json(adenda);
});

export default router;
