# Segmentación del Portal del Empleador

Afiliaciones administra el tipo de empleador en la ficha de empresa. Prisma lo expone como `Empresa.tipoEmpleador`, que corresponde a `empresas.mpr_tipo_empleador`. El campo `mpr_sector` identifica la actividad económica y se usa para otros fines institucionales.

## Sesión y permisos

El Portal valida la credencial y consulta la empresa vinculada a `AccesoPortal.empresaId`. La respuesta de inicio de sesión incluye `empresa.contextoEmpresa` con `PUBLICO`, `PRIVADO` o `null`. Cada petición autenticada obtiene el contexto desde la ficha actual de Afiliaciones. Angular consulta `GET /api/portal-empleador/sesion` al recargar para recuperar esa misma información. La barra superior permanece visible en Inicio, el asistente y Mis declaraciones.

El rol de autenticación sigue siendo `PORTAL_EMPLEADOR`. La API continúa verificando la titularidad de cada recurso y los bloqueos vigentes. La edición de empresas de Afiliaciones requiere una sesión institucional. Un tipo vacío, desconocido o fuera de esta segmentación se muestra como **REVISAR TIPO EN AFILIACIONES** y conserva las operaciones comunes. Ambos segmentos usan el mismo asistente, historial y reglas de declaración.

## Funciones exclusivas futuras

Para una operación exclusiva, la ruta de Express debe aplicar la política correspondiente después de autenticar y comprobar la titularidad. La política debe evaluar `req.portal.contextoEmpresa` junto con el rol y los permisos aplicables a la operación. Un contexto `null` queda fuera de cualquier función exclusiva. En Angular, use `empresaActiva.contextoEmpresa` para mostrar la opción correspondiente y reutilice los componentes del flujo común. La API debe aplicar la misma restricción aunque se invoque la ruta directamente.

## Empresas ficticias

Las cuentas se cargan mediante `npm run seed:portal-segmentacion` desde `backend/`, con `DATABASE_URL` apuntando a una base local de demostración cuyo nombre empiece por `integra_portal_qa_`. La base debe tener el esquema actual. El script crea la empresa, un titular de prueba, su afiliación activa y el acceso patronal. Si detecta registros que no coinciden con sus datos de prueba, informa el conflicto.

| Tipo | Empresa | N.º patronal | Contraseña de prueba |
|---|---|---|---|
| Pública | Instituto Público Ficticio de Vialidad QA | `900-01-9801` | `configuración local QA` |
| Pública | Agencia Pública Ficticia de Caminos QA | `900-01-9802` | `configuración local QA` |
| Privada | Servicios Privados Ficticios de Caminos QA | `900-01-9803` | `configuración local QA` |

En este equipo las cuentas están instaladas en `integra_portal_qa_segmentacion`. El dependiente de cada empresa está afiliado desde el primer día del mes anterior a la ejecución del seed. El seed genera las contraseñas en `.local/portal-qa-accesos.json`. Para habilitar sus accesos rápidos, compile el frontend en modo desarrollo y ejecute `node scripts/servir-portal-qa.cjs` desde `backend/` con la misma base QA. El servidor escucha en loopback.

## Validación

En Edge se verificaron las tres cuentas en Inicio, Mis declaraciones y los cinco pasos del asistente. Se comprobó el indicador en escritorio y móvil, con cambio de tema y recarga. Las cuentas pública `900-01-9801` y privada `900-01-9803` presentaron sus declaraciones de noviembre de 2026 en la base QA y generaron los CUT `NTC-LP-26-000020` y `NTC-LP-26-000021`. La cuenta `900-01-9802` quedó disponible para presentar ese período.

Pasaron las 28 pruebas de rutas de Cotizaciones y las 46 pruebas de la página del Portal. La compilación global de Karma encuentra errores previos en `carnet.util.spec.ts`, por lo que las pruebas del Portal se ejecutaron con una configuración acotada a su archivo de pruebas.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `backend/src/modules/gestion-planillas/acceso-portal.js` | Deriva el contexto de Afiliaciones en la sesión patronal y en las peticiones autenticadas. |
| `backend/src/modules/cotizaciones/cotizaciones.routes.js` | Expone el perfil autenticado para recuperar la sesión. |
| `backend/src/modules/cotizaciones/cotizaciones.routes.test.js` | Cubre ambos segmentos, el contexto ausente, la recuperación y el límite de edición. |
| `backend/scripts/sembrar-segmentacion-portal.cjs` y `backend/package.json` | Generan las cuentas, fichas y afiliaciones ficticias en una base QA local. |
| `frontend/src/app/core/models/empresa-portal.model.ts` y `frontend/src/app/core/services/cotizaciones.service.ts` | Definen el contrato Angular y la consulta del perfil. |
| `frontend/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.ts` y `.page.spec.ts` | Recuperan la clasificación vigente y verifican su representación en la navegación. |
| `frontend/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.html` y `portal-empleador.material.scss` | Muestran el indicador centrado con los estilos Glassmorphism del Portal. |
