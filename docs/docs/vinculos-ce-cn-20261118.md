# Vínculos familiares y documentos CE/CN

Se corrigió el código en desarrollo. No se modificó producción ni se activaron
afiliaciones para eludir la comprobación del titular.

## Cambios

- El padrón acepta `CE` y `CIE` como el mismo tipo de identidad; `CN`, `CERT_NAC`
  y `CERTIFICADO_NACIMIENTO` se interpretan como certificado de nacimiento. Las
  nuevas altas usan `CIE` y `CERT_NAC`, coherentes con el formulario. Las consultas
  reconocen también los códigos anteriores sin reescribir filas históricas.
- El lugar de expedición se exige para CI. Un CE/CIE o certificado de nacimiento
  puede registrarse sin seleccionar un departamento boliviano.
- El selector de titular de Relaciones solicita `paraVinculo=true` y filtra
  afiliaciones abiertas **ACTIVAS**. La selección y el servidor comprueban esa
  misma regla; no depende de que el documento sea CI. No tener una afiliación
  activa real sigue siendo un impedimento para incorporar beneficiarios.
- La acreditación reconoce CE/CIE y CN/CERT_NAC y utiliza su tipo correcto.
- El alta de persona y el alta del vínculo guardan su auditoría dentro de la
  misma transacción. Un fallo de auditoría no deja una ficha o vínculo guardado
  parcialmente para que el siguiente intento parezca un duplicado.
- Los errores de contador de relaciones, documentos o auditoría se distinguen
  como `secuencia_desactualizada`. El SQL `05_reparar_secuencias_registros.sql`
  incluye ahora también relaciones familiares y documentos de respaldo.
- Una fecha de nacimiento inválida devuelve 400 antes de escribir. La falta de
  disponibilidad de matrícula devuelve un 409 explicado en vez de un error 500.

## Evidencia

Las pruebas contra una copia PostgreSQL crearon personas con CE/CIE y CN/CERT_NAC
sin expedición forzada, localizaron alias históricos, crearon y acreditaron estos
vínculos:

- Titular CE → beneficiario CN.
- Titular CN → beneficiario CE.
- Titular CE → beneficiario CI.

Se rechazó una persona sin afiliación como titular. También se forzó un contador
de auditoría atrasado en la copia: ambas altas devolvieron un 409 identificable,
sin dejar personas ni relaciones parciales; la reparación y el reintento
funcionaron. Las pruebas retiran sus filas temporales al terminar.
Pasaron 105 pruebas enfocadas, la regresión de afiliaciones/reservas en la copia
y la compilación Angular de desarrollo (con las advertencias CommonJS existentes).

El registro de Linux enviado por el usuario contiene POST de relaciones con
409, pero no incluye el cuerpo de esas respuestas ni el error 500 de Personas.
Por ello **no confirma la causa precisa del 500 original**. Los contadores de
desarrollo revisados estaban al día, y no se repararon sobre la base de trabajo.

## Aplicación

1. Desplegar backend y frontend de esta revisión. Para desarrollo, reiniciar el
   backend y recargar la aplicación. En Linux, reiniciar la unidad ya identificada:

   ```sh
   sudo systemctl restart integra-api.service
   ```

2. Si persiste un 409, revisar el código y mensaje de la respuesta en la pestaña
   Red del navegador. `titular_sin_afiliacion` indica que falta una afiliación
   activa en la sucursal de operación; revisar el historial antes de continuar.
   No cambiar CE/CN por CI para evitar la comprobación.
3. Ejecutar `deploy/sedes/06_diagnosticar_vinculos.sql` en pgAdmin para revisar
   contadores y estados agregados, sin mostrar identidades ni escribir datos.
   Si se identifica un contador atrasado, respaldar y aplicar el SQL 05 completo
   en la base correcta. No aplicarlo para forzar la vigencia de un titular.
4. Si continúa el 500, reproducir una sola vez y recoger el error del backend
   de ese instante; las líneas `GET ... 200` no permiten identificar la excepción.
   Ocultar datos personales, contraseñas y tokens antes de compartir el error.

Estas correcciones no requieren cambiar los tipos de las columnas ni ejecutar
una migración para convertir documentos históricos.

Desde `backend`, prueba reproducible sólo sobre una copia:

```text
node scripts/probar-vinculos-documentos.js integra_revision_sedes_global_20261118
```
