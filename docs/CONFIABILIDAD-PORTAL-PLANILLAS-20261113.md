# Correcciones y pruebas conjuntas de Portal e INTEGRA

Fecha: 13 de noviembre de 2026. Base de trabajo: `9b0c1c4`, rama `integracion/portal-y-planillas-20261111`. Cambios locales, sin publicación ni despliegue remoto.

Este informe actualiza el [informe del 12 de noviembre](INTEGRACION-TIEMPO-REAL-20261112.md). La aplicación real utiliza Angular/Ionic, Express, Prisma y PostgreSQL. La descripción antigua de datos exclusivamente estáticos no corresponde a estos dos módulos.

## Hallazgos corregidos

| Problema reproducido | Corrección | Evidencia de regresión |
|---|---|---|
| Acceso con contraseñas universales o sin contraseña mediante NIT parcial | Se exige la contraseña real verificada con bcrypt y coincidencia exacta del identificador; se eliminan accesos rápidos demo y creación implícita de cuentas | Login válido, claves universales, contraseña vacía, NIT parcial y acceso entre empresas |
| Cambio de contraseña mostraba éxito con clave actual incorrecta | El error del servidor se propaga; la interfaz exige una sesión nueva confirmada | Contraseña incorrecta devuelve 403; cambio real invalida el token anterior; respuesta incompleta no abre el dashboard |
| Una declaración rechazada ofrecía editar, pero impedía reenviar | Se abre una nueva versión sólo después de un rechazo registrado; el expediente anterior permanece inmutable | Rectificación, código nuevo, dos versiones en historial, conservación de nómina y decisión originales |
| Aprobación no actualizaba la planilla de origen ni la matriz | Decisión, estado de planilla, recibo y matriz se confirman juntos | Pago exacto deja APROBADA, matriz VIGENTE y deuda cero; el Portal refleja la decisión |
| Empresas simultáneas obtenían el mismo NTC y errores 500 | Bloqueo transaccional por regional/gestión para reservar el correlativo; considera también códigos de versiones archivadas | 12 empresas concurrentes: 12 respuestas 201 y 12 códigos distintos |
| Reintentos idénticos se bloqueaban o dependían nuevamente del proveedor UFV | Recuperación del resultado original por clave y huella del contenido, antes de consultar UFV; segunda verificación dentro de la transacción | Reintento exacto devuelve el mismo resultado con UFV fuera de servicio; contenido distinto devuelve 409; doble envío simultáneo crea un único expediente |
| El pago parcial se rechazaba | Se acepta un monto positivo hasta el total, se registra lo efectivamente pagado y se conserva la diferencia | Total Bs 330, pago Bs 300: recibo por Bs 300, boleta complementaria y saldo Bs 30; sobrepago y pago cero rechazados |
| Descarga de recibo respondía 501 | Se generan y guardan PDF del recibo y, si corresponde, de la complementaria en la transacción de aprobación | PDF válido, descarga interna y por la propia empresa, 404 para otra empresa; registros inmutables y sello verificado |
| Clonación perdía sexo, fechas y conceptos salariales | Se reutiliza la nómina completa persistida del período anterior; se recalculan los totales | Identidad, fechas civiles, jornada, bonos y nivelación preservados |
| Diferentes módulos calculaban distintos vencimientos en fin de semana | Se comparte la función de último día laborable del mes siguiente | Casos de fin de mes, año y fin de semana en reglas, seguimiento y períodos |
| El navegador podía reducir recargos modificando parámetros | Tasa desde configuración del servidor, salario desde la nómina normalizada, gastos judiciales sin entrada libre; campos de consulta en la interfaz | Solicitudes manipuladas mantienen el mismo resultado; campos de consulta de sólo lectura |

También se corrigió la preparación de pruebas de integración: incluye `matriz_control_aportes`, secuencias independientes y todas las migraciones necesarias. Los esquemas temporales se eliminan al finalizar, incluso si falla su preparación. Sólo se admiten conexiones a PostgreSQL local.

Se añadieron controles para que un pago parcial no aparezca como «al día» ni «sin pendientes». Un doble envío simultáneo de la misma decisión recupera el mismo recibo; cambiar el contenido o la identidad de ese intento sigue produciendo conflicto.

## Resultados y alcance de las pruebas

- Backend: **432 pruebas aprobadas, 36 suites**, sin pruebas omitidas en la ejecución de integración.
- Interfaz: **103 pruebas aprobadas en Edge Headless**, con componentes, servicios y plantillas reales de Angular.
- ESLint de los 10 archivos Angular modificados: sin errores, usando `ESLINT_USE_FLAT_CONFIG=false` para la configuración existente. ESLint avisa que ese formato de configuración está obsoleto.
- Compilación de producción: correcta. Persisten avisos del proyecto por presupuestos de estilos y dependencias CommonJS; no impiden compilar.
- Recibo y complementaria de prueba: abiertos, rasterizados y revisados visualmente; importes, identificación, sello y pie de página legibles y sin recortes.
- PostgreSQL real: esquemas `gp_test_*` efímeros. Los ensayos no insertan empresas ni pagos de prueba en `public`.
- La suite existente comprueba SSE con dos clientes, decisiones y recuperación de cambios tras reconexión. Las nuevas regresiones añaden concurrencia entre empresas y duplicados simultáneos.
- Arranque local: API en `http://localhost:3011/api/health`, Gestión en `http://localhost:4211/cotizaciones/planillas` y Portal en `http://localhost:4211/portal-empleador`, con respuesta HTTP 200 (las rutas de Angular se solicitan como HTML).

Las pruebas de integración financiera usan una fuente UFV controlada dentro del proceso de prueba. No insertan UFV ficticias en la base local ni demuestran disponibilidad continua del BCB. Edge ejecutó pruebas automatizadas de componentes; no se presenta esto como una revisión visual manual completa de dos sesiones autenticadas.

## Reproducción

Ejecutar desde `integra/`, con dependencias instaladas, cliente Prisma generado y PostgreSQL local disponible. `backend/.env` debe contener la configuración local; no copiar sus secretos a documentación ni al navegador.

```powershell
# Ejecuta todas las suites del backend, incluidas las de PostgreSQL real.
npm.cmd --prefix ../backend run test:integration

# Pruebas Angular en Edge.
$env:CHROME_BIN='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm.cmd test -- --configuration=ci --browsers=ChromeHeadless

npm.cmd run build
```

`npm test` del backend por sí solo no habilita las pruebas optativas de integración. El nuevo comando `test:integration` carga la configuración local, habilita esas suites, las ejecuta secuencialmente y devuelve un código distinto de cero ante fallos. No debe apuntarse a una base productiva.

Evidencia local ignorada por Git: `.local/resultados-backend.json`, `.local/backend-final.log`, `.local/frontend-final.log`, `.local/build-final.log` y `.local/qa-documentos/`. La regresión nueva está versionada en `backend/src/modules/gestion-planillas/confiabilidad.integration.test.js`.

## Migración y operación

Se aplicó en la base **local** `integra` la migración `20261113090000_confiabilidad_portal`. Prisma informa 43 migraciones y esquema actualizado. Antes se generó un respaldo completo PostgreSQL en formato custom y se comprobó su catálogo: `.local/integra-antes-confiabilidad-2026-11-13T14-01-55-266Z.dump`. Comprobar su catálogo no equivale a una restauración ensayada.

La migración añade datos de integridad y boleta complementaria al recibo, permite rectificaciones auditadas, sincroniza estados históricos respaldados por decisiones y corrige saldos de aprobaciones con pago registrado. No inventa pagos, decisiones ni recibos retroactivos. Revoca las sesiones patronales anteriores mediante incremento de versión; se debe iniciar sesión nuevamente con la contraseña real. Si una cuenta no tiene acceso patronal provisionado, requiere el procedimiento institucional de alta o recuperación.

Para otro entorno: respaldar y verificar la base, detener escrituras durante el despliegue, aplicar `npm.cmd --prefix ../backend run prisma:deploy`, regenerar Prisma antes de iniciar la nueva API y desplegar el frontend correspondiente. No utilizar `prisma migrate reset`, `db push --accept-data-loss` ni borrar expedientes para resolver conflictos. La reversión con datos requiere un procedimiento de recuperación; no se ha ejecutado ninguna reversión.

Los documentos se generan una sola vez junto con la aprobación. La descarga no crea otro recibo. Rutas nuevas o habilitadas:

| Acceso | Ruta |
|---|---|
| INTEGRA | POST `/api/cotizaciones/gestion-planillas/:id/recibo` |
| INTEGRA | GET `/api/cotizaciones/gestion-planillas/:id/complementaria` |
| Empresa propietaria | GET `/api/portal-empleador/tramites/:codigo/recibo` |
| Empresa propietaria | GET `/api/portal-empleador/tramites/:codigo/complementaria` |

El sello es **HMAC-SHA256 del registro del sistema**, no una firma digital certificada externa. Utiliza `RECIBO_SELLADO_CLAVE` o, por compatibilidad local, `JWT_SECRET`. La clave debe conservarse con los respaldos y no rotarse sin una estrategia para verificar documentos anteriores. El sello autentica los datos asociados; los archivos persistidos también quedan protegidos por las restricciones de inmutabilidad de la base.

## Límites que permanecen explícitos

- No se promete ausencia absoluta de errores: los resultados corresponden a los escenarios y al entorno descritos, no a una carga de producción ilimitada ni a todos los módulos clínicos.
- La recepción parcial y la emisión de la complementaria están cubiertas. El posterior cobro de esa complementaria no incorpora en esta entrega un nuevo flujo de conciliación bancaria; el saldo queda pendiente, nunca se cancela ficticiamente.
- Se unifica el tratamiento de sábados y domingos. El proyecto no incluye un calendario oficial completo de feriados nacionales y regionales.
- `TASA_INTERES_ANUAL_MORA` es una configuración del servidor; el valor por defecto existente es `0.0999`. Esta entrega no certifica que ese valor corresponda a la tasa BCB de cada fecha ni cambia las fórmulas legales del motor. Su parametrización y validación institucional siguen siendo necesarias.
- No se habilitan firma externa certificada, conexión bancaria, infraestructura remota ni validación de recibos fuera del sistema. Los registros antiguos sin recibo emitido conservan esa condición y devuelven 404, sin fabricar evidencia documental.

El informe de auditoría previo, conservado en `.local/auditoria-20261113/INFORME.md`, describe el comportamiento anterior a estas correcciones.
