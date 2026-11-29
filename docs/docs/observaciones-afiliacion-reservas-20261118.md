# Correcciones de afiliación, empresas y reserva de fichas

Fecha: 18/11/2026. Cambios en el código del entorno de desarrollo; no se accedió
a producción. Las pruebas de escritura se hicieron exclusivamente sobre una
copia PostgreSQL con prefijo `integra_revision_sedes_`. Los registros de prueba
se retiran al terminar.

## Resultado por observación

- **Registrar persona: condición y número patronal.** La pantalla envía ahora la
  afiliación inicial junto con la persona. Prisma realiza una única escritura
  anidada y transaccional: si falla la afiliación, tampoco deja una persona
  creada a medias. Se validan la condición, su detalle si corresponde, empleador
  obligatorio para trabajador y fecha inicial. Conserva patronales con ceros.
- **409 al registrar.** Antes se traducía cualquier `P2002` a «documento
  duplicado», incluyendo conflictos del identificador o de la matrícula. Ahora
  se distinguen `persona_duplicada`, `matricula_duplicada`,
  `secuencia_desactualizada` e `identificador_duplicado`. La generación de
  matrícula comprueba su disponibilidad institucional, no sólo la sucursal, y
  reintenta un conflicto concurrente de matrícula. Esa comprobación global
  únicamente devuelve existencia; no expone fichas de otra sucursal.
- **Empresas.** Alta y modificación mantienen un mismo formulario por secciones,
  con dos columnas y tres cuando hay espacio suficiente, y una en móvil. El
  nombre del representante se convierte a mayúsculas al escribir y también en
  el backend al guardar.
- **Desvinculación masiva.** Se puede abrir el detalle de un borrador existente o
  recién creado, buscar trabajadores de la empresa/sucursal, seleccionarlos,
  agregar varios, retirar filas y revisar el borrador. Sólo admite trabajadores
  con afiliación laboral activa en esa empresa. No duplica filas al reenviar
  una selección ya agregada y no elimina un detalle perteneciente a otro lote.
  Se conserva la separación por sucursal. Esta pantalla prepara y revisa el
  borrador; agregar nombres no ejecuta bajas laborales.
- **Nueva reserva.** La búsqueda inicial consulta todos los tipos de documento;
  permite elegir un tipo específico y acepta prefijos como `CN 4546878`. Ante
  coincidencias ambiguas pide precisar el tipo/complemento. La reserva utiliza
  el ID de la persona encontrada para atender al bebé correcto.
- **Planificación.** Se conserva el bloqueo de fechas de ausencia al crear,
  mover o reactivar bloques. Los solapamientos informan el bloque y horario
  que chocan; los errores de secuencia no se confunden con horarios ocupados.
  El formulario toma la sede de operación y filtra médicos y consultorios por
  su sede clasificada, incluidos registros con establecimiento histórico antiguo.
- **Editar ausencia.** Médico y fecha inicial quedan bloqueados en pantalla y
  servidor. Fecha final, tipo y motivo son modificables. Se rechazan fechas
  inexistentes y rangos invertidos.
- **Indicadores.** Al volver o actualizar se consultan las ausencias persistidas.
  El rango inicial automático incluye sus fechas; un rango elegido manualmente
  se respeta. Los filtros por establecimiento toman la sede clasificada si el
  registro conserva un ID histórico. Las ausencias médicas se muestran como
  días/capacidad perdida; no se suman a inasistencias de pacientes.

## Lo comprobado y lo que requiere producción

En desarrollo, las secuencias de Personas, Afiliaciones y Planificación revisadas
no estaban atrasadas. Los documentos CE 2937165, CI 65686967, CN 4546878 y
CN 29764592 no existían en esta base. **Esto no demuestra qué restricción causó
el 409 de producción**, porque su base y logs no se han inspeccionado.

En una copia se reprodujo un contador atrasado: el registro devolvió
`secuencia_desactualizada`, se ejecutó el SQL de reparación y el registro volvió
a funcionar. También se registraron temporalmente los CE/CI indicados,
conservando afiliación, condición y patronal; se encontraron ambos CN y se creó
una reserva para uno de ellos. Esas pruebas no agregan personas reales a
desarrollo o producción.

El escenario médico de prueba comprueba los días 17–19/11/2026: indicador 0 antes
del alta de ausencia, 3 después, y 2 al corregir la fecha final al día 18. Se
rechazó planificar el día 17, se guardó un bloque válido fuera de la ausencia y
se informó correctamente un solapamiento.

## Aplicar en el servidor de producción

1. Respaldar la base y los archivos de producción. Desplegar el backend y
   frontend de esta revisión con el procedimiento habitual. Ningún SQL por sí
   solo actualiza las páginas ni la lógica de validación del servidor.
2. Compilar y publicar el frontend; reiniciar el servicio backend y recargar la
   aplicación. No copiar el `.env` de Windows, ni ejecutar seeds de ejemplo.
   Estos cambios no requieren una nueva migración Prisma si ya están aplicadas
   las migraciones de sucursales y afiliación del proyecto.
3. Probar el registro y observar el `error.code` si hay un 409:
   - `persona_duplicada`: revisar tipo, número y complemento de la identidad
     existente, incluyendo su sucursal; no crear un duplicado para eludirlo.
   - `matricula_duplicada`: reintentar; revisar la matrícula institucional si
     persiste. No editar manualmente matrículas ya emitidas.
   - `secuencia_desactualizada`: con el respaldo realizado, ejecutar completo
     `deploy/sedes/05_reparar_secuencias_registros.sql` en Query Tool de la base
     correcta. Sólo eleva los contadores atrasados, no modifica filas. Utiliza
     bloqueos breves y falla si la secuencia tiene un incremento distinto de 1.
     Si falla, ejecutar `ROLLBACK;` y revisar; no continuar por fragmentos.
   - `medico_ausente`, `medico_con_solapamiento` o
     `consultorio_con_solapamiento`: el conflicto es válido y el mensaje indica
     qué revisar. No se deben desactivar esas protecciones para guardar.
4. Volver a comprobar empresa, registro completo de persona, búsqueda de CN,
   borrador con trabajadores, ausencia y consulta de indicadores por sucursal.

No se activó sincronización de servidores como parte de estas correcciones.

## Verificación reproducible

Desde `backend`, exclusivamente indicando una copia de revisión:

```text
node scripts/probar-observaciones-afiliacion-reservas.js integra_revision_sedes_global_20261118
node scripts/probar-sedes-modulos.js integra_revision_sedes_global_20261118
```

Además pasaron las ocho suites enfocadas (124 pruebas): Personas, búsqueda,
Afiliaciones, Empresas, Ausencias, Planificaciones, Productividad y clasificación
de conflictos. La comprobación de aislamiento recorrió 186 modelos operativos
y verificó bloqueo de IDs ajenos en los 170 modelos poblados de la copia.
La compilación Angular de desarrollo terminó correctamente, con las advertencias
CommonJS existentes de las dependencias.
