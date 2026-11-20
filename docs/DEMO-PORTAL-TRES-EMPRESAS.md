# Tres empresas para demostrar el Portal del Empleador

Preparación local del 20/11/2026. Cada empresa tiene cinco personas y afiliaciones DEMO, con documentos sintéticos y estado de identidad pendiente. La nómina de noviembre utiliza exclusivamente estos trabajadores ficticios y combina salarios completos, bonos y casos de tiempo parcial con nivelación SMN. Los períodos anteriores conservan sus registros existentes.

Los escenarios siguientes describen la preparación inicial. El equipo dispone ahora de una [base compartida](BASE-COMPARTIDA.md) que conserva también las operaciones posteriores de la demo. Sus estados actuales constan en `backend/demo/base-compartida.manifest.json`.

| Empresa | Patronal demo | Salarios Bs | General Bs | Nivelación Bs | Aporte Bs | Escenario noviembre 2026 |
|---|---|---:|---:|---:|---:|---|
| Industrias Textiles Bolivia S.R.L. | 730-99-9002 | 20.200,00 | 2.020,00 | 110,00 | 2.130,00 | Borrador editable, NTC-LP-26-000004 |
| Agropecuaria Oriental S.A. | 730-99-9003 | 21.500,00 | 2.150,00 | 90,00 | 2.240,00 | Presentada, pendiente de revisión, NTC-LP-26-000005 |
| ABC Software SRL | 730-99-9004 | 27.600,00 | 2.760,00 | 80,00 | 2.840,00 | Aprobada con cobro simulado de 2.740,00 y saldo de 100,00, NTC-LP-26-000006 |

Los patronales y comprobantes de este recorrido son de demostración. El depósito de ABC se identifica como `DEMO-NO-REAL-NTC-LP-26-000006`. El motivo de decisión y las verificaciones indican expresamente que se trata de una simulación local.

## Accesos

- Portal: `http://localhost:4211/portal-empleador`.
- INTEGRA: `http://localhost:4211/login`.
- Recepción: `/cotizaciones/planillas`.
- Consulta de resultados: `/cotizaciones/matriz-general`.

Las claves de desarrollo compartidas están en `backend/demo/accesos-demo.json`. La preparación original conserva además su estado privado en `.local/demo-empresas/`. Cada cuenta se habilitó mediante el procedimiento patronal existente y completó el cambio obligatorio de contraseña por la API. Las claves temporales ya no son válidas después de ese cambio.

## Recorrido manual

1. **Preparar y declarar:** ingresar con Textiles, abrir «Nueva declaración», seleccionar noviembre de 2026 y continuar a nómina. Hay cinco trabajadores; dos generan nivelación. Revisar bonos, carga horaria y el aporte de Bs 2.130. El borrador también figura en «Mis declaraciones». Se puede completar y presentar desde el Portal.
2. **Recepción en INTEGRA:** ingresar con el usuario institucional de Cotizaciones y buscar `NTC-LP-26-000005` de Agropecuaria. El expediente tiene cinco trabajadores y Bs 2.240 pendientes de verificación. Permite recorrer la revisión documental, observaciones, cotejo de depósito y decisión. Para esta demo, identificar siempre un comprobante simulado como `DEMO-NO-REAL-...`.
3. **Consultar pago parcial:** ingresar con ABC y abrir «Mis declaraciones». El trámite `NTC-LP-26-000006` muestra la aprobación, el recibo y una boleta complementaria de Bs 100. Ambos documentos se descargan desde el Portal y desde el expediente institucional.
4. **Contrastar reportes:** abrir Kárdex de ABC para noviembre, Estado de Ingresos por el NTC y el detalle mensual de Matriz. Deben coincidir liquidado Bs 2.840, cobrado Bs 2.740 y saldo Bs 100. Los borradores y la declaración pendiente de las otras empresas no se contabilizan como ingresos.
5. **Documentos del empleador:** en el historial de Agropecuaria, abrir «Descargar documentos PDF» para recuperar la planilla salarial y el COT-01. El flujo utiliza sus cinco trabajadores DEMO y los datos guardados al presentar. En la carpeta local de documentos se conserva también una copia unificada de ambas descargas para la demostración.

## Reproducir la preparación

Se requiere PostgreSQL local (`integra`), las empresas base con sus NIT del ejemplo, el backend en 3011 y el frontend en 4211. Desde `integra/`:

```powershell
$env:DEMO_CICLO_LOCAL = '1'
npm.cmd --prefix ../backend run seed:demo
```

La autenticación institucional utiliza `QA_ADMIN_USUARIO`/`QA_ADMIN_PASSWORD` si se definen; en esta máquina reutiliza el acceso de Cotizaciones guardado por Altiplano QA. Una instalación nueva puede usar sus propias credenciales institucionales habilitadas. Las cuentas patronales reciben claves aleatorias propias de cada instalación.

El script crea un respaldo previo con `pg_dump`, registra personas y afiliaciones por las APIs de Afiliaciones, habilita las cuentas por el procedimiento existente y prepara borrador/presentación/recepción por las APIs del Portal y Gestión. Requiere explícitamente `DEMO_CICLO_LOCAL=1` porque el escenario de ABC registra un pago parcial simulado y emite sus documentos en la base local. Los números de trámite se generan por el sistema; pueden variar en otra instalación.

El estado está en `.local/demo-empresas/estado.json`, el resultado sin secretos en `resultado-publico.json` y los documentos en `documentos/`. La ejecución repetida reutiliza cuentas, personas y envíos del estado local. No duplica planillas ni recibos ni restablece contraseñas. Si encuentra otro acceso o un período ajeno a esta preparación, se detiene. Conservar el estado local permite reanudar una ejecución interrumpida.

## Verificaciones

- Cambio obligatorio de contraseña y acceso posterior de las tres cuentas.
- Cinco afiliaciones y trabajadores DEMO por empresa, salarios y nivelación conciliados.
- Borrador y presentación idempotente; ejecución repetida sin duplicados.
- Cotejo y aprobación parcial de ABC por el circuito institucional; recibo PDF/Excel y complementaria descargables.
- Concordancia del saldo entre Portal, expediente, Kárdex, Estado de Ingresos y Matriz.
- Clonación del siguiente período conservando trabajadores y bonos, consultada sin presentar un período futuro.
- Separación de empresas: una cuenta patronal recibe 403 al consultar otra empresa o el listado institucional.
- El respaldo compartido permite restaurar los mismos usuarios, claves y datos de la instantánea. Los archivos `.local/` y las operaciones posteriores de cada máquina siguen siendo locales.
