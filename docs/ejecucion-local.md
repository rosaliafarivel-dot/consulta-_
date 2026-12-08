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

Cuando la base está vacía, restaura `backend/prisma/backup_integra.sql` en una transacción. Este respaldo incluye la copia compartida del 20/11/2026, los usuarios de INTEGRA y las cuatro empresas demo con sus contraseñas de equipo. Después aplica las migraciones pendientes y sincroniza el esquema actual. La guía [Base compartida](BASE-COMPARTIDA.md) explica la restauración en una base independiente cuando ya hay datos locales.

Al volver a ejecutarlo conserva los datos y reutiliza los servicios que ya están respondiendo. Los procesos iniciados por el lanzador quedan en segundo plano. La configuración, los datos y los registros están excluidos de Git mediante `.local/`; `backend/.env` también está excluido.

## Registros y acceso

En el Portal local, **¿Probar con cuentas de demostración?** muestra las cuentas patronales del respaldo compartido que están activas y conservan su contraseña de demostración. El iniciador local habilita esta opción. Para iniciar el backend manualmente, defina `PORTAL_ACCESOS_DEMO=1` en el entorno del proceso. El acceso rápido requiere una conexión local y se desactiva en producción.

- `.local/postgres.log`
- `.local/backend.log`
- `.local/frontend.log` cuando el frontend es iniciado por el lanzador.

Los accesos institucionales y patronales comunes se encuentran en `backend/demo/accesos-demo.json`. La restauración configura la clave de sellado de los recibos demo; cada máquina mantiene su propia contraseña PostgreSQL y su propio JWT. Los archivos de entorno del frontend se crean desde su plantilla si faltan.

## Verificación realizada

- Restauración de la copia compartida: 113 tablas, 7 usuarios, 5 empresas, 33 personas, 30 afiliaciones, 11 expedientes y 5 recibos.
- HTTP 200 en el frontend, salud del backend y consultas del portal a través del proxy de Angular.
- Nómina automática e historial consultados desde el backend.
- Descarga de plantilla OVT: archivo Excel de 11.661 bytes.
- Inicio de sesión de los 7 usuarios institucionales y las 4 cuentas patronales demo: HTTP 200. Los 5 recibos se recuperan con sello válido de desarrollo.

Esta comprobación no envió declaraciones ni modificó contraseñas de usuarios. Las integraciones externas opcionales (IA y servicios institucionales externos) requieren sus propias credenciales si se desean utilizar.
