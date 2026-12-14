import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import * as XLSX from 'xlsx';
import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, isGestorUser, requireEditable } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';
import { validarPasswordSegura } from '../utils/password';
import { calcularBienesRentasResumen } from '../utils/bienes-rentas';

const router = Router();
const uploadMem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const bienesDir = path.join(process.cwd(), 'uploads', 'bienes_rentas');
fs.mkdirSync(bienesDir, { recursive: true });
const uploadBienes = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, bienesDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.pdf';
      cb(null, `djbr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
});

/** Calcula la escala de vacaciones del Reglamento Interno (Art. 20): 1 año prueba (0d), 1-5: 18d, 5-10: 24d, >10: 36d (máx. 2 años Art. 23). */
function calcularEscalaVacaciones(fechaIngreso: Date | null, saldos: any[] = [], esItem = true) {
  const hoy = new Date();
  let antiguedadAnios = 0;
  let mesesTotales = 0;

  if (fechaIngreso) {
    const fi = new Date(fechaIngreso);
    const diffMs = hoy.getTime() - fi.getTime();
    if (diffMs > 0) {
      mesesTotales = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 30.4375));
      antiguedadAnios = Math.floor(mesesTotales / 12);
    }
  }

  const aniosRest = Math.floor(mesesTotales / 12);
  const mesesRest = mesesTotales % 12;
  const tiempoTrabajado = fechaIngreso
    ? `${aniosRest} año(s), ${mesesRest} mes(es)`
    : 'Sin fecha de ingreso';

  let diasPorAnio = 0;
  if (antiguedadAnios >= 10) {
    const bloquesExtra = Math.floor((antiguedadAnios - 10) / 5);
    diasPorAnio = 36 + bloquesExtra * 6;
  } else if (antiguedadAnios >= 5) {
    diasPorAnio = 24;
  } else if (antiguedadAnios >= 1) {
    diasPorAnio = 18;
  }

  const enAnioPrueba = esItem && antiguedadAnios < 1;

  const anioActual = hoy.getFullYear();
  const esAnulada = (s: any) =>
    (s.estadoGestion || '').toLowerCase().includes('anulad') ||
    Number(s.diasAnulados || 0) > 0 ||
    s.anio <= anioActual - 2;

  const vigentes = saldos.filter((s) => !esAnulada(s));
  const gestionesVigentes = Math.min(2, vigentes.length || (diasPorAnio > 0 ? Math.min(2, antiguedadAnios) : 0));

  let diasAsignadosTotal = 0;
  let diasUsadosTotal = 0;
  let diasAnuladosTotal = 0;

  if (saldos.length > 0) {
    for (const s of saldos) {
      if (esAnulada(s)) {
        diasAnuladosTotal += Number(s.diasAnulados || s.diasAsignados || 0);
      } else {
        diasAsignadosTotal += Number(s.diasAsignados || 0);
        diasUsadosTotal += Number(s.diasUsados || 0);
      }
    }
  } else if (esItem && diasPorAnio > 0) {
    diasAsignadosTotal = diasPorAnio * gestionesVigentes;
  }

  const topeMax = diasPorAnio > 0 ? diasPorAnio * 2 : diasAsignadosTotal;
  const disponibles = Math.max(0, Math.round((diasAsignadosTotal - diasUsadosTotal) * 10) / 10);

  return {
    esItem,
    antiguedadAnios,
    tiempoTrabajado,
    diasPorAnio,
    enAnioPrueba,
    disponibles,
    topeMax: topeMax || 0,
    gestionesVigentes,
    diasAnulados: Math.round(diasAnuladosTotal * 10) / 10,
  };
}

function esModalidadItem(nombre?: string | null): boolean {
  const n = (nombre || '').toUpperCase();
  return n.includes('ITEM') || n.includes('ÍTEM') || n.includes('PLANTA');
}

/** Reglas del Reglamento Interno: Período de prueba 1 año (365d) solo para ÍTEM, y Bono Antigüedad 2.5%/año máx 50% (Art. 19). */
function calcularReglamentoInfo(fechaIngreso: Date | null, monto: any, esItem = true) {
  const hoy = new Date();
  let diasDesdeIngreso = 9999;
  let antiguedadAnios = 0;

  if (fechaIngreso) {
    const fi = new Date(fechaIngreso);
    const diffMs = hoy.getTime() - fi.getTime();
    diasDesdeIngreso = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    antiguedadAnios = Math.floor(diasDesdeIngreso / 365.25);
  }

  const enPeriodoPrueba = esItem && Boolean(fechaIngreso) && diasDesdeIngreso < 365;
  const diasRestantesPrueba = enPeriodoPrueba ? Math.max(0, 365 - diasDesdeIngreso) : 0;

  const porcentajeBono = antiguedadAnios >= 1 ? Math.min(50, Math.round(antiguedadAnios * 2.5 * 10) / 10) : 0;
  const montoBono = Math.round(Number(monto || 0) * (porcentajeBono / 100) * 100) / 100;

  return {
    enPeriodoPrueba,
    diasRestantesPrueba,
    bonoAntiguedad: {
      anios: antiguedadAnios,
      porcentaje: porcentajeBono,
      montoEstimado: montoBono,
    },
  };
}

function formatUsuarioNombre(u?: { nombreCompleto: string; regional?: { nombre: string } | null } | null): string {
  if (!u) return 'Sistema';
  if (u.nombreCompleto === 'Administrador Principal' && u.regional?.nombre) {
    return `Administrador ${u.regional.nombre}`;
  }
  return u.nombreCompleto;
}

// 1. Listar personal (activos o desactivados) con resumen de vacaciones y file
router.get('/', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const q = String(req.query.q || '').trim();
  const activos = req.query.activos !== 'false';

  const where: any = { idRegional, activo: activos };
  if (q) {
    where.OR = [
      { nombre: { contains: q, mode: 'insensitive' } },
      { apellido: { contains: q, mode: 'insensitive' } },
      { ci: { contains: q, mode: 'insensitive' } },
      { cargo: { contains: q, mode: 'insensitive' } },
      { tipoContrato: { nombre: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const empleados = await prisma.empleado.findMany({
    where,
    include: {
      tipoContrato: true,
      regional: true,
      saldosVacaciones: { orderBy: { anio: 'desc' } },
      contratos: { orderBy: { fechaInicio: 'desc' }, take: 1 },
      expedientes: {
        orderBy: { creadoEn: 'desc' },
        take: 1,
        include: { documentos: true, modalidad: true },
      },
    },
    orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
  });

  const enriquecidos = empleados.map((e) => {
    const esItem = esModalidadItem(e.tipoContrato?.nombre);
    const vacacionResumen = calcularEscalaVacaciones(e.fechaIngreso, e.saldosVacaciones, esItem);
    const exp = e.expedientes[0];
    const totalDocs = exp?.documentos?.length || 0;
    const aprobados = exp?.documentos?.filter((d) => d.estado === 'Aprobado').length || 0;
    return {
      ...e,
      vacacionResumen,
      reglamentoInfo: calcularReglamentoInfo(e.fechaIngreso, e.monto, esItem),
      fileResumen: exp ? { idExpediente: exp.id, totalDocs, aprobados, estado: exp.estado } : null,
    };
  });

  res.json(enriquecidos);
});

// 2. Modal "Trasladados": historial de personal trasladado a otra regional
router.get('/trasladados', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const q = String(req.query.q || '').trim();

  const where: any = {
    tipoMovimiento: 'TRASLADO_REGIONAL',
    OR: [{ idRegionalOrigen: idRegional }, { idRegionalDestino: idRegional }],
  };

  if (q) {
    where.AND = [
      {
        OR: [
          { regionalOrigenNombre: { contains: q, mode: 'insensitive' } },
          { regionalDestinoNombre: { contains: q, mode: 'insensitive' } },
          { nroMemorandum: { contains: q, mode: 'insensitive' } },
          { empleado: { nombre: { contains: q, mode: 'insensitive' } } },
          { empleado: { apellido: { contains: q, mode: 'insensitive' } } },
          { empleado: { ci: { contains: q, mode: 'insensitive' } } },
        ],
      },
    ];
  }

  const traslados = await prisma.movimientoPersonal.findMany({
    where,
    include: { empleado: true },
    orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
  });

  const userIds = Array.from(new Set(traslados.map((t) => t.idUsuarioRegistro).filter(Boolean))) as number[];
  const usuarios = userIds.length
    ? await prisma.usuario.findMany({ where: { id: { in: userIds } }, include: { regional: true } })
    : [];
  const uMap = new Map(usuarios.map((u) => [u.id, formatUsuarioNombre(u)]));

  res.json(
    traslados.map((t) => ({
      ...t,
      registradoPor: t.idUsuarioRegistro ? uMap.get(t.idUsuarioRegistro) || 'Sistema' : 'Sistema',
    }))
  );
});

// 3. Modal "Cambios de Modalidad (Historial)"
router.get('/cambios-modalidad', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const q = String(req.query.q || '').trim();

  const where: any = {
    OR: [
      { empleado: { idRegional } },
      { empleado: { movimientos: { some: { idRegionalOrigen: idRegional } } } },
    ],
  };

  if (q) {
    where.AND = [
      {
        OR: [
          { modalidadAnterior: { contains: q, mode: 'insensitive' } },
          { modalidadNueva: { contains: q, mode: 'insensitive' } },
          { motivo: { contains: q, mode: 'insensitive' } },
          { empleado: { nombre: { contains: q, mode: 'insensitive' } } },
          { empleado: { apellido: { contains: q, mode: 'insensitive' } } },
          { empleado: { ci: { contains: q, mode: 'insensitive' } } },
        ],
      },
    ];
  }

  const historial = await prisma.historialModalidad.findMany({
    where,
    include: {
      empleado: {
        include: {
          contratos: { orderBy: { fechaInicio: 'desc' }, take: 1 },
        },
      },
    },
    orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
  });

  const userIds = Array.from(new Set(historial.map((h) => h.idUsuario).filter(Boolean))) as number[];
  const usuarios = userIds.length
    ? await prisma.usuario.findMany({ where: { id: { in: userIds } }, include: { regional: true } })
    : [];
  const uMap = new Map(usuarios.map((u) => [u.id, u.nombreCompleto]));

  res.json(
    historial.map((h) => ({
      ...h,
      registradoPor: h.idUsuario ? uMap.get(h.idUsuario) || 'Administrador Principal' : 'Administrador Principal',
    }))
  );
});

// 4. Descargar plantilla Excel para "Subir Excel" (sin datos, solo encabezados)
router.get('/plantilla-excel', authenticate, (_req, res) => {
  const headers = [
    'Nombre',
    'Apellido',
    'CI',
    'Sexo',
    'Fecha Nacimiento',
    'Cargo',
    'Tipo Personal',
    'Monto',
    'Modalidad',
    'Fecha Ingreso',
    'Nro Contrato',
    'Nro Item',
    'Nro Memorandum',
    'Telefono',
    'Direccion',
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Personal');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', 'attachment; filename="plantilla_personal.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// 5. Importar personal desde Excel (.xlsx / .xls / .csv)
router.post('/importar-excel', authenticate, requireEditable, uploadMem.single('archivo'), async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  if (!req.file) {
    res.status(400).json({ error: 'Debe seleccionar un archivo Excel (.xlsx) o CSV.' });
    return;
  }

  try {
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

    if (rawRows.length === 0) {
      res.status(400).json({ error: 'El archivo no contiene filas de datos.' });
      return;
    }

    const [tiposContrato, modalidades, regional] = await Promise.all([
      prisma.tipoContrato.findMany(),
      prisma.fileModalidad.findMany(),
      prisma.regional.findUnique({ where: { id: idRegional } }),
    ]);

    const normKey = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

    const getVal = (row: Record<string, any>, aliases: string[]) => {
      for (const [k, v] of Object.entries(row)) {
        const nk = normKey(k);
        if (aliases.some((a) => nk === a || nk.includes(a))) {
          return String(v ?? '').trim();
        }
      }
      return '';
    };

    let creados = 0;
    let omitidos = 0;
    const errores: string[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      const nombre = getVal(r, ['nombre', 'nombres']);
      const apellido = getVal(r, ['apellido', 'apellidos']);
      const ci = getVal(r, ['ci', 'cedula']);

      if (!nombre || !apellido || !ci) {
        omitidos++;
        errores.push(`Fila ${i + 2}: faltan Nombre, Apellido o CI.`);
        continue;
      }

      const dup = await prisma.empleado.findFirst({
        where: {
          OR: [
            { ci },
            {
              AND: [
                { nombre: { equals: nombre, mode: 'insensitive' } },
                { apellido: { equals: apellido, mode: 'insensitive' } },
                { idRegional },
              ],
            },
          ],
        },
      });
      if (dup) {
        omitidos++;
        errores.push(`Fila ${i + 2}: Este personal ya existe en el sistema (${dup.apellido} ${dup.nombre} — CI: ${dup.ci}). No se puede registrar repetido.`);
        continue;
      }

      const modTxt = normKey(getVal(r, ['modalidad', 'tipo contrato']));
      const tc =
        tiposContrato.find((t) => normKey(t.nombre).includes(modTxt) && modTxt.length > 0) ||
        tiposContrato.find((t) => normKey(t.nombre).includes('item')) ||
        tiposContrato[0];

      const fechaIngStr = getVal(r, ['fecha ingreso', 'ingreso']);
      const fechaNacStr = getVal(r, ['fecha nacimiento', 'nacimiento']);
      const montoNum = Number(getVal(r, ['monto', 'salario', 'honorario']).replace(/[^0-9.]/g, '')) || 0;
      const cargo = getVal(r, ['cargo']) || null;
      const nContrato = getVal(r, ['nro contrato', 'numero contrato', 'contrato']) || null;

      await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const emp = await tx.empleado.create({
          data: {
            nombre: nombre.toUpperCase(),
            apellido: apellido.toUpperCase(),
            ci,
            sexo: getVal(r, ['sexo', 'genero']) || null,
            fechaNacimiento: fechaNacStr && !isNaN(Date.parse(fechaNacStr)) ? new Date(fechaNacStr) : null,
            cargo: cargo ? cargo.toUpperCase() : null,
            tipoPersonal: getVal(r, ['tipo personal', 'categoria']) || 'Administrativo',
            monto: montoNum,
            telefono: getVal(r, ['telefono', 'celular']) || null,
            direccion: getVal(r, ['direccion']) || null,
            localizacion: regional?.nombre || null,
            nroItem: getVal(r, ['nro item', 'item']) || null,
            nroMemorandum: getVal(r, ['memorandum', 'memo']) || null,
            idRegional,
            idTipoContrato: tc?.id ?? null,
            fechaIngreso: fechaIngStr && !isNaN(Date.parse(fechaIngStr)) ? new Date(fechaIngStr) : new Date(),
            activo: true,
          },
        });

        if (nContrato || emp.fechaIngreso) {
          await tx.contrato.create({
            data: {
              idEmpleado: emp.id,
              idRegional,
              nContrato: nContrato || `IMP-${emp.ci}`,
              cargo: emp.cargo,
              monto: montoNum,
              fechaInicio: emp.fechaIngreso || new Date(),
              fechaFin: null,
              estado: 'Vigente',
            },
          });
        }

        const modFile = modalidades.find((m) => m.idTipoContrato === tc?.id) || modalidades[0];
        if (modFile) {
          await tx.expedienteContratacion.create({
            data: {
              idEmpleado: emp.id,
              idModalidad: modFile.id,
              idRegional,
              codigo: `EXP-${new Date().getFullYear()}-${emp.id}`,
              estado: 'En Proceso',
            },
          });
        }
      });

      creados++;
    }

    await registrarAuditoria(
      req.user!.id,
      idRegional,
      'IMPORTAR_EXCEL',
      'empleados',
      `Importación masiva Excel: ${creados} creados, ${omitidos} omitidos`
    );

    res.json({ creados, omitidos, errores: errores.slice(0, 20) });
  } catch (err: any) {
    res.status(400).json({ error: `No se pudo leer el archivo: ${err.message}` });
  }
});

// 6. Ficha completa de un empleado
router.get('/:id', authenticate, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const empleado = await prisma.empleado.findUnique({
    where: { id },
    include: {
      tipoContrato: true,
      regional: true,
      usuarios: { select: { id: true, nombreUsuario: true, activo: true, rol: true } },
      contratos: { orderBy: { fechaInicio: 'desc' }, include: { adendas: true } },
      saldosVacaciones: { orderBy: { anio: 'desc' } },
      vacaciones: { orderBy: { creadoEn: 'desc' }, include: { tipoPermiso: true } },
      bajasMedicas: { orderBy: { fechaInicio: 'desc' } },
      expedientes: { include: { modalidad: true, documentos: { include: { requisito: true } } } },
      movimientos: { orderBy: { fechaEfectiva: 'desc' } },
      historialModalidades: { orderBy: { creadoEn: 'desc' } },
      bienesRentas: { orderBy: { anio: 'desc' } },
      sanciones: { orderBy: [{ fechaSancion: 'desc' }, { id: 'desc' }] },
      suplencias: { orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }] },
    },
  });

  if (!empleado) {
    res.status(404).json({ error: 'Empleado no encontrado' });
    return;
  }

  const userIds = Array.from(
    new Set([
      ...empleado.movimientos.map((m) => m.idUsuarioRegistro),
      ...empleado.historialModalidades.map((h) => h.idUsuario),
    ].filter(Boolean))
  ) as number[];

  const usuarios = userIds.length
    ? await prisma.usuario.findMany({ where: { id: { in: userIds } }, include: { regional: true } })
    : [];
  const uMap = new Map(usuarios.map((u) => [u.id, formatUsuarioNombre(u)]));

  const esItem = esModalidadItem(empleado.tipoContrato?.nombre);
  const vacacionResumen = calcularEscalaVacaciones(empleado.fechaIngreso, empleado.saldosVacaciones, esItem);
  const reglamentoInfo = calcularReglamentoInfo(empleado.fechaIngreso, empleado.monto, esItem);
  const docsFile = empleado.expedientes.flatMap((ex) => ex.documentos);
  const bienesRentasResumen = calcularBienesRentasResumen(empleado, empleado.bienesRentas, docsFile);

  // Alerta Art. 45 inc. C: 2 multas en 6 meses o 3 multas en 1 año => causal de suspensión 4-15 días
  const ahora = Date.now();
  const ms6m = 183 * 24 * 60 * 60 * 1000;
  const ms12m = 365 * 24 * 60 * 60 * 1000;
  const multas = empleado.sanciones.filter((s) => s.tipo.toLowerCase().includes('multa'));
  const multasSemestre = multas.filter((s) => ahora - new Date(s.fechaSancion).getTime() <= ms6m).length;
  const multasAnio = multas.filter((s) => ahora - new Date(s.fechaSancion).getTime() <= ms12m).length;
  const alertaReincidencia = multasSemestre >= 2 || multasAnio >= 3;

  res.json({
    ...empleado,
    vacacionResumen,
    reglamentoInfo,
    bienesRentasResumen,
    alertaReincidencia,
    multasSemestre,
    multasAnio,
    movimientos: empleado.movimientos.map((m) => ({
      ...m,
      registradoPor: m.idUsuarioRegistro ? uMap.get(m.idUsuarioRegistro) || 'Sistema' : 'Sistema',
    })),
    historialModalidades: empleado.historialModalidades.map((h) => ({
      ...h,
      registradoPor: h.idUsuario ? uMap.get(h.idUsuario) || 'Administrador Principal' : 'Administrador Principal',
    })),
  });
});

// 6b. Guardar / subir Declaración Jurada de Bienes y Rentas (calcula +10 años para Salud)
router.post('/:id/bienes-rentas', authenticate, requireEditable, uploadBienes.single('archivo'), async (req: AuthRequest, res) => {
  const idEmpleado = Number(req.params.id);
  const fechaPresentacion = req.body.fechaPresentacion ? new Date(req.body.fechaPresentacion) : null;
  const anio = fechaPresentacion ? fechaPresentacion.getUTCFullYear() : Number(req.body.anio || new Date().getFullYear());
  const nroDeclaracion = req.body.nroDeclaracion ? String(req.body.nroDeclaracion).trim() : undefined;
  const estado = req.body.estado || (fechaPresentacion ? 'Presentada' : 'Pendiente');
  const rutaArchivo = req.file ? `uploads/bienes_rentas/${req.file.filename}` : undefined;

  const emp = await prisma.empleado.findUnique({ where: { id: idEmpleado } });
  if (!emp) {
    res.status(404).json({ error: 'Empleado no encontrado' });
    return;
  }

  const existente = await prisma.bienesRentasCumpleanos.findFirst({ where: { idEmpleado, anio } });
  const registro = existente
    ? await prisma.bienesRentasCumpleanos.update({
        where: { id: existente.id },
        data: {
          fechaPresentacion,
          estado,
          ...(nroDeclaracion !== undefined ? { nroDeclaracion } : {}),
          ...(rutaArchivo ? { rutaArchivo } : {}),
        },
      })
    : await prisma.bienesRentasCumpleanos.create({
        data: {
          idEmpleado,
          idRegional: emp.idRegional ?? req.activeRegionalId ?? null,
          anio,
          fechaPresentacion,
          nroDeclaracion: nroDeclaracion || null,
          rutaArchivo: rutaArchivo || null,
          estado,
        },
      });

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    'BIENES_RENTAS',
    'bienes_rentas_cumpleanos',
    `Registró Declaración Jurada (${anio}) para ${emp.apellido} ${emp.nombre}`
  );
  res.json(registro);
});

// 6c. Ejecutar Cambio de Modalidad desde la Ficha
router.post('/:id/cambio-modalidad', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const idEmpleado = Number(req.params.id);
  const { idTipoContrato, nContrato, nroItem, nroMemorandum, cargo, monto, motivo, fechaInicio, fechaFin } = req.body;

  if (!idTipoContrato) {
    res.status(400).json({ error: 'Debe seleccionar la nueva modalidad.' });
    return;
  }

  const [emp, nuevoTipo] = await Promise.all([
    prisma.empleado.findUnique({ where: { id: idEmpleado }, include: { tipoContrato: true } }),
    prisma.tipoContrato.findUnique({ where: { id: Number(idTipoContrato) } }),
  ]);

  if (!emp || !nuevoTipo) {
    res.status(404).json({ error: 'Empleado o modalidad no válidos.' });
    return;
  }

  const nuevoMonto = monto !== undefined && monto !== '' ? Number(monto) : Number(emp.monto || 0);
  const nuevoCargo = cargo ? String(cargo).trim().toUpperCase() : emp.cargo;
  const fInicio = fechaInicio ? new Date(fechaInicio) : new Date();
  const esItem = esModalidadItem(nuevoTipo.nombre);

  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const actualizado = await tx.empleado.update({
      where: { id: idEmpleado },
      data: {
        idTipoContrato: nuevoTipo.id,
        cargo: nuevoCargo,
        monto: nuevoMonto,
        nroItem: nroItem ? String(nroItem).trim() : emp.nroItem,
        nroMemorandum: nroMemorandum ? String(nroMemorandum).trim() : emp.nroMemorandum,
      },
    });

    const hist = await tx.historialModalidad.create({
      data: {
        idEmpleado,
        modalidadAnterior: emp.tipoContrato?.nombre || 'Sin modalidad',
        modalidadNueva: nuevoTipo.nombre,
        motivo: motivo ? String(motivo).trim() : 'Cambio de modalidad',
        idUsuario: req.user!.id,
      },
    });

    if (nContrato || nroMemorandum) {
      await tx.contrato.create({
        data: {
          idEmpleado,
          idRegional: emp.idRegional ?? req.activeRegionalId ?? null,
          nContrato: nContrato ? String(nContrato).trim() : String(nroMemorandum).trim(),
          cargo: nuevoCargo,
          monto: nuevoMonto,
          fechaInicio: fInicio,
          fechaFin: !esItem && fechaFin ? new Date(fechaFin) : null,
          estado: 'Vigente',
          observaciones: motivo || 'Cambio de modalidad',
        },
      });
    }

    return { actualizado, hist };
  });

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    'CAMBIO_MODALIDAD',
    'historial_modalidades',
    `Cambió modalidad de ${emp.apellido} ${emp.nombre} (${emp.tipoContrato?.nombre || 'N/A'} → ${nuevoTipo.nombre})`
  );

  res.status(201).json(result);
});

// 7. Crear Nuevo Personal (transacción completa: empleado + contrato + expediente + vacaciones + usuario)
router.post('/', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const esGestor = isGestorUser(req.user);
  const idRegional = esGestor && req.body.idRegional ? Number(req.body.idRegional) : req.activeRegionalId!;
  const b = req.body;

  if (!b.nombre || !b.apellido || !b.ci) {
    res.status(400).json({ error: 'Nombre, apellido y CI son obligatorios.' });
    return;
  }

  // Bloqueo Art. 51 del Reglamento Interno: personal destituido por falta no puede ser recontratado
  const bloqueadoArt51 = await prisma.empleado.findFirst({
    where: { ci: String(b.ci).trim(), noRecontratable: true },
  });
  if (bloqueadoArt51) {
    res.status(403).json({
      error: `Bloqueo Art. 51 (Reglamento Interno): El CI ${b.ci} corresponde a un ex-funcionario destituido por falta disciplinaria (${bloqueadoArt51.apellido} ${bloqueadoArt51.nombre}) y no puede ser recontratado en la institución.`,
    });
    return;
  }

  if (b.crearUsuario && b.nombreUsuario) {
    const existeUser = await prisma.usuario.findUnique({ where: { nombreUsuario: String(b.nombreUsuario).trim() } });
    if (existeUser) {
      res.status(400).json({ error: `El nombre de usuario "${b.nombreUsuario}" ya existe.` });
      return;
    }
  }

  const [regional, tipoContrato, modalidades, rolEmpleado] = await Promise.all([
    prisma.regional.findUnique({ where: { id: idRegional } }),
    b.idTipoContrato ? prisma.tipoContrato.findUnique({ where: { id: Number(b.idTipoContrato) } }) : null,
    prisma.fileModalidad.findMany(),
    prisma.rol.findFirst({ where: { nombre: { contains: 'Empleado', mode: 'insensitive' } } }),
  ]);

  const esItem = esModalidadItem(tipoContrato?.nombre);
  const fechaIngreso = b.fechaIngreso ? new Date(b.fechaIngreso) : new Date();
  const monto = Number(b.monto || 0);

  const resultado = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const empleado = await tx.empleado.create({
      data: {
        nombre: String(b.nombre).trim().toUpperCase(),
        apellido: String(b.apellido).trim().toUpperCase(),
        ci: String(b.ci).trim(),
        sexo: b.sexo || null,
        fechaNacimiento: b.fechaNacimiento ? new Date(b.fechaNacimiento) : null,
        cargo: b.cargo ? String(b.cargo).trim().toUpperCase() : null,
        tipoPersonal: b.tipoPersonal || 'Administrativo',
        monto,
        telefono: b.telefono ? String(b.telefono).trim() : null,
        direccion: b.direccion ? String(b.direccion).trim() : null,
        localizacion: regional?.nombre || null,
        nroItem: b.nroItem ? String(b.nroItem).trim() : null,
        nroMemorandum: b.nroMemorandum ? String(b.nroMemorandum).trim() : null,
        idRegional,
        idTipoContrato: tipoContrato?.id ?? null,
        fechaIngreso,
        activo: true,
      },
    });

    const modNombre = (tipoContrato?.nombre || '').toUpperCase();
    const esLaboral = modNombre.includes('LABORAL') || modNombre.includes('EVENTUAL');
    const fechaFinContrato = esItem
      ? null
      : b.fechaFin
        ? new Date(b.fechaFin)
        : esLaboral
          ? new Date(`${fechaIngreso.getUTCFullYear()}-12-31T00:00:00Z`)
          : null;

    const contrato = await tx.contrato.create({
      data: {
        idEmpleado: empleado.id,
        idRegional,
        nContrato: b.nContrato ? String(b.nContrato).trim() : `CTR-${new Date().getFullYear()}-${empleado.id}`,
        cargo: empleado.cargo,
        monto,
        fechaInicio: fechaIngreso,
        fechaFin: fechaFinContrato,
        estado: 'Vigente',
        observaciones: b.nroMemorandum ? `Memorándum: ${b.nroMemorandum}` : null,
      },
    });

    const modFile = modalidades.find((m) => m.idTipoContrato === tipoContrato?.id) || modalidades[0];
    let expediente = null;
    if (modFile) {
      expediente = await tx.expedienteContratacion.create({
        data: {
          idEmpleado: empleado.id,
          idModalidad: modFile.id,
          idRegional,
          codigo: `EXP-${new Date().getFullYear()}-${empleado.id}`,
          estado: 'En Proceso',
        },
      });
    }

    if (esItem) {
      const escala = calcularEscalaVacaciones(fechaIngreso, [], true);
      const diasIniciales = b.vacacionesAcumulado !== undefined ? Number(b.vacacionesAcumulado) : escala.disponibles;
      const gestion = b.gestionActual ? Number(b.gestionActual) : new Date().getFullYear();
      await tx.saldoVacacion.create({
        data: {
          idEmpleado: empleado.id,
          anio: gestion,
          diasAsignados: diasIniciales,
          diasUsados: 0,
          diasAnulados: 0,
          estadoGestion: 'Vigente',
        },
      });
    }

    let usuarioCreado: { nombreUsuario: string; passwordPlano: string } | null = null;
    if (b.crearUsuario && b.nombreUsuario && b.password && rolEmpleado) {
      const passwordPlano = String(b.password);
      if (passwordPlano !== 'cambiameCsc') {
        const errPass = validarPasswordSegura(passwordPlano);
        if (errPass) {
          throw new Error(errPass);
        }
      }
      const hash = await bcrypt.hash(passwordPlano, 10);
      await tx.usuario.create({
        data: {
          nombreUsuario: String(b.nombreUsuario).trim(),
          passwordHash: hash,
          nombreCompleto: `${empleado.nombre} ${empleado.apellido}`,
          idRol: rolEmpleado.id,
          idEmpleado: empleado.id,
          idRegional,
          activo: true,
          debeCambiarPassword: true,
        },
      });
      usuarioCreado = { nombreUsuario: String(b.nombreUsuario).trim(), passwordPlano };
    }

    return { empleado, contrato, expediente, usuarioCreado };
  });

  await registrarAuditoria(
    req.user!.id,
    idRegional,
    'CREAR',
    'empleados',
    `Creó personal ${resultado.empleado.apellido} ${resultado.empleado.nombre} (CI: ${resultado.empleado.ci})`
  );

  res.status(201).json(resultado);
});

// 8. Editar Personal (registra cambio de modalidad o traslado si cambian)
router.put('/:id', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const b = req.body;

  const existente = await prisma.empleado.findUnique({
    where: { id },
    include: { tipoContrato: true, regional: true },
  });
  if (!existente) {
    res.status(404).json({ error: 'Empleado no encontrado' });
    return;
  }

  const nuevoIdTipo = b.idTipoContrato !== undefined ? (b.idTipoContrato ? Number(b.idTipoContrato) : null) : existente.idTipoContrato;
  const esGestor = isGestorUser(req.user);
  const nuevoIdReg = esGestor && b.idRegional !== undefined
    ? (b.idRegional ? Number(b.idRegional) : existente.idRegional)
    : existente.idRegional;

  const [nuevoTipo, nuevaReg] = await Promise.all([
    nuevoIdTipo && nuevoIdTipo !== existente.idTipoContrato ? prisma.tipoContrato.findUnique({ where: { id: nuevoIdTipo } }) : null,
    nuevoIdReg && nuevoIdReg !== existente.idRegional ? prisma.regional.findUnique({ where: { id: nuevoIdReg } }) : null,
  ]);

  const actualizado = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const emp = await tx.empleado.update({
      where: { id },
      data: {
        nombre: b.nombre !== undefined ? String(b.nombre).trim().toUpperCase() : existente.nombre,
        apellido: b.apellido !== undefined ? String(b.apellido).trim().toUpperCase() : existente.apellido,
        ci: b.ci !== undefined ? String(b.ci).trim() : existente.ci,
        sexo: b.sexo !== undefined ? b.sexo : existente.sexo,
        fechaNacimiento: b.fechaNacimiento !== undefined ? (b.fechaNacimiento ? new Date(b.fechaNacimiento) : null) : existente.fechaNacimiento,
        cargo: b.cargo !== undefined ? (b.cargo ? String(b.cargo).trim().toUpperCase() : null) : existente.cargo,
        tipoPersonal: b.tipoPersonal !== undefined ? b.tipoPersonal : existente.tipoPersonal,
        monto: b.monto !== undefined ? Number(b.monto) : existente.monto,
        telefono: b.telefono !== undefined ? b.telefono : existente.telefono,
        direccion: b.direccion !== undefined ? b.direccion : existente.direccion,
        nroItem: b.nroItem !== undefined ? b.nroItem : existente.nroItem,
        nroMemorandum: b.nroMemorandum !== undefined ? b.nroMemorandum : existente.nroMemorandum,
        idRegional: nuevoIdReg,
        localizacion: nuevaReg ? nuevaReg.nombre : existente.localizacion,
        idTipoContrato: nuevoIdTipo,
        fechaIngreso: b.fechaIngreso !== undefined ? (b.fechaIngreso ? new Date(b.fechaIngreso) : null) : existente.fechaIngreso,
      },
    });

    if (nuevoTipo && existente.idTipoContrato !== nuevoTipo.id) {
      await tx.historialModalidad.create({
        data: {
          idEmpleado: id,
          modalidadAnterior: existente.tipoContrato?.nombre || 'Sin modalidad',
          modalidadNueva: nuevoTipo.nombre,
          motivo: b.motivoCambioModalidad || 'Cambio de modalidad',
          idUsuario: req.user!.id,
        },
      });
    }

    if (nuevaReg && existente.idRegional !== nuevaReg.id) {
      await tx.movimientoPersonal.create({
        data: {
          idEmpleado: id,
          tipoMovimiento: 'TRASLADO_REGIONAL',
          idRegionalOrigen: existente.idRegional,
          regionalOrigenNombre: existente.regional?.nombre || 'Origen',
          idRegionalDestino: nuevaReg.id,
          regionalDestinoNombre: nuevaReg.nombre,
          fechaEfectiva: new Date(),
          nroMemorandum: b.nroMemorandum || null,
          motivo: 'Traslado de regional',
          nuevoCargo: emp.cargo,
          idUsuarioRegistro: req.user!.id,
        },
      });
      await tx.usuario.updateMany({ where: { idEmpleado: id }, data: { idRegional: nuevaReg.id } });
      await tx.expedienteContratacion.updateMany({ where: { idEmpleado: id }, data: { idRegional: nuevaReg.id } });
    }

    return emp;
  });

  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, 'EDITAR', 'empleados', `Actualizó empleado ID ${id}`);
  res.json(actualizado);
});

// 9. Activar (Reincorporar) / Desactivar Personal (con bloqueo Art. 51)
router.patch('/:id/estado', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const activo = Boolean(req.body.activo);
  const motivoBaja = req.body.motivoBaja ? String(req.body.motivoBaja) : null;
  const noRecontratable = Boolean(req.body.noRecontratable);

  const existente = await prisma.empleado.findUnique({ where: { id } });
  if (!existente) {
    res.status(404).json({ error: 'Empleado no encontrado' });
    return;
  }

  if (activo && existente.noRecontratable) {
    res.status(403).json({
      error: 'Bloqueo Art. 51 (Reglamento Interno): Los funcionarios destituidos por faltas en el desempeño de sus funciones no pueden ser recontratados en la institución.',
    });
    return;
  }

  const actualizado = await prisma.empleado.update({
    where: { id },
    data: {
      activo,
      fechaBaja: activo ? null : new Date(),
      motivoBaja: activo ? null : motivoBaja || 'Desactivación administrativa',
      noRecontratable: activo ? false : noRecontratable,
    },
  });

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    activo ? 'REINCORPORAR' : noRecontratable ? 'DESTITUCION_ART51' : 'DESACTIVAR',
    'empleados',
    `${activo ? 'Reincorporó' : noRecontratable ? 'Destituyó (Art. 51 - No recontratable)' : 'Desactivó'} al empleado ${actualizado.apellido} ${actualizado.nombre}`
  );

  res.json(actualizado);
});

// 10. Registrar Sanción Disciplinaria (Arts. 42–46; Destitución aplica Art. 51)
router.post('/:id/sanciones', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const idEmpleado = Number(req.params.id);
  const { tipo, articuloRef, diasSancion, nroMemorandum, motivo, fechaSancion } = req.body;
  if (!tipo || !motivo?.trim()) {
    res.status(400).json({ error: 'Tipo de sanción y motivo son obligatorios.' });
    return;
  }

  const emp = await prisma.empleado.findUnique({ where: { id: idEmpleado } });
  if (!emp) {
    res.status(404).json({ error: 'Empleado no encontrado' });
    return;
  }

  const esDestitucion = String(tipo).toLowerCase().includes('destituci');

  const sancion = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const nueva = await tx.sancionDisciplinaria.create({
      data: {
        idEmpleado,
        idRegional: emp.idRegional ?? req.activeRegionalId ?? null,
        tipo: String(tipo),
        articuloRef: articuloRef || null,
        diasSancion: Number(diasSancion || 0),
        nroMemorandum: nroMemorandum ? String(nroMemorandum).trim() : null,
        motivo: String(motivo).trim(),
        fechaSancion: fechaSancion ? new Date(fechaSancion) : new Date(),
        registradoPor: req.user!.id,
      },
    });

    if (esDestitucion) {
      await tx.empleado.update({
        where: { id: idEmpleado },
        data: {
          activo: false,
          noRecontratable: true,
          fechaBaja: new Date(),
          motivoBaja: `Destitución por falta disciplinaria (${articuloRef || 'Art. 46 / Art. 51'})`,
        },
      });
    }

    return nueva;
  });

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    esDestitucion ? 'DESTITUCION_ART51' : 'SANCION_DISCIPLINARIA',
    'sanciones_disciplinarias',
    `Registró ${sancion.tipo} para ${emp.apellido} ${emp.nombre}`
  );

  res.status(201).json(sancion);
});

// 11. Registrar Suplencia (Arts. 8–10, máx. 3 meses)
router.post('/:id/suplencias', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const idEmpleado = Number(req.params.id);
  const { empleadoSuplido, cargoSuplido, motivoAusencia, diferenciaSalarial, fechaInicio, fechaFin, nroMemorandum } = req.body;
  if (!empleadoSuplido?.trim() || !cargoSuplido?.trim() || !fechaInicio) {
    res.status(400).json({ error: 'Empleado suplido, cargo suplido y fecha de inicio son obligatorios.' });
    return;
  }

  const emp = await prisma.empleado.findUnique({ where: { id: idEmpleado } });
  if (!emp) {
    res.status(404).json({ error: 'Empleado no encontrado' });
    return;
  }

  const sup = await prisma.suplencia.create({
    data: {
      idEmpleado,
      idRegional: emp.idRegional ?? req.activeRegionalId ?? null,
      empleadoSuplido: String(empleadoSuplido).trim().toUpperCase(),
      cargoSuplido: String(cargoSuplido).trim().toUpperCase(),
      motivoAusencia: motivoAusencia || 'Vacación (>15 días hábiles)',
      diferenciaSalarial: Number(diferenciaSalarial || 0),
      fechaInicio: new Date(fechaInicio),
      fechaFin: fechaFin ? new Date(fechaFin) : null,
      nroMemorandum: nroMemorandum ? String(nroMemorandum).trim() : null,
      estado: 'Vigente',
      registradoPor: req.user!.id,
    },
  });

  await registrarAuditoria(
    req.user!.id,
    req.activeRegionalId ?? null,
    'REGISTRAR_SUPLENCIA',
    'suplencias',
    `Registró suplencia de ${emp.apellido} ${emp.nombre} por ${sup.empleadoSuplido}`
  );

  res.status(201).json(sup);
});

export default router;
