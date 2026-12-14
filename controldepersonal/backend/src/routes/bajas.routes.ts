import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, requireEditable } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';

const router = Router();
const uploadDir = path.join(process.cwd(), 'uploads', 'bajas_medicas');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.pdf';
    cb(null, `baja_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

router.get('/', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const bajas = await prisma.bajaMedica.findMany({
    where: { idRegional },
    include: { empleado: { include: { tipoContrato: true } } },
    orderBy: { fechaInicio: 'desc' },
  });
  res.json(bajas);
});

router.post('/', authenticate, requireEditable, upload.single('archivo'), async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const { idEmpleado, tipoIncapacidad, fechaInicio, fechaFin, dias, nroCertificado, centroMedico, diagnostico } = req.body;

  if (!idEmpleado || !fechaInicio || !fechaFin) {
    res.status(400).json({ error: 'Empleado, fecha inicio y fecha fin son obligatorios.' });
    return;
  }

  const baja = await prisma.bajaMedica.create({
    data: {
      idEmpleado: Number(idEmpleado),
      idRegional,
      tipoIncapacidad: tipoIncapacidad || 'Enfermedad Común',
      fechaInicio: new Date(fechaInicio),
      fechaFin: new Date(fechaFin),
      dias: Number(dias || 1),
      nroCertificado: nroCertificado || null,
      centroMedico: centroMedico || null,
      diagnostico: diagnostico || null,
      rutaArchivo: req.file ? `uploads/bajas_medicas/${req.file.filename}` : null,
      estado: 'Vigente',
      registradoPor: req.user!.id,
    },
    include: { empleado: true },
  });

  await registrarAuditoria(req.user!.id, idRegional, 'CREAR', 'bajas_medicas', `Registró baja médica #${baja.id}`);
  res.status(201).json(baja);
});

router.patch('/:id/estado', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const estado = String(req.body.estado || 'Concluida');
  const baja = await prisma.bajaMedica.update({ where: { id }, data: { estado } });
  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, 'ESTADO_BAJA', 'bajas_medicas', `Baja #${id} → ${estado}`);
  res.json(baja);
});

router.put('/:id', authenticate, requireEditable, upload.single('archivo'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const existente = await prisma.bajaMedica.findUnique({ where: { id } });
  if (!existente) {
    res.status(404).json({ error: 'Baja médica no encontrada' });
    return;
  }
  const { tipoIncapacidad, fechaInicio, fechaFin, dias, nroCertificado, centroMedico, diagnostico, estado } = req.body;
  const baja = await prisma.bajaMedica.update({
    where: { id },
    data: {
      tipoIncapacidad: tipoIncapacidad ?? existente.tipoIncapacidad,
      fechaInicio: fechaInicio ? new Date(fechaInicio) : existente.fechaInicio,
      fechaFin: fechaFin ? new Date(fechaFin) : existente.fechaFin,
      dias: dias !== undefined && dias !== '' ? Number(dias) : existente.dias,
      nroCertificado: nroCertificado !== undefined ? (nroCertificado || null) : existente.nroCertificado,
      centroMedico: centroMedico !== undefined ? (centroMedico || null) : existente.centroMedico,
      diagnostico: diagnostico !== undefined ? (diagnostico || null) : existente.diagnostico,
      estado: estado || existente.estado,
      rutaArchivo: req.file ? `uploads/bajas_medicas/${req.file.filename}` : existente.rutaArchivo,
    },
    include: { empleado: { include: { tipoContrato: true } } },
  });
  const cambioTipo = tipoIncapacidad && tipoIncapacidad !== existente.tipoIncapacidad;
  const detalleAudit = cambioTipo
    ? `Actualizó baja médica #${id} — Cambió tipo de incapacidad: "${existente.tipoIncapacidad}" → "${tipoIncapacidad}"`
    : `Actualizó baja médica #${id}`;
  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, cambioTipo ? 'CAMBIO_TIPO_INCAPACIDAD' : 'EDITAR_BAJA', 'bajas_medicas', detalleAudit);
  res.json(baja);
});

export default router;
