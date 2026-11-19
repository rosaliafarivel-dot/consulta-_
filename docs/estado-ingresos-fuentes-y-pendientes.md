# Estado de Ingresos: fuentes y fórmulas pendientes

## Alcance aprobado

Consulta de solo lectura en `/cotizaciones/matriz-general/estado-ingresos`. Incluye únicamente decisiones aprobadas que tienen recibo oficial. Los borradores, declaraciones pendientes, rechazos y boletas complementarias sin pago no son ingresos. Los pagos parciales cuentan por el importe recibido.

El libro **INGRESOS DIARIOS para CODEX.xlsx** se utilizó para identificar encabezados, colores y relaciones matemáticas. No se importaron sus movimientos ni se modificó el archivo.

## Fuentes actuales

| Información | Fuente |
|---|---|
| Empresa, NIT, patronal, período y CUT | Datos capturados al presentar/aprobar el expediente del Portal; relación con Empresa de Afiliaciones |
| Rubro | Sector del padrón **actual** de Afiliaciones; aún no existe captura histórica del rubro en el recibo |
| Fecha y número de recibo | `ReciboGestion`, emitido desde la decisión aprobada de Gestión de Planillas |
| Fecha, comprobante, banco e importe del depósito | Pago verificado capturado en `ReciboGestion.datos.pago` |
| Trabajadores, salario, aporte y desglose de mora | Captura `datos.af06` realizada al aprobar; proviene de la planilla y del motor de liquidación del Portal |
| Cobrado | Importe oficial `ReciboGestion.total`, no el total declarado |
| Total general liquidado | Total del expediente aprobado; se conserva su valor histórico |
| Saldo | Total liquidado menos cobro acreditado |
| Recibo y complementaria originales | Expediente de Gestión de Planillas; la complementaria no acredita por sí misma un nuevo pago |

Los recibos históricos sin captura AF-06 pueden carecer de salario, trabajadores o desglose. No se reconstruyen leyendo una planilla que pudo cambiar después de la aprobación. Los importes nulos se muestran como **Sin dato**. Un cero confirmado se muestra como **0,00**.

## Campos sin fuente o fórmula oficial integrada

| Columna del Excel | Pendiente | Comportamiento actual |
|---|---|---|
| M: Nº recibo de pago de aportes | Determinar si es un identificador diferente del recibo oficial de caja | Sin dato; no se duplica arbitrariamente el número del recibo de caja |
| P: Aportes devengados de gestiones anteriores | Fuente contable y relación con períodos/documentos previos | Sin dato; no se deduce del año del período |
| Q: Menos 5% Min. Salud | Fórmula, base, autorización y vigencia oficiales | Sin dato; no se carga ni aplica descuento |
| R: Menos pagos realizados según recibos | Asociación formal de pagos anteriores a esta liquidación y prevención de doble deducción | Sin dato; no se vuelve a restar el pago actual |
| S: mención a baja médica en el encabezado | No existe columna independiente ni fórmula inequívoca de baja médica; falta definir origen y autorización | Se muestra el aporte vigente aprobado, sin inventar deducciones |
| X: Actualización de nota de cargo | Vinculación documental y desglose aprobado en el recibo | Sin dato |
| Y: Multa por baja fuera de plazo | Regla oficial y cargo acreditado | Sin dato |
| Z: Multa por afiliación fuera de plazo | Regla oficial y cargo acreditado | Sin dato |
| AA: Multa por falta de aviso de novedades | Regla oficial y cargo acreditado | Sin dato |
| AC: Otros ingresos / gastos judiciales | Fuente contable y clasificación oficial; un cargo coactivo no prueba cobro | Sin dato |
| AD: Ingresos por control e inspección | Proceso de generación, autorización y recibo | Sin dato |
| AE: Subtotal otros ingresos e inspecciones | Requiere AC y AD con respaldo | Sin dato; no se suman nulos como cero |
| T–W en recibos sin desglose AF-06 conciliado | La captura histórica no conserva los componentes; no basta que exista un total de recargos | Sin dato en componentes no disponibles |
| Conceptos distintos de aportes, por ejemplo cuotas de convenio | Falta emisión de recibos y vinculación con el circuito documental de Gestión de Planillas | No se presentan cuotas pagadas sin recibo de este circuito como ingresos acreditados |

La mención **5%** en el encabezado O no define por sí misma una tasa de aporte. Se utiliza el aporte aprobado por el motor actual (incluida la nivelación SMN cuando corresponde), sin introducir tasas nuevas.

## Relaciones matemáticas y equivalencias

El Excel utiliza `O = redondear(N × tasa, 2)`, `S = O + P − Q − R`, `AB = suma(S:AA)`, `AE = AC + AD`, `AF = AB + AE`, `AG = K − AF`.

En el sistema, salario/aporte/recargos se leen de la captura aprobada para conservar los cálculos realizados por el motor existente; no se recalcula una deuda histórica con tasas o fechas actuales. La nivelación SMN ya forma parte del aporte aprobado. El subtotal AB mostrado suma aporte y recargos **solo cuando ambos están disponibles**. No es una reproducción de deducciones ni de multas aún no implementadas. AF procede del total aprobado y puede existir aunque falten componentes del desglose. No se intenta reconstruirlo sumando campos incompletos.

La diferencia AG usa el importe depositado menos el total liquidado. Cobrado y saldo se calculan con el total oficial del recibo. Una diferencia negativa por pago parcial se mantiene como saldo pendiente; **no se registra como cargo al cajero**. Un excedente no se reclasifica automáticamente a otros ingresos. No se añaden reglas a partir de ajustes manuales del archivo (sumas fijas o correcciones de centavos).

## Consulta, impresión y operación

- Fecha principal: emisión del recibo, con límites diarios de Bolivia. Puede cambiarse a fecha de depósito; el período de planilla es un filtro independiente.
- Búsqueda por empresa, patronal, NIT, CUT, recibo y comprobante, además de rubro y pago total/parcial.
- Siete columnas iniciales y selección «Datos más relevantes» (las 16 columnas identificadas en azul en la referencia). «Marcar todas» muestra las 33 columnas disponibles y elimina las flechas/desplegables; «Desmarcar todas» permite recomenzar la selección desde cero. Cobrado es una columna adicional del sistema.
- Páginas de 20 o 30 filas. Totales de cobro, liquidación y saldo para todo el filtro, calculados con decimales en PostgreSQL, no con la página visible.
- Cuatro filtros principales: búsqueda, desde, hasta y período. «Mostrar más filtros» revela fecha de referencia, rubro, tipo de cobro, orden y tamaño de página. Al plegarlos se conservan sus valores y se indica si hay filtros adicionales activos.
- PDF con los 32 encabezados originales B:AG del Excel, su orden, proporciones y cabecera combinada M:AB. Una única cabecera azul ejecutivo en todas las columnas y bordes uniformes. A1 horizontal para conservar todas las columnas juntas con texto legible; títulos, cabecera y pie se repiten en cada página. El título de cuenta bancaria procede del formato de referencia; los movimientos, fechas y totales proceden de INTEGRA. Cobrado se informa en la cabecera, sin agregar una columna al formato original. Las etiquetas históricas no habilitan deducciones ni cargos al cajero.
- Recuperación en lotes de 200; máximo 5.000 recibos por reporte para controlar memoria. Si se supera, se solicita reducir filtros sin truncar silenciosamente. Los totales de una columna con datos faltantes se muestran como «Sin dato», sin sumar una parte como si fuera el total completo.
- Acceso institucional protegido con los permisos existentes de Cotizaciones; el Portal no obtiene acceso al reporte global.
- Los enlaces abren el expediente o la empresa exacta. Los cambios del padrón no reescriben recibos emitidos. No se agregan tablas ni migraciones.

### Contrato de consulta

`GET /api/cotizaciones/estado-ingresos` devuelve `{ data: { registros, columnas, pagina, paginas, tamano, total, resumen, rubros, filtros, consultadoEn } }`. Cada registro conserva `declaracionId`, `empresaId`, CUT, importes decimales como cadenas y los campos del catálogo. Las ausencias son `null`.

Filtros: `q`, `rubro`, `desde`, `hasta`, `fecha=recibo|deposito`, `periodo=AAAA-MM`, `estado=todos|total|parcial`, `pagina`, `tamano=20|30`, `orden=asc|desc`. La búsqueda trata `%` y `_` como texto literal y acepta nombres con o sin tildes. `GET /api/cotizaciones/estado-ingresos/imprimir` admite los mismos filtros y conserva por compatibilidad `formato=resumen|detalle`; ambos valores entregan ahora el formato institucional completo, con todos los resultados dentro del límite informado. Ambos endpoints requieren sesión institucional y permisos de Cotizaciones. La impresión utiliza los filtros de la última consulta confirmada, aunque se estén editando otros filtros en pantalla.

## Antes de habilitar los conceptos pendientes

1. Definir responsable, documento de respaldo, fórmula/base, vigencia y tratamiento de pagos parciales.
2. Incorporar el dato en el proceso de origen y capturarlo al emitir el recibo; no como edición libre del reporte.
3. Conciliar componentes con los totales aprobados y agregar pruebas de redondeo, nulos, ceros y doble contabilización.
4. Actualizar este inventario indicando fuente, versión de fórmula y fecha de habilitación.
