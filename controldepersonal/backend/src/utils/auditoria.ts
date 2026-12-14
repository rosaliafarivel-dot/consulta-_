import { prisma } from './prisma';

export async function registrarAuditoria(
  idUsuario: number | null,
  idRegional: number | null,
  accion: string,
  tablaAfectada: string,
  descripcion: string
): Promise<void> {
  try {
    await prisma.auditoria.create({
      data: {
        idUsuario,
        idRegional,
        accion,
        tablaAfectada,
        descripcion,
      },
    });
  } catch (err) {
    console.error('Error registrando auditoría:', err);
  }
}
