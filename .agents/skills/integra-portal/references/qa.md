# Verificación funcional

Elige las comprobaciones por impacto. Confirma el comportamiento con los scripts del checkout activo y datos descartables o fixtures existentes. Un HTTP 200 en una ruta Angular puede acreditar arranque. La comprobación funcional requiere ejecutar la acción y observar su efecto.

| Cambio | Evidencia que corresponde |
| --- | --- |
| Cálculo o transición | Prueba de regla con entradas límite, precisión y estados inválidos. Comprueba la persistencia cuando se guarda el resultado |
| Permisos, contratos o documentos | Prueba de API con el rol permitido y acceso denegado fuera de alcance. Verifica la propiedad del trámite o descarga, el contrato de error y el estado después de la operación |
| Escrituras coordinadas o migraciones | Prueba con PostgreSQL local aislado cuando importan restricciones, transacciones, reintentos, concurrencia o filas previas |
| Pantalla o formulario | Prueba del comportamiento afectado con Karma/Jasmine cuando aplique y recorrido real en navegador con datos representativos |
| Portal y ventanilla | Abre sesiones separadas y sigue el mismo trámite por su identificador. Comprueba el resultado en ambas tras recargar y revisa matriz, saldo o documentos si intervienen |

## Comandos comprobados en los manifiestos de PortEmpleador

Desde la raíz en Windows, con dependencias preparadas según `docs/ejecucion-local.md`:

```powershell
npm.cmd --prefix backend test -- --runInBand
npm.cmd --prefix integra test -- --configuration=ci --browsers=ChromeHeadless
npm.cmd --prefix integra run build
```

Si Karma usa Edge, configura `CHROME_BIN` con el ejecutable disponible. Para la integración real, prepara el cliente Prisma y un PostgreSQL local de pruebas según la documentación del repo. Confirma el destino antes de ejecutar `npm.cmd --prefix backend run test:integration`. El comando normal de Jest puede omitir suites de integración optativas. Si usas un filtro, elige uno compatible con el runner y conserva la cobertura original del repo.

## Regresiones de Portal y Planillas

Selecciona los casos que el cambio pueda afectar:

- Presentar o rectificar una declaración, conservar la versión anterior y comprobar qué expediente, estado y documentos se muestran en cada superficie.
- Aprobar con pago exacto o parcial. Verificar que se emite una sola vez el recibo por lo efectivamente pagado y que la diferencia se mantiene pendiente con su complementaria cuando corresponde. Contrastar Portal, ventanilla y matriz.
- Repetir la misma solicitud y probar un cambio de contenido cuando exista clave idempotente. Comprobar coherencia ante doble envío, conflicto de versión o fallo de una dependencia.
- Comprobar que la empresa puede ver y descargar su trámite y que la API rechaza la misma operación fuera del alcance permitido. Para cambios de acceso, incluye el rol interno relevante.
- Para importación, fechas o mora, usar la plantilla activa y fixtures que cubran errores de fila, importes límite, cambio de mes o gestión y la disponibilidad de la fuente de cálculo que toque el cambio.

Al cerrar, indica qué ejecutaste y el resultado, incluidos los escenarios omitidos o bloqueados y su causa. Distingue pruebas con mocks, integración con PostgreSQL y comprobación real en navegador. Registra evidencia del defecto y de la corrección cuando se trate de una regresión.
