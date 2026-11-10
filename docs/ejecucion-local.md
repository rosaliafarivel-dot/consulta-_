# Ejecutar INTEGRA localmente en Windows

Desde la carpeta del proyecto:

```powershell
.\iniciar-local.cmd
```

El comando utiliza Node.js y PostgreSQL instalados en el equipo. Las dependencias del frontend y backend ya están instaladas según sus archivos de bloqueo.

## Direcciones

- Portal del empleador: http://localhost:4211/portal-empleador
- Acceso al sistema INTEGRA: http://localhost:4211/login
- Estado del backend: http://localhost:3011/api/health
- PostgreSQL del proyecto: `127.0.0.1:5433`, base `integra`.

## Preparación automática

El script crea una instancia PostgreSQL exclusiva para este proyecto en `.local/postgres`, con autenticación por contraseña y escucha en loopback. Genera contraseñas locales aleatorias y configura `backend/.env`. No modifica el servicio PostgreSQL preexistente del equipo.

Cuando la base está vacía, restaura `backend/prisma/backup_integra.sql` en una transacción. Después aplica las migraciones incluidas y sincroniza el esquema Prisma actual, que contiene modelos posteriores al respaldo. No utiliza reinicios de base ni aceptación automática de pérdida de datos.

Al volver a ejecutarlo conserva los datos y reutiliza los servicios que ya están respondiendo. Los procesos iniciados por el lanzador quedan en segundo plano. La configuración, los datos y los registros están excluidos de Git mediante `.local/`; `backend/.env` también está excluido.

## Registros y acceso

- `.local/postgres.log`
- `.local/backend.log`
- `.local/frontend.log` cuando el frontend es iniciado por el lanzador.

El acceso administrativo utiliza las credenciales incluidas en `integra/src/assets/data/usuarios.json`, que coinciden con el respaldo restaurado. El portal conserva sus accesos de demostración y su flujo de primer ingreso existentes.

## Verificación realizada

- Conexión directa a PostgreSQL: 5 usuarios, 4 empresas y 10 personas restaurados.
- HTTP 200 en el frontend, salud del backend y consultas del portal a través del proxy de Angular.
- Nómina automática e historial consultados desde el backend.
- Descarga de plantilla OVT: archivo Excel de 11.661 bytes.
- Inicio de sesión administrativo, consulta de sesión y establecimientos: HTTP 200.

Esta comprobación no envió declaraciones ni modificó contraseñas de usuarios. Las integraciones externas opcionales (IA y servicios institucionales externos) requieren sus propias credenciales si se desean utilizar.
