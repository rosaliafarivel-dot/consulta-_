import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, requireEditable } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';
import { calcularBienesRentasResumen } from '../utils/bienes-rentas';

const router = Router();
const uploadDir = path.join(process.cwd(), 'uploads', 'file');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.pdf';
    cb(null, `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

router.get('/catalogos', authenticate, async (_req, res) => {
  const [modalidades, categorias, requisitos] = await Promise.all([
    prisma.fileModalidad.findMany({ orderBy: { id: 'asc' } }),
    prisma.fileCategoria.findMany({ orderBy: { orden: 'asc' } }),
    prisma.fileRequisito.findMany({ where: { activo: true }, orderBy: [{ idCategoria: 'asc' }, { orden: 'asc' }] }),
  ]);
  res.json({ modalidades, categorias, requisitos });
});

router.get('/expedientes', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const idModalidad = req.query.idModalidad ? Number(req.query.idModalidad) : undefined;
  const where: any = { idRegional };
  if (idModalidad) where.idModalidad = idModalidad;

  const expedientes = await prisma.expedienteContratacion.findMany({
    where,
    include: {
      empleado: { include: { tipoContrato: true } },
      modalidad: true,
      documentos: { include: { requisito: true }, orderBy: { creadoEn: 'desc' } },
    },
    orderBy: { creadoEn: 'desc' },
  });
  res.json(expedientes);
});

router.get('/personal/:idModalidad', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const idModalidad = Number(req.params.idModalidad);
  const modalidad = await prisma.fileModalidad.findUnique({ where: { id: idModalidad } });
  const idTipoContrato = modalidad?.idTipoContrato ?? idModalidad;

  const empleados = await prisma.empleado.findMany({
    where: { idRegional, idTipoContrato },
    include: {
      tipoContrato: true,
      expedientes: {
        orderBy: { id: 'desc' },
        take: 1,
        include: {
          modalidad: true,
          documentos: { include: { requisito: true }, orderBy: { creadoEn: 'desc' } },
        },
      },
    },
    orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
  });

  res.json(empleados);
});

router.post('/abrir', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const idEmpleado = Number(req.body.idEmpleado);
  const idModalidad = Number(req.body.idModalidad);

  if (!idEmpleado || !idModalidad) {
    res.status(400).json({ error: 'Empleado y modalidad son obligatorios.' });
    return;
  }

  let expediente = await prisma.expedienteContratacion.findFirst({
    where: { idEmpleado },
    orderBy: { id: 'desc' },
    include: {
      empleado: { include: { tipoContrato: true, bienesRentas: true } },
      modalidad: true,
      documentos: { include: { requisito: true }, orderBy: { creadoEn: 'desc' } },
    },
  });

  if (!expediente) {
    expediente = await prisma.expedienteContratacion.create({
      data: {
        idEmpleado,
        idModalidad,
        idRegional,
        codigo: `EXP-${new Date().getFullYear()}-${idEmpleado}`,
        estado: 'En Proceso',
      },
      include: {
        empleado: { include: { tipoContrato: true, bienesRentas: true } },
        modalidad: true,
        documentos: { include: { requisito: true }, orderBy: { creadoEn: 'desc' } },
      },
    });
    await registrarAuditoria(req.user!.id, idRegional, 'CREAR', 'expedientes_contratacion', `Creó expediente automático ${expediente.codigo}`);
  }

  const userIds = Array.from(new Set(expediente.documentos.map((d) => d.subidoPor).filter(Boolean))) as number[];
  const usuarios = userIds.length
    ? await prisma.usuario.findMany({ where: { id: { in: userIds } }, include: { regional: true } })
    : [];
  const uMap = new Map(
    usuarios.map((u) => [
      u.id,
      u.nombreCompleto === 'Administrador Principal' && u.regional?.nombre
        ? `Administrador ${u.regional.nombre}`
        : u.nombreCompleto,
    ])
  );

  const bienesRentasResumen = calcularBienesRentasResumen(expediente.empleado, expediente.empleado.bienesRentas, expediente.documentos);
  res.json({
    ...expediente,
    bienesRentasResumen,
    documentos: expediente.documentos.map((d) => ({
      ...d,
      subidoPorNombre: d.subidoPor ? uMap.get(d.subidoPor) || 'Recursos Humanos' : 'Recursos Humanos',
    })),
  });
});

router.post('/expedientes', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const { idEmpleado, idModalidad, codigo, observaciones } = req.body;

  if (!idEmpleado || !idModalidad) {
    res.status(400).json({ error: 'Empleado y modalidad son obligatorios.' });
    return;
  }

  const expediente = await prisma.expedienteContratacion.create({
    data: {
      idEmpleado: Number(idEmpleado),
      idModalidad: Number(idModalidad),
      idRegional,
      codigo: codigo || `EXP-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
      estado: 'En Proceso',
      observaciones: observaciones || null,
    },
    include: { empleado: true, modalidad: true, documentos: true },
  });

  await registrarAuditoria(req.user!.id, idRegional, 'CREAR', 'expedientes_contratacion', `Creó expediente ${expediente.codigo}`);
  res.status(201).json(expediente);
});

router.post('/expedientes/:id/documentos', authenticate, requireEditable, upload.single('archivo'), async (req: AuthRequest, res) => {
  const idExpediente = Number(req.params.id);
  const idRequisito = Number(req.body.idRequisito);

  if (!req.file || !idRequisito) {
    res.status(400).json({ error: 'Archivo y requisito son obligatorios.' });
    return;
  }

  const fechaEmision = req.body.fechaEmision ? String(req.body.fechaEmision).trim() : '';
  const fechaVencimiento = req.body.fechaVencimiento ? String(req.body.fechaVencimiento).trim() : '';
  const obsTexto = req.body.observacion ? String(req.body.observacion).trim() : '';
  const partesObs: string[] = [];
  if (fechaEmision) partesObs.push(`Emisión: ${fechaEmision}`);
  if (fechaVencimiento) partesObs.push(`Vencimiento: ${fechaVencimiento}`);
  if (obsTexto) partesObs.push(obsTexto);

  const existente = await prisma.fileDocumento.findFirst({
    where: { idExpediente, idRequisito },
    orderBy: { creadoEn: 'desc' },
  });

  const doc = await prisma.fileDocumento.create({
    data: {
      idExpediente,
      idRequisito,
      nombreArchivo: req.file.originalname,
      rutaArchivo: `uploads/file/${req.file.filename}`,
      estado: 'Aprobado',
      observacion: partesObs.length ? partesObs.join(' | ') : null,
      subidoPor: req.user!.id,
      revisadoPor: req.user!.id,
    },
    include: { requisito: true, expediente: true },
  });

  // Si el documento subido es Declaración Jurada de Bienes y Rentas, actualizar automáticamente su registro para iniciar vigencia (+10 años Salud / +1 año Admin)
  if ((doc.requisito?.nombre || '').toLowerCase().includes('bienes y rentas') && doc.expediente?.idEmpleado) {
    const hoy = new Date();
    const anio = hoy.getUTCFullYear();
    const existente = await prisma.bienesRentasCumpleanos.findFirst({
      where: { idEmpleado: doc.expediente.idEmpleado, anio },
    });
    if (existente) {
      await prisma.bienesRentasCumpleanos.update({
        where: { id: existente.id },
        data: { fechaPresentacion: hoy, rutaArchivo: doc.rutaArchivo, estado: 'Presentada' },
      });
    } else {
      await prisma.bienesRentasCumpleanos.create({
        data: {
          idEmpleado: doc.expediente.idEmpleado,
          idRegional: doc.expediente.idRegional ?? req.activeRegionalId ?? null,
          anio,
          fechaPresentacion: hoy,
          rutaArchivo: doc.rutaArchivo,
          estado: 'Presentada',
        },
      });
    }
  }

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    existente ? 'ACTUALIZAR_DOCUMENTO' : 'SUBIR_DOCUMENTO',
    'file_documentos',
    existente
      ? `Actualizó ${doc.requisito?.nombre || 'documento'} con ${doc.nombreArchivo} (versión previa ID ${existente.id} conservada)`
      : `Subió ${doc.nombreArchivo}`
  );
  res.status(201).json(doc);
});

router.patch('/documentos/:id/estado', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { estado, observacion } = req.body;
  const doc = await prisma.fileDocumento.update({
    where: { id },
    data: {
      estado: estado || 'Aprobado',
      observacion: observacion ?? null,
      revisadoPor: req.user!.id,
    },
    include: { requisito: true },
  });
  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, 'REVISAR_DOCUMENTO', 'file_documentos', `Documento ID ${id} → ${doc.estado}`);
  res.json(doc);
});

router.delete('/documentos/:id', authenticate, requireEditable, async (_req: AuthRequest, res) => {
  res.status(403).json({ error: 'No está permitido eliminar documentación del File. Solo se permite actualizar.' });
});

router.post('/requisitos', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const { idModalidad, idCategoria, nombre, descripcion, obligatorio } = req.body;
  if (!idModalidad || !idCategoria || !nombre?.trim()) {
    res.status(400).json({ error: 'Modalidad, categoría y nombre del documento son obligatorios.' });
    return;
  }

  const ultimo = await prisma.fileRequisito.findFirst({
    where: { idModalidad: Number(idModalidad), idCategoria: Number(idCategoria) },
    orderBy: { orden: 'desc' },
  });

  const reqNuevo = await prisma.fileRequisito.create({
    data: {
      idModalidad: Number(idModalidad),
      idCategoria: Number(idCategoria),
      nombre: String(nombre).trim(),
      descripcion: descripcion ? String(descripcion).trim() : null,
      obligatorio: obligatorio !== false,
      orden: (ultimo?.orden || 0) + 1,
      activo: true,
    },
  });

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    'CREAR_REQUISITO',
    'file_requisitos',
    `Añadió requisito "${reqNuevo.nombre}" (modalidad ${idModalidad})`
  );
  res.status(201).json(reqNuevo);
});

router.delete('/requisitos/:id', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const retirado = await prisma.fileRequisito.update({
    where: { id },
    data: { activo: false },
  });
  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    'RETIRAR_REQUISITO',
    'file_requisitos',
    `Retiró requisito "${retirado.nombre}" (los archivos subidos se conservan)`
  );
  res.json({ ok: true });
});

export default router;
