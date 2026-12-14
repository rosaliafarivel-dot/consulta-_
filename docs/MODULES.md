# Módulos

> Inventario verificado por carpetas/rutas el 2026-12-08. "Páginas" = archivos `*.page.ts` en el feature. La madurez funcional de cada módulo es **[POR CONFIRMAR]** salvo Cotizaciones.

## Frontend (`frontend/src/app/features/`, 35 módulos)
| Ruta | Feature | Páginas | Notas |
|---|---|---|---|
| `/login` | `auth` | 1 | Pública |
| `/landing`, `/perfil` | `landing`, `perfil` | 1, 1 | |
| `/seguridad`, `/configurar` | `seguridad`, `configurar` | 5, 4 | Usuarios/roles/permisos |
| `/afiliacion` | `afiliacion` | 14 | Personas, empresas, afiliaciones |
| `/fichaje` | `fichaje` | 7 | Nativo Angular (`mdl_id = 41`); reutiliza `ReservaVistasModule` y `PersonalSaludVistasModule` + Socket.IO |
| `/reserva-fichas`, `/consulta-externa` | | 11, 9 | Dictado IA/voz en consulta |
| `/cotizaciones` | `cotizaciones` | 7 | **Ver §Cotizaciones** |
| `/portal-empleador`, `/verificar/documento/:uuid` | dentro de `cotizaciones/` | — | Públicas, paleta propia |
| `/farmacia` (absorbe `/farmadoc`), `/almacenes`, `/almacen-medicamentos`, `/inventario-institucional` | | 14, 14, 7, 10 | |
| `/cafeteria`, `/vehiculos` (absorbe `/ambulancias`), `/activos` | | 9, 9, 9 | |
| `/examenes-diagnostico/laboratorio`, `/examenes-diagnostico/imagenologia` | | 7, 6 | |
| `/emergencias`, `/internacion`, `/quirurgico`, `/uti` | | 7, 8, 8, 5 | |
| `/historia-clinica`, `/vacunacion`, `/banco-sangre`, `/epidemiologia`, `/trabajo-social`, `/enfermeria` | | 6, 3, 3, 2, 2, 11 | `enfermeria_exclusiva` solo accede a `/enfermeria` |
| `/asuss` | `asuss` | 6 | Reportes normativos |
| `/personal-salud`, `/rrhh` | | 3, 1 | |
| (sin ruta propia) | `odontologia` (1 página) | | Probable uso embebido **[POR CONFIRMAR]** |

## Backend (`backend/src/modules/`, base `/api/…`)
`auth`, `modulos`, `permisos`, `roles`, `usuarios`, `api-tokens`, `establecimientos`, `especialidades`, `consultorios`, `medicos`, `enfermeras`, `diagnosticos`, `medicamentos`, `almacenes` (+ `ingresos`, `remisiones`, `stock`, `transferencias`, `proveedores`, `bajas`, `inventarios`, `bitacora`), `empresas`, `planillas`, `cotizaciones`, `bajas`, `personas`, `afiliaciones`, `relaciones-familiares`, `validacion-identidad`, `padron`, `padron-legado`, `fichas` (`fichas-especialidad`), `reservas`, `planificaciones`, `ausencias`, `interconsultas`, `prescripciones`, `inventarios`, `reacciones-adversas`, `internacion`, `emergencias`, `quirurgico`, `laboratorio`, `imagenologia`, `uti`, `historia-clinica`, `notas-consulta`, `asuss`, `productividad`, `ia`, `archivos`, `ambulancias`, `servicios-ambulancia`, `trabajo-social`, `hl7`, `farmacia`, `vacunacion`, `odontologia`, `banco-sangre`, `epidemiologia`, `consentimientos-procedimiento`, `enfermeria`, `inventario-institucional`, `almacen-medicamentos`, `farmadoc`, `activos`, `cafeteria`, `vehiculos`, `conductores`, `asignaciones-vehiculo`, `salidas-vehiculo`, `talleres-vehiculo`, `repuestos-vehiculo`, `mantenimientos-vehiculo`, `rrhh`, `rrhh-empleados`, `incapacidades`, `formularios`, `lotes` (`/api/lotes-desvinculacion`), interop (`/interop/v1`, `/fhir`, `/dicomweb`), `trazabilidad-documental`, `gestion-planillas`, `validacion-planillas`, `recibos`, `tesoreria`, `dicom`, `fhir`, `interop`. (Algunos directorios no aparecen montados en `app.js`, p. ej. `recibos`, `tesoreria`, `rrhh-empleados`: **[POR CONFIRMAR]** si se montan indirectamente.)

## Cotizaciones, Mora y Portal (foco)

### Frontend `features/cotizaciones/`
| Ruta | Pantalla | Código |
|---|---|---|
| `/cotizaciones/planillas` | Ventanilla de recepción y gestión (también seguimiento) | `planillas/planillas.page.ts`, `seguimiento-planillas.component.ts`, `gestion-planillas.service.ts` |
| `/cotizaciones/reportes-generales` (alias `matriz`, `matriz-general`) | Matriz general, Kárdex, Estado de ingresos, Detalle Mora | `matriz-general/{matriz,kardex,estado-ingresos,detalle-mora}` |
| `/cotizaciones/matriz/consulta-anterior` | Matriz anterior | `matriz/matriz.page.ts` |
| `/cotizaciones/convenios` | Convenios, amortización, notas de aviso/cargo/informes | `convenios/convenios.page.ts` |
| `/portal-empleador` | Portal (login, inicio, nueva declaración, mis declaraciones, validación, notificaciones, guía, reglamento, notaría) | `portal-empleador/portal-empleador.page.ts`, `services/portal-documentos-pdf.service.ts` |
| `/verificar/documento/:uuid` | Verificador público | `verificar-documento/` |

### Backend
- `modules/cotizaciones/`: rutas en `cotizaciones.routes.js` — routers `porEmpresa` (`/api/empresas/:empresaId/cotizaciones`), `general` (`/api/cotizaciones`), `portalEmpleador` (`/api/portal-empleador`). Servicios: `cotizaciones.service.js` (~163 KB, núcleo), `detalle-mora.service.js`, `mora-periodos.js`, `portal-empleador-periodos.service.js`, `seguimiento-planillas.service.js`, `notificaciones-mora/` (con canales y scheduler).
- `modules/gestion-planillas/`: `gestion.routes.js`, `estado-ingresos.routes.js`, `kardex.routes.js`, `matriz-general.routes.js`, `acceso-portal.js`, `recepcion.js`, `recibos.js`, `tiempo-real.js`, `representante-pagador.js`, `portal-integracion.service.js`.
- `modules/validacion-planillas/`: `routes.js` (montado en `/api/portal-empleador/validacion-planillas`), `convalidacion.js`, `conciliacion.js`, `excel.js`, `afiliaciones.js`, `sigep.js`, `borradores.js`, `documento-salarial.js`.
- `modules/trazabilidad-documental/`: `documentos.service.js`, `documentos.routes.js` (`publica`, `interna`, `portal`), `control-emision.js`, generadores `convenios.js`, `mora.js`, `portal.js`, `reportes.js`, `html-pdf.js`, `documentos-pdf.js`.

### Endpoints
La lista vigente se obtiene de `cotizaciones.routes.js` (no copiar listas largas aquí). `ESTADO_ACTUAL_SISTEMA.md` es histórica. Observación: endpoints de plantilla OVT/`pre-declarar-excel` del portal mencionados allí **no aparecieron** en la lectura de rutas actual del `portalEmpleador`; **[POR CONFIRMAR]**.

## Pruebas por módulo
Backend: 109 archivos `*.test.js` (cotizaciones, gestion-planillas, trazabilidad, sincronización, middleware, utils…). Frontend: 32 `*.spec.ts` (`planillas.page.spec.ts`, `portal-empleador.page.spec.ts`, `matriz.page.spec.ts`, …).
