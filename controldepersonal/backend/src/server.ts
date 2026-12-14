import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';

import authRoutes from './routes/auth.routes';
import dashboardRoutes from './routes/dashboard.routes';
import empleadosRoutes from './routes/empleados.routes';
import movimientosRoutes from './routes/movimientos.routes';
import contratosRoutes from './routes/contratos.routes';
import fileRoutes from './routes/file.routes';
import vacacionesRoutes from './routes/vacaciones.routes';
import bajasRoutes from './routes/bajas.routes';
import usuariosRoutes from './routes/usuarios.routes';
import sistemaRoutes from './routes/auditoria.routes';
import adendasRoutes from './routes/adendas.routes';
import miRoutes from './routes/mi.routes';
import regionalesRoutes from './routes/regionales.routes';

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));
app.use('/archivos', express.static(path.join(process.cwd(), 'archivos')));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Control de Personal API (Node + TypeScript + Prisma + PostgreSQL)' });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/empleados', empleadosRoutes);
app.use('/api/movimientos', movimientosRoutes);
app.use('/api/contratos', contratosRoutes);
app.use('/api/file', fileRoutes);
app.use('/api/vacaciones', vacacionesRoutes);
app.use('/api/bajas-medicas', bajasRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/sistema', sistemaRoutes);
app.use('/api/adendas', adendasRoutes);
app.use('/api/mi', miRoutes);
app.use('/api/regionales', regionalesRoutes);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Error interno del servidor' });
});

app.listen(PORT, () => {
  console.log(`Control de Personal API corriendo en http://localhost:${PORT}`);
});
