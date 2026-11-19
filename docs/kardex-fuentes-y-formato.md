# Kardex empresarial

Ruta interna: `/cotizaciones/matriz-general/kardex`. Consulta institucional de solo lectura por empresa, gestión y mes. Conserva los nueve campos de cabecera y las diecinueve columnas A:S de **FORMATO IKARDEX.xlsx**. El archivo sólo aporta el formato; no se importan movimientos ni se modifica el original.

## Fuentes

La búsqueda utiliza el padrón de Afiliaciones (máximo 30 coincidencias por nombre, NIT o patronal, con al menos dos caracteres). Los datos empresariales son los actuales del padrón. El número patronal procede de `AccesoPortal`, nunca del NIT. Zona y correo empresarial aún no están modelados: se muestran como **Sin dato** y deben incorporarse primero en Afiliaciones cuando exista una fuente oficial.

Los movimientos proceden exclusivamente de recibos asociados a decisiones y declaraciones aprobadas de Gestión de Planillas, incluidas las enviadas desde el Portal del Empleador. La gestión y el mes corresponden al período de la planilla, no al año de emisión del recibo. Una presentación o un borrador sin recibo no acredita pago y no se incluye.

| Columna | Campo | Fuente / estado |
|---|---|---|
| A | MES O CONCEPTO | Mes y gestión de la planilla del expediente |
| B | FECHA PRESENTACION | `DeclaracionGestion.diaPresentacion`; no se sustituye por la fecha de aprobación |
| C | FECHA DEPÓSITO | Pago verificado capturado en el recibo |
| D | Nº DEPÓSITO | Comprobante verificado capturado |
| E | Nº RECIBO DE PAGO DE APORTES | Sin dato: no existe identificador separado del recibo de caja |
| F | RECIBO OFICIAL DE CAJA | Número de `ReciboGestion` |
| G | Nro. TRAB. | Captura `af06.trabajadores` |
| H | TOTAL SALARIO COTIZABLE BS. | Captura `af06.salario` |
| I | APORTE CORRIENTE O CONVENIO DE PAGO | Aporte aprobado capturado. No se inventan cuotas ni pagos de convenio sin recibo de este circuito |
| J | POR APORTES DEVENGADOS | Sin dato: falta una clasificación contable oficial y vinculada al recibo |
| K | TOTAL APORTES | Aporte aprobado capturado; no se reconstruye sumando datos incompletos |
| L | MENOS BAJAS MEDICA | Sin dato: fórmula, fuente y autorización pendientes |
| M | MENOS MIN. SALUD | Sin dato: fórmula, fuente y autorización pendientes |
| N | TOTAL APORTE MENOS DEDUCCIONES | Aporte neto vigente del recibo, sin inventar descuentos |
| O | ACTUALIZACION | Captura AF-06 conciliada con los recargos aprobados |
| P | INTERES | Captura AF-06 conciliada |
| Q | MULTAS | Multa de intereses capturada; no incluye categorías nuevas sin fuente |
| R | MULTA PLANILLA FUERA DE PLAZO | Multa de planillas capturada |
| S | TOTAL APORTES MENOS DEDUCCIONES MAS ACT. INTERESES y MULTAS | Total liquidado aprobado |

No se alteran recibos históricos ni se recalculan con tasas actuales. Las ausencias son `null`; no se convierten en cero. El cobrado y el saldo se presentan en la pantalla por separado del total liquidado. Un pago parcial aporta únicamente su importe oficial al cobrado. No se duplica el importe del recibo por cada trabajador ni por conceptos del desglose.

## Pantalla

Selección de empresa, gestión, mes y tamaño de página (20/30). Nueve datos de cabecera, resumen de toda la consulta, seis columnas iniciales y detalle desplegable con los diecinueve campos. La vista completa elimina las flechas. Los enlaces abren la empresa o el expediente exactos en sus módulos de origen. «Actualizar» recupera los datos confirmados. La paginación y la impresión usan los filtros confirmados, aunque se estén editando otros valores.

## Impresión y fidelidad

`kardex-formato.json` contiene encabezados, estilos, combinaciones, alturas y ancho base extraídos de la referencia. Se conserva el logo original en `plantillas/kardex-logo.png`, el título subrayado y la tipografía Calibri, con cabeceras azules y agrupaciones blancas tal como el archivo. Se conservan los nueve rótulos de empresa y todas las columnas A:S en su orden.

El ancho base del libro es 10 (75 píxeles / 56,25 puntos por columna), no el ancho estándar de otros libros. Se utiliza A3 horizontal para mantener A:S juntas. El archivo no configura orientación ni área de impresión; por eso no se reproduce una división automática en varias hojas verticales. El alto de una fila crece si es necesario para conservar todo el texto; no se recortan valores ni se omiten columnas. Se mantiene la fila de separación bajo el encabezado y un mínimo de seis filas de datos del formato. Las páginas adicionales repiten la ficha y los encabezados. No se agregan resúmenes ni columnas al PDF del Kardex.

Para conservar Calibri, el servidor usa `@pdf-lib/fontkit` y las fuentes instaladas de Windows. En otros entornos se deben configurar `KARDEX_FONT_REGULAR` y `KARDEX_FONT_BOLD` con archivos Calibri autorizados. Si no están disponibles se informa que no es posible generar el formato, en lugar de sustituir silenciosamente la tipografía. No se distribuyen archivos de fuentes del sistema en el repositorio.

Estado de Ingresos mantiene su formato B:AG de 32 columnas y su cabecera ejecutiva uniforme. Ambos reportes se verifican contra sus referencias por encabezados, orden, datos completos, nulos/ceros, saltos de página y revisión visual de los PDF renderizados.

## Contratos y controles

- `GET /api/cotizaciones/kardex/empresas?q=...`: coincidencias acotadas del padrón.
- `GET /api/cotizaciones/kardex?empresaId=...&gestion=...&mes=...&pagina=...&tamano=20|30`: ficha y movimientos paginados, totales y metadatos de columnas.
- `GET /api/cotizaciones/kardex/imprimir`: mismos filtros, PDF completo de la consulta. Límite informado de 5.000 recibos, sin truncamiento silencioso; lecturas por lotes de 200.

Se reutilizan autenticación y permisos de Cotizaciones. El Portal no obtiene acceso a la consulta institucional global. No se agregan tablas ni migraciones ni escrituras financieras desde esta pestaña.
