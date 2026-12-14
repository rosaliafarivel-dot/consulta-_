import { Request, Response } from 'express';
import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { usuarioDocumento, isGestorUser } from '../middlewares/auth';
import { prisma } from '../utils/prisma';

// Los adjuntos antiguos están en archivos/ y las altas nuevas en uploads/.
// Exigir siempre un registro vinculado a la persona o regional autorizada.
export async function entregarDocumento(req: Request, res: Response) {
  const id = usuarioDocumento(req);
  if (!id) return res.sendStatus(401);
  const usuario = await prisma.usuario.findUnique({
    where: { id }, include: { rol: true },
  });
  if (!usuario?.activo) return res.sendStatus(403);
  const partes = req.params.ruta;
  if (!Array.isArray(partes) || !['archivos', 'uploads'].includes(partes[0]) ||
      partes.some(p => !p || p.startsWith('.') || /[\\/:\0]/.test(p))) return res.sendStatus(404);
  const rutaArchivo = partes.join('/');
  const gestor = isGestorUser({ ...usuario, rol: usuario.rol.nombre });
  const personal = ['administrador', 'super administrador', 'recursos humanos', 'rrhh', 'supervisor']
    .includes(usuario.rol.nombre.toLowerCase());
  if (!gestor && !(personal && usuario.idRegional) && !usuario.idEmpleado) return res.sendStatus(403);
  const alcance = gestor ? {} : personal && usuario.idRegional
    ? { idRegional: usuario.idRegional } : { idEmpleado: usuario.idEmpleado! };
  const detalle = { ...alcance, rutaArchivo };
  const select = { id: true };
  const autorizado =
    await prisma.fileDocumento.findFirst({ where: { rutaArchivo, expediente: alcance }, select }) ||
    await prisma.contrato.findFirst({ where: { ...alcance, archivoRuta: rutaArchivo }, select }) ||
    await prisma.adendaContrato.findFirst({ where: detalle, select }) ||
    await prisma.vacacion.findFirst({ where: detalle, select }) ||
    await prisma.bajaMedica.findFirst({ where: detalle, select }) ||
    await prisma.bienesRentasCumpleanos.findFirst({ where: detalle, select }) ||
    await prisma.documento.findFirst({ where: { rutaArchivo, empleado: gestor ? {} :
      personal && usuario.idRegional ? { idRegional: usuario.idRegional } : { id: usuario.idEmpleado! } }, select });
  if (!autorizado) return res.sendStatus(404);
  const archivo = await realpath(rutaArchivo).catch(() => null);
  if (!archivo?.startsWith(path.resolve(partes[0]) + path.sep)) return res.sendStatus(404);
  res.set('Cache-Control', 'private, no-store');
  if (!/\.(pdf|png|jpe?g|webp|gif)$/i.test(archivo)) res.attachment(path.basename(archivo));
  return res.sendFile(archivo);
}
