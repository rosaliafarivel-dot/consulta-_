# Revisión QA del sistema — 16 de noviembre de 2026

Base: `35623eb`, rama `integracion/portal-y-planillas-20261111`.
Aplicación revisada: Angular/Ionic, Express, Prisma y PostgreSQL local.

## Fallos reproducidos y corregidos

| Hallazgo | Corrección y regresión |
| --- | --- |
| JSON dañado en almacenamiento local interrumpía la lectura de sesión | `StorageService` descarta la entrada dañada y devuelve `null`; pruebas de recuperación y conservación de valores válidos. |
| Sesiones patronales incompletas abrían el dashboard sin empresa o token | Se valida token no vacío e identificador numérico positivo antes de restaurar; se prueban cinco entradas inválidas y sesiones válidas con/sin cambio obligatorio de contraseña. |
| Respuestas 401 atrasadas cerraban una sesión recién renovada | El interceptor solo invalida la sesión cuyo token produjo la petición; regresiones independientes para portal y sesión institucional. |
| Varias peticiones fallidas abrían varios avisos de expiración | La primera respuesta invalida la sesión patronal; las siguientes no repiten el evento. |
| Coincidencias parciales del prefijo API recibían credenciales | Se comprueban límites de ruta, excluyendo query y fragmento; el login patronal con query tampoco recibe ni invalida el token anterior. |
| JSON inválido, cuerpos excesivos y errores de subida respondían 500 | Respuestas 400/413 con códigos y mensajes en español. Los errores de JSON no registran el cuerpo recibido, que podría contener credenciales. Se conservan conflictos de negocio y errores internos reales. |

Las nuevas pruebas reprodujeron los fallos antes de aplicar las correcciones.
También se eliminó un ciclo de vida vacío, se hicieron explícitas las comprobaciones de `null`/`undefined` y se renombró el evento de dictado a `errorVoz`, actualizando sus cuatro consumidores.

El lint permite tanto inyección por constructor como `inject()`, coherente con el código existente. Esto resuelve 376 observaciones de preferencia de estilo sin migrar innecesariamente todos los componentes. Las demás reglas permanecen activas.

## Dependencias

- Angular y compilador: **20.3.35**; CLI y herramientas de compilación: **20.3.43**. Se conserva la versión principal 20.
- Capacitor Android: **8.4.3**, compatible con Core 8.4.0; DOMPurify: **3.4.18**.
- Backend: parches compatibles de Express, Multer, body-parser, proxy-addr y otras dependencias; Zod **4.6.7**, con validación real de rutas en las pruebas de integración.
- SheetJS: **0.20.3** desde la [distribución oficial documentada](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/). Su tarball y huella de integridad quedan fijados en el lockfile.
- ExcelJS conserva su versión 4.4.0 y utiliza UUID 11 mediante un override acotado a esa dependencia; `qs` exige una versión corregida.
- El árbol del frontend se resolvió en una carpeta temporal aislada y se instaló con `npm ci`, sin omitir la validación de peers. Los lockfiles están versionados.

## Verificación final

| Control | Resultado |
| --- | --- |
| Backend con integración PostgreSQL | **438 pruebas, 37 suites aprobadas**, sin omisiones |
| Frontend en Edge Headless | **119 pruebas aprobadas** |
| Lint completo | Sin errores |
| Compilación de producción | Correcta, código de salida 0 |
| `npm audit --omit=dev --json` del backend | 0 vulnerabilidades conocidas reportadas |
| `npm audit --omit=dev --json` del frontend | 0 vulnerabilidades conocidas reportadas |
| Árbol de dependencias del frontend | `npm ls --depth=0` correcto |
| API reiniciada con la corrección | JSON inválido en `/api/auth/login` devuelve 400 y `json_invalido` |

La integración usa esquemas efímeros `gp_test_*` y datos aislados. Incluye pagos parciales, recibos, boletas complementarias, declaraciones concurrentes, idempotencia, autorización entre empresas y sincronización. No se registraron pagos ni declaraciones de prueba en los expedientes reales.

## Alcance y pendientes

Las pruebas reducen riesgos en los escenarios cubiertos; no garantizan ausencia absoluta de fallos. No se midió cobertura de código ni se realizó carga masiva. Las pruebas financieras usan proveedores UFV controlados y no garantizan disponibilidad del BCB.

La revisión visual adicional con Computer Use quedó bloqueada porque la herramienta no pudo identificar con certeza la URL de Edge. Sí se ejecutaron los componentes y sus plantillas en Edge Headless. No se validó el empaquetado nativo Android.

El audit completo todavía reporta dependencias de desarrollo: 26 avisos moderados en frontend y 8 avisos bajos/moderados en backend. No se aplicaron degradaciones de Jest ni actualizaciones mayores forzadas para ocultarlos. La compilación también conserva avisos no bloqueantes de Sass, tamaño de estilos y módulos CommonJS.

## Reproducción

Desde `integra/`, con configuración local y PostgreSQL disponibles:

```powershell
npm.cmd --prefix ../backend run test:integration
$env:CHROME_BIN='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm.cmd test -- --configuration=ci --browsers=ChromeHeadless --reporters=dots
npm.cmd run lint
npm.cmd run build -- --progress=false
npm.cmd audit --omit=dev
npm.cmd --prefix ../backend audit --omit=dev
```

No se requieren migraciones de base de datos para estos cambios. La API debe reiniciarse y el frontend recompilarse para utilizarlos. No se incluyen secretos, logs, bases de datos ni el lockfile vacío de la raíz del repositorio.
