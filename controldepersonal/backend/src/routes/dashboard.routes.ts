import { Router } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest } from '../middlewares/auth';
import { calcularBienesRentasResumen } from '../utils/bienes-rentas';

const router = Router();

router.get('/', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const en30Dias = new Date(hoy);
  en30Dias.setDate(en30Dias.getDate() + 30);

  const anio = Math.min(2035, Math.max(2015, Number(req.query.year || hoy.getFullYear())));
  const inicioAnio = new Date(Date.UTC(anio, 0, 1));
  const finAnio = new Date(Date.UTC(anio + 1, 0, 1));

  const [
    empleadosActivos,
    contratosVigentes,
    contratosPorVencer,
    vacacionesPendientes,
    vacacionesAprobadas,
    bajasMedicasVigentes,
    expedientesPendientes,
    contratosAnio,
    empleadosAnio,
  ] = await Promise.all([
    prisma.empleado.count({ where: { idRegional, activo: true } }),
    prisma.contrato.count({ where: { idRegional, estado: 'Vigente' } }),
    prisma.contrato.count({
      where: {
        idRegional,
        estado: 'Vigente',
        fechaFin: { gte: hoy, lte: en30Dias },
      },
    }),
    prisma.vacacion.count({ where: { idRegional, estado: 'pendiente' } }),
    prisma.vacacion.count({ where: { idRegional, estado: 'aprobada' } }),
    prisma.bajaMedica.count({ where: { idRegional, estado: 'Vigente' } }),
    prisma.expedienteContratacion.count({ where: { idRegional, estado: 'En Proceso' } }),
    prisma.contrato.findMany({
      where: { idRegional, fechaInicio: { gte: inicioAnio, lt: finAnio } },
      select: { fechaInicio: true },
    }),
    prisma.empleado.findMany({
      where: { idRegional, fechaIngreso: { gte: inicioAnio, lt: finAnio } },
      select: { fechaIngreso: true },
    }),
  ]);

  // Serie de 12 meses (Enero..Diciembre): prioriza contratos registrados; si no hay, usa fechas de ingreso
  const contratacionesPorMes = Array(12).fill(0);
  if (contratosAnio.length > 0) {
    for (const c of contratosAnio) {
      contratacionesPorMes[c.fechaInicio.getUTCMonth()]++;
    }
  } else {
    for (const e of empleadosAnio) {
      if (e.fechaIngreso) contratacionesPorMes[e.fechaIngreso.getUTCMonth()]++;
    }
  }

  // Alertas de Declaración Jurada de Bienes y Rentas por vencer (<= 180 días) o vencidas (incluye regla 10 años Salud y PDFs subidos en File)
  const empleadosConBienes = await prisma.empleado.findMany({
    where: { idRegional, activo: true },
    select: {
      id: true,
      nombre: true,
      apellido: true,
      ci: true,
      cargo: true,
      tipoPersonal: true,
      bienesRentas: true,
      expedientes: { include: { documentos: { include: { requisito: true } } } },
    },
  });
  const alertasBienesRentas = empleadosConBienes
    .map((e) => ({
      idEmpleado: e.id,
      nombreCompleto: `${e.apellido} ${e.nombre}`,
      ci: e.ci,
      cargo: e.cargo,
      ...calcularBienesRentasResumen(e, e.bienesRentas, e.expedientes.flatMap((ex) => ex.documentos)),
    }))
    .filter((a) => a.estadoAlerta === 'por_vencer' || a.estadoAlerta === 'vencida');

  res.json({
    anio,
    contratacionesPorMes,
    alertasBienesRentas,
    kpis: {
      empleadosActivos,
      contratosVigentes,
      contratosPorVencer,
      vacacionesPendientes,
      vacacionesAprobadas,
      bajasMedicasVigentes,
      expedientesPendientes,
    },
  });
});

export default router;
