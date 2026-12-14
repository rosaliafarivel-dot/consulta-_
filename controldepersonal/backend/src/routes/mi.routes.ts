import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';

/**
 * Portal personal (autoservicio): Mi File Personal, Mis vacaciones y Mis bajas médicas.
 * Siempre trabaja sobre el empleado vinculado al usuario autenticado.
 */
const router = Router();

const vacDir = path.join(process.cwd(), 'uploads', 'vacaciones');
fs.mkdirSync(vacDir, { recursive: true });
const uploadVac = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, vacDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.pdf';
      cb(null, `vac_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const bajaDir = path.join(process.cwd(), 'uploads', 'bajas_medicas');
fs.mkdirSync(bajaDir, { recursive: true });
const uploadBaja = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, bajaDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.pdf';
      cb(null, `baja_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const fileDir = path.join(process.cwd(), 'uploads', 'file');
fs.mkdirSync(fileDir, { recursive: true });
const uploadFileDoc = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, fileDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.pdf';
      cb(null, `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
});

async function empleadoDelUsuario(req: AuthRequest, res: Response) {
  const usuario = await prisma.usuario.findUnique({ where: { id: req.user!.id } });
  if (!usuario?.idEmpleado) {
    res.status(404).json({ error: 'Su usuario no está vinculado a un registro de personal.' });
    return null;
  }
  return prisma.empleado.findUnique({
    where: { id: usuario.idEmpleado },
    include: { regional: true, tipoContrato: true },
  });
}

// Resumen para armar el menú (¿tiene empleado?, ¿tiene días asignados?, modalidad)
router.get('/resumen', authenticate, async (req: AuthRequest, res) => {
  const usuario = await prisma.usuario.findUnique({
    where: { id: req.user!.id },
    include: { empleado: { include: { tipoContrato: true } } },
  });
  const emp = usuario?.empleado;
  let tieneDiasAsignados = false;
  if (emp) {
    const saldo =
      (await prisma.saldoVacacion.findUnique({ where: { idEmpleado_anio: { idEmpleado: emp.id, anio: new Date().getFullYear() } } })) ||
      (await prisma.saldoVacacion.findFirst({ where: { idEmpleado: emp.id }, orderBy: { anio: 'desc' } }));
    tieneDiasAsignados = !!saldo && Number(saldo.diasAsignados) > 0;
  }
  const modContrato = (emp?.tipoContrato?.nombre || '').toUpperCase();
  const modalidadLabel = modContrato.includes('CONSULTOR')
    ? 'CONSULTOR'
    : modContrato.includes('LABORAL') || modContrato.includes('EVENTUAL')
      ? 'LABORAL'
      : modContrato
        ? 'PERSONAL POR ÍTEM'
        : (emp?.tipoPersonal || 'PERSONAL POR ÍTEM').toUpperCase();
  res.json({
    tieneEmpleado: !!emp,
    tieneDiasAsignados,
    modalidad: modalidadLabel,
    tipoPersonal: emp?.tipoPersonal || '',
    esConsultor: modContrato.includes('CONSULTOR'),
  });
});

router.get('/file', authenticate, async (req: AuthRequest, res) => {
  const emp = await empleadoDelUsuario(req, res);
  if (!emp) return;
  const [contratos, expedientes, documentos, categorias] = await Promise.all([
    prisma.contrato.findMany({
      where: { idEmpleado: emp.id },
      include: { adendas: { orderBy: { creadoEn: 'desc' } } },
      orderBy: { fechaInicio: 'desc' },
    }),
    prisma.expedienteContratacion.findMany({
      where: { idEmpleado: emp.id },
      include: {
        modalidad: {
          include: {
            requisitos: {
              where: { activo: true },
              include: { categoria: true },
              orderBy: [{ idCategoria: 'asc' }, { orden: 'asc' }],
            },
          },
        },
        documentos: { orderBy: { creadoEn: 'desc' } },
      },
      orderBy: { creadoEn: 'desc' },
    }),
    prisma.documento.findMany({ where: { idEmpleado: emp.id }, include: { tipoDocumento: true }, orderBy: { creadoEn: 'desc' } }),
    prisma.fileCategoria.findMany({ orderBy: { orden: 'asc' } }),
  ]);

  const userIds = Array.from(
    new Set(expedientes.flatMap((ex) => ex.documentos.map((d) => d.subidoPor)).filter(Boolean))
  ) as number[];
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

  const expedientesEnriq = expedientes.map((ex) => ({
    ...ex,
    documentos: ex.documentos.map((doc) => ({
      ...doc,
      subidoPorNombre: doc.subidoPor ? uMap.get(doc.subidoPor) || 'Recursos Humanos' : 'Recursos Humanos',
    })),
  }));

  res.json({ empleado: emp, contratos, expedientes: expedientesEnriq, documentos, categorias });
});

// Subida de documento en Mi File Personal por el propio funcionario (con declaración de responsabilidad y regla CENVI)
router.post('/file/documentos', authenticate, uploadFileDoc.single('archivo'), async (req: AuthRequest, res) => {
  const emp = await empleadoDelUsuario(req, res);
  if (!emp) return;

  const idExpediente = Number(req.body.idExpediente);
  const idRequisito = Number(req.body.idRequisito);
  const aceptoResponsabilidad = String(req.body.aceptoResponsabilidad || '').toLowerCase() === 'true';

  if (!aceptoResponsabilidad) {
    res.status(400).json({ error: 'Debe aceptar que la documentación que sube es bajo su responsabilidad.' });
    return;
  }
  if (!req.file || !idExpediente || !idRequisito) {
    res.status(400).json({ error: 'Archivo, expediente y requisito son obligatorios.' });
    return;
  }

  const expediente = await prisma.expedienteContratacion.findFirst({
    where: { id: idExpediente, idEmpleado: emp.id },
  });
  if (!expediente) {
    res.status(403).json({ error: 'El expediente no corresponde al funcionario autenticado.' });
    return;
  }

  const requisito = await prisma.fileRequisito.findUnique({ where: { id: idRequisito } });
  if (!requisito) {
    res.status(404).json({ error: 'Requisito no encontrado.' });
    return;
  }

  const nombreReqUpper = (requisito.nombre || '').toUpperCase();
  const existente = await prisma.fileDocumento.findFirst({
    where: { idExpediente, idRequisito },
    orderBy: { creadoEn: 'desc' },
  });

  const fechaEmision = req.body.fechaEmision ? String(req.body.fechaEmision).trim() : '';
  const fechaVencimiento = req.body.fechaVencimiento ? String(req.body.fechaVencimiento).trim() : '';
  const obsTexto = req.body.observacion ? String(req.body.observacion).trim() : '';
  const partesObs: string[] = ['Subido por el funcionario bajo su responsabilidad'];
  if (fechaEmision) partesObs.push(`Emisión: ${fechaEmision}`);
  if (fechaVencimiento) partesObs.push(`Vencimiento: ${fechaVencimiento}`);
  if (obsTexto) partesObs.push(obsTexto);

  const doc = await prisma.fileDocumento.create({
    data: {
      idExpediente,
      idRequisito,
      nombreArchivo: req.file.originalname,
      rutaArchivo: `uploads/file/${req.file.filename}`,
      estado: 'Aprobado',
      observacion: partesObs.join(' | '),
      subidoPor: req.user!.id,
      revisadoPor: null,
    },
    include: { requisito: true },
  });

  if ((doc.requisito?.nombre || '').toLowerCase().includes('bienes y rentas')) {
    const hoy = new Date();
    const anio = hoy.getUTCFullYear();
    const brExist = await prisma.bienesRentasCumpleanos.findFirst({
      where: { idEmpleado: emp.id, anio },
    });
    if (brExist) {
      await prisma.bienesRentasCumpleanos.update({
        where: { id: brExist.id },
        data: { fechaPresentacion: hoy, rutaArchivo: doc.rutaArchivo, estado: 'Presentada' },
      });
    } else {
      await prisma.bienesRentasCumpleanos.create({
        data: {
          idEmpleado: emp.id,
          idRegional: emp.idRegional ?? req.activeRegionalId ?? null,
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
    existente && existente.estado !== 'Anulado' ? 'ACTUALIZAR_DOCUMENTO_FUNCIONARIO' : 'SUBIR_DOCUMENTO_FUNCIONARIO',
    'file_documentos',
    `Funcionario ${existente && existente.estado !== 'Anulado' ? 'actualizó' : 'subió'} ${requisito.nombre} (${doc.nombreArchivo}) bajo su responsabilidad`
  );

  res.status(201).json(doc);
});

// Anular documento propio (no elimina el registro, lo marca como Anulado para que RRHH lo vea y el funcionario pueda subir otro)
router.patch('/file/documentos/:id/anular', authenticate, async (req: AuthRequest, res) => {
  const emp = await empleadoDelUsuario(req, res);
  if (!emp) return;

  const id = Number(req.params.id);
  const doc = await prisma.fileDocumento.findUnique({
    where: { id },
    include: { expediente: true, requisito: true },
  });
  if (!doc || doc.expediente?.idEmpleado !== emp.id) {
    res.status(404).json({ error: 'Documento no encontrado en su expediente.' });
    return;
  }
  if (doc.estado === 'Anulado') {
    res.status(400).json({ error: 'El documento ya se encuentra anulado.' });
    return;
  }

  const obsBase = doc.observacion ? `${doc.observacion} | ` : '';
  const actualizado = await prisma.fileDocumento.update({
    where: { id },
    data: {
      estado: 'Anulado',
      observacion: `${obsBase}Anulado por el funcionario (${new Date().toLocaleDateString('es-BO')})`,
    },
  });

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    'ANULAR_DOCUMENTO_FUNCIONARIO',
    'file_documentos',
    `Funcionario anuló ${doc.requisito?.nombre || 'documento'} (${doc.nombreArchivo})`
  );

  res.json(actualizado);
});

router.get('/vacaciones', authenticate, async (req: AuthRequest, res) => {
  const emp = await empleadoDelUsuario(req, res);
  if (!emp) return;
  const [solicitudes, saldos, tiposPermiso] = await Promise.all([
    prisma.vacacion.findMany({ where: { idEmpleado: emp.id }, include: { tipoPermiso: true }, orderBy: { creadoEn: 'desc' } }),
    prisma.saldoVacacion.findMany({ where: { idEmpleado: emp.id }, orderBy: { anio: 'asc' } }),
    prisma.tipoPermiso.findMany({ where: { activo: true }, orderBy: { id: 'asc' } }),
  ]);

  let antiguedadAnios = 0;
  if (emp.fechaIngreso) {
    const diffMs = Date.now() - new Date(emp.fechaIngreso).getTime();
    if (diffMs > 0) antiguedadAnios = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25));
  }

  const anioActual = new Date().getFullYear();
  let totalAsignados = 0;
  let totalUsados = 0;
  for (const s of saldos) {
    const esAnulada =
      (s.estadoGestion || '').toLowerCase().includes('anulad') ||
      Number(s.diasAnulados || 0) > 0 ||
      s.anio <= anioActual - 2;
    if (!esAnulada) {
      totalAsignados += Number(s.diasAsignados || 0);
      totalUsados += Number(s.diasUsados || 0);
    }
  }
  const disponibleTotal = Math.max(0, Math.round((totalAsignados - totalUsados) * 10) / 10);

  res.json({
    empleado: emp,
    antiguedadAnios,
    totalAsignados,
    totalUsados,
    disponibleTotal,
    solicitudes,
    saldos,
    tiposPermiso,
  });
});

router.post('/vacaciones', authenticate, uploadVac.single('archivo'), async (req: AuthRequest, res) => {
  const emp = await empleadoDelUsuario(req, res);
  if (!emp) return;

  const { idTipoPermiso, tipoSolicitud, fechaInicio, fechaFin, diasSolicitados, motivo, turnoMedioDia, passwordConfirm } = req.body;

  if (!passwordConfirm) {
    res.status(400).json({ error: 'Debe ingresar su contraseña para verificar su identidad.' });
    return;
  }

  const usuario = await prisma.usuario.findUnique({ where: { id: req.user!.id } });
  if (!usuario) {
    res.status(401).json({ error: 'Usuario no encontrado.' });
    return;
  }

  const hashNorm = usuario.passwordHash.replace(/^\$2y\$/, '$2a$');
  const passOk = await bcrypt.compare(String(passwordConfirm), hashNorm);
  if (!passOk) {
    res.status(403).json({ error: 'Contraseña incorrecta. No se pudo verificar su identidad.' });
    return;
  }

  if (!fechaInicio || !fechaFin || !diasSolicitados) {
    res.status(400).json({ error: 'Fechas y días solicitados son obligatorios.' });
    return;
  }
  if (new Date(fechaFin) < new Date(fechaInicio)) {
    res.status(400).json({ error: 'La fecha fin no puede ser anterior a la fecha inicio.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Debe adjuntar su papeleta o solicitud firmada en formato PDF o imagen.' });
    return;
  }

  const dias = Number(diasSolicitados);
  if (isNaN(dias) || dias <= 0) {
    res.status(400).json({ error: 'La cantidad de días solicitados debe ser mayor a 0.' });
    return;
  }

  // Validar contra el saldo disponible real (excluyendo gestiones anuladas > 2 años)
  const saldos = await prisma.saldoVacacion.findMany({ where: { idEmpleado: emp.id } });
  const anioActual = new Date().getFullYear();
  let disponibleTotal = 0;
  for (const s of saldos) {
    const esAnulada =
      (s.estadoGestion || '').toLowerCase().includes('anulad') ||
      Number(s.diasAnulados || 0) > 0 ||
      s.anio <= anioActual - 2;
    if (!esAnulada) {
      disponibleTotal += Math.max(0, Number(s.diasAsignados || 0) - Number(s.diasUsados || 0));
    }
  }
  disponibleTotal = Math.round(disponibleTotal * 10) / 10;

  if (dias > disponibleTotal) {
    res.status(400).json({
      error: `Saldo insuficiente: solicitaste ${dias} día(s), pero solo tienes ${disponibleTotal} día(s) disponibles.`,
    });
    return;
  }

  if (tipoSolicitud === 'permiso' && (dias < 0.5 || dias > 5)) {
    res.status(400).json({ error: 'La Papeleta de Licencia (Form. AF-04) debe ser entre 0.5 y 5 días hábiles.' });
    return;
  }
  if (tipoSolicitud === 'vacacion_anual' && dias <= 5) {
    res.status(400).json({ error: 'La Solicitud de Vacaciones (Form. DPN-02) aplica para períodos mayores a 5 días hábiles.' });
    return;
  }

  const motivoBase = motivo ? String(motivo).trim() : '';
  const turnoTxt = dias === 0.5 && turnoMedioDia ? `[Medio día: ${String(turnoMedioDia).trim()}]` : '';
  const motivoFinal = [turnoTxt, motivoBase].filter(Boolean).join(' ') || null;

  const vac = await prisma.vacacion.create({
    data: {
      idEmpleado: emp.id,
      idRegional: emp.idRegional,
      idTipoPermiso: idTipoPermiso ? Number(idTipoPermiso) : null,
      tipoSolicitud: tipoSolicitud || 'permiso',
      fechaInicio: new Date(fechaInicio),
      fechaFin: new Date(fechaFin),
      diasSolicitados: dias,
      motivo: motivoFinal,
      rutaArchivo: `uploads/vacaciones/${req.file.filename}`,
      estado: 'pendiente',
    },
    include: { tipoPermiso: true },
  });

  await registrarAuditoria(req.user!.id, emp.idRegional, 'SOLICITAR_VACACION', 'vacaciones', `Autoservicio: solicitud ${vac.tipoSolicitud} de ${vac.diasSolicitados} día(s)`);
  res.status(201).json(vac);
});

router.get('/bajas-medicas', authenticate, async (req: AuthRequest, res) => {
  const emp = await empleadoDelUsuario(req, res);
  if (!emp) return;
  const bajas = await prisma.bajaMedica.findMany({ where: { idEmpleado: emp.id }, orderBy: { fechaInicio: 'desc' } });
  res.json({ empleado: emp, bajas });
});

router.post('/bajas-medicas', authenticate, uploadBaja.single('archivo'), async (req: AuthRequest, res) => {
  const emp = await empleadoDelUsuario(req, res);
  if (!emp) return;

  const { tipoIncapacidad, fechaInicio, fechaFin, dias, diagnostico, nroCertificado, centroMedico } = req.body;
  if (!fechaInicio || !fechaFin) {
    res.status(400).json({ error: 'Las fechas Desde y Hasta son obligatorias.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Debe adjuntar el documento digital obligatorio (PDF o Imagen).' });
    return;
  }

  const baja = await prisma.bajaMedica.create({
    data: {
      idEmpleado: emp.id,
      idRegional: emp.idRegional,
      tipoIncapacidad: tipoIncapacidad || 'Enfermedad 75%',
      fechaInicio: new Date(fechaInicio),
      fechaFin: new Date(fechaFin),
      dias: Number(dias || 1),
      nroCertificado: nroCertificado || null,
      centroMedico: centroMedico || 'Caja de Salud de Caminos y R.A.',
      diagnostico: diagnostico ? String(diagnostico).trim() : null,
      rutaArchivo: `uploads/bajas_medicas/${req.file.filename}`,
      estado: 'Vigente',
      registradoPor: req.user!.id,
    },
  });

  await registrarAuditoria(req.user!.id, emp.idRegional, 'CREAR', 'bajas_medicas', `Autoservicio: registró C.I.T. #${baja.id}`);
  res.status(201).json(baja);
});

export default router;
