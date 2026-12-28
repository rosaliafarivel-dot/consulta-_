# INTEGRA

Proyecto organizado en dos aplicaciones:

```text
INTEGRA/
├── backend/       API Express y Prisma
├── frontend/      aplicación Ionic y Angular
├── respaldo/      copias originales, conservadas por seguridad
├── iniciar-integra.bat
└── instalar-dependencias.bat
```

## Requisitos

- Node.js y npm instalados.
- PostgreSQL iniciado en localhost.
- El archivo `backend/.env` configurado con la base de datos `integra`.

## Primera instalación o reparación de dependencias

Ejecuta `instalar-dependencias.bat`. Instala las dependencias que falten y genera Prisma Client. No ejecuta migraciones ni modifica la base de datos.

## Iniciar INTEGRA

Haz doble clic en `iniciar-integra.bat`. Abre una ventana para cada aplicación:

- Frontend: http://localhost:4211
- Backend: http://localhost:3011

El iniciador comprueba esos puertos y omite el servicio cuyo puerto ya esté ocupado para evitar iniciar una copia duplicada.

## Comandos manuales

En dos terminales distintas:

```powershell
cd C:\Users\Ricardo\Documents\INTEGRA\backend
npm start
```

```powershell
cd C:\Users\Ricardo\Documents\INTEGRA\frontend
ionic serve
```

Para aplicar migraciones Prisma de forma explícita, desde `backend` ejecuta `npm run prisma:deploy`. El arranque normal no aplica migraciones automáticamente.

## Importante

El frontend vigente es `frontend`; el backend vigente es `backend`. No uses las carpetas archivadas para iniciar ni editar el proyecto.

`respaldo/frontend-original` conserva la carpeta `integra` anterior. `respaldo/ai-integra-2.0-main` conserva el paquete original recibido. Ninguna se utiliza para iniciar la aplicación.

<!-- deploy-check -->
