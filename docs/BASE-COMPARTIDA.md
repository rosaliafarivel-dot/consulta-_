# Base compartida de desarrollo y accesos del equipo

El repositorio incluye una copia completa de la base local de demostración en `backend/prisma/backup_integra.sql.gz`. La exportación vigente (`2026-12-09`) contiene **3 empresas de prueba, 48 personas, 13 planillas, 12 recibos, 5 accesos internos de INTEGRA y 3 accesos del Portal del Empleador** (escenarios: mora con proceso coactivo, mora de 1 mes y al día con pago pendiente).

`backend/demo/base-compartida.manifest.json` registra la fecha, el SHA-256 del respaldo y el conteo exacto de cada tabla. Los accesos rápidos locales del Portal se alimentan desde `backend/demo/accesos-demo.json` (y opcionalmente `.local/portal-pruebas-accesos.json` / `.local/portal-qa-accesos.json`).

## Empresas de prueba vigentes

| Escenario | Empresa (`PRIVADO`) | N° Patronal | NIT |
|---|---|---|---|
| Mora y proceso coactivo | Constructora Andina Coactivo S.R.L. (Prueba) | `910-01-0001` | `9901010011` |
| Solo mora de 1 mes | Comercial Altiplano Mora 1 Mes S.R.L. (Prueba) | `910-01-0002` | `9901010022` |
| Al día con pago pendiente | Servicios Digitales Horizonte S.R.L. (Prueba) | `910-01-0003` | `9901010033` |

Las credenciales de demostración se conservan en `backend/demo/accesos-demo.json` exclusivamente para desarrollo local. Cada equipo genera por separado la contraseña técnica de PostgreSQL y el JWT del servidor. Las claves privadas del equipo de origen y las API keys externas no se incluyen.

## Instalación nueva en Windows

Requisitos: Node.js y PostgreSQL 18 instalados. Desde `integra/`:

```powershell
npm.cmd ci
npm.cmd --prefix ../backend ci
..\iniciar-local.cmd
```

El iniciador prepara una instancia PostgreSQL del proyecto en 5433, crea `integra` si falta y restaura la copia compartida **solo si la base está vacía**. Configura la clave de sellado de la copia demo y conserva una contraseña técnica y un JWT propios de cada instalación. También genera los archivos locales de entorno del frontend desde la plantilla si faltan, aplica las migraciones pendientes y arranca backend y frontend.

- Portal: http://localhost:4211/portal-empleador
- INTEGRA: http://localhost:4211/login
- API: http://localhost:3011/api/health

La base ya contiene usuarios y datos de demostración. No hace falta ejecutar `seed`, `seed:qa` ni `seed:demo` después de restaurarla.

## Equipos que ya tienen datos locales

El iniciador conserva una base existente. Para probar la copia compartida en una **base independiente**, manteniendo los datos actuales, desde `integra/`:

```powershell
npm.cmd --prefix ../backend run demo:restaurar -- --database integra_demo_equipo
```

El comando usa la conexión PostgreSQL local de `backend/.env`, crea `integra_demo_equipo` y comprueba el SHA-256 y todos los conteos. Si ese destino ya contiene datos, se detiene sin borrarlos. Se puede elegir otro nombre con prefijo `integra_demo_`.

Guarda una configuración específica en `.local/demo-compartida/backend.env`, con un nuevo JWT y la clave demo de recibos. `backend/.env` y la base anterior se conservan. Para usar la copia, cerrar el backend que ocupa 3011 e iniciar:

```powershell
npm.cmd --prefix ../backend run start:demo
```

En otra terminal, desde `integra/`:

```powershell
npm.cmd start
```

El frontend sigue usando `/api` y su proxy al backend 3011. Si 4211 ya estaba activo, se puede reutilizar ese frontend. Para volver a la base anterior, cerrar el backend demo y ejecutar el backend habitual con `npm.cmd --prefix ../backend start`.

## Recibos portables y claves técnicas

El sello de los recibos originales dependía de una clave privada local. El exportador trabaja en una base temporal y prepara allí nuevos sellos y PDF con la clave pública de desarrollo de `backend/demo/configuracion-demo.json`. Los usuarios, hashes de acceso, importes, decisiones, períodos y referencias se conservan. La base de origen y sus documentos no se modifican.

La copia de desarrollo verifica sus recibos con `RECIBO_SELLADO_CLAVE`; la autenticación JWT usa un secreto diferente generado en cada equipo. Así se pueden recuperar los PDF y las complementarias sin compartir el JWT ni la contraseña de PostgreSQL del autor. Esta adaptación identifica una copia de demostración; no acredita sellos de una instalación productiva.

## Actualizar la copia compartida

En la máquina que conserva la base local `integra` y las credenciales de la demo:

```powershell
npm.cmd --prefix ../backend run demo:exportar
```

El exportador toma un `pg_dump` consistente de `public`, prepara los sellos en una copia temporal, actualiza respaldo/manifiesto/accesos y restaura el SQL en otra base temporal. Comprueba todas las tablas, los siete inicios de sesión institucionales, cuatro accesos patronales, los cinco recibos y Matriz. Las bases temporales se eliminan al terminar; el origen se mantiene intacto. La exportación exige que las claves locales conocidas sigan coincidiendo con sus hashes.

`PG_BIN` permite elegir otra ubicación de las herramientas PostgreSQL. El respaldo SQL tiene finales de línea LF y un manifiesto de integridad que se conserva al clonar con Git.

Git comparte una **instantánea**: las operaciones que cada colaborador realice después pertenecen a su propia base. Para establecer otra base común hay que exportar y restaurar una nueva instantánea, o configurar un servidor de base de datos compartido por separado.
