import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { entregarDocumento } from './routes/documentos';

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

export const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null, imgSrc: ["'self'", 'data:', 'blob:'] } } }));
const origins = (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
const frontend = path.resolve(__dirname, '../../frontend/dist/frontend/browser');
app.use('/personal-app', express.static(frontend, { redirect: false }));
app.get('/personal-app/{*ruta}', (_req, res) => res.sendFile(path.join(frontend, 'index.html')));

const api = express.Router();
api.get('/documentos/*ruta', entregarDocumento);

api.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Control de Personal API (Node + TypeScript + Prisma + PostgreSQL)' });
});

api.use('/auth', authRoutes);
api.use('/dashboard', dashboardRoutes);
api.use('/empleados', empleadosRoutes);
api.use('/movimientos', movimientosRoutes);
api.use('/contratos', contratosRoutes);
api.use('/file', fileRoutes);
api.use('/vacaciones', vacacionesRoutes);
api.use('/bajas-medicas', bajasRoutes);
api.use('/usuarios', usuariosRoutes);
api.use('/sistema', sistemaRoutes);
api.use('/adendas', adendasRoutes);
api.use('/mi', miRoutes);
api.use('/regionales', regionalesRoutes);

app.use(['/api', '/personal-api'], api);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

if (require.main === module) app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
  console.log(`Control de Personal API corriendo en http://localhost:${PORT}`);
});
