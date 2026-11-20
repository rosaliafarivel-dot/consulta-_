# Matriz general: fuentes y presentación

Ruta: `/cotizaciones/matriz-general/matriz`. Consulta institucional de solo lectura, protegida con los mismos permisos de Cotizaciones que Kárdex y Estado de Ingresos. No crea tablas, migra movimientos ni modifica importes, estados o documentos.

## Referencia y cobertura

`MATRIZ GENERAL 2026.xlsx` se utiliza exclusivamente como referencia de estructura. `backend/src/modules/gestion-planillas/matriz-referencia.json` conserva sus 13 hojas y encabezados originales. La principal tiene 181 columnas: 179 con encabezado y dos separadores vacíos (FH/FI). Los datos históricos del archivo, sus fórmulas con errores y sus referencias mezcladas a 2022/2023/2025 no se importan ni se consideran movimientos de 2026.

| Referencia | Consulta en Matriz |
|---|---|
| EMPRESAS COTIZANTES | Resumen anual, identificación, 12 meses, devengados, retroactivo y resumen de deuda |
| lista del galeno / EM.COTI-22 | Padrón actual de Afiliaciones, sin presumir equivalencia de categorías históricas |
| Hojas EM.MORA y duplicada de febrero | Deuda mensual y contraste de fuentes |
| CRONOGRAMA1 y su duplicada | Vencimientos por período; turno de presentación separado y sin dato mientras no haya fuente |
| Hoja2 | Notas registradas, sin atribuir fecha de entrega, receptor o firma |
| Hoja1 | Vacía, sin registros ni campos que incorporar |

Los encabezados auxiliares siguen disponibles en «Todos los campos», con los datos empresariales que tienen equivalencia inequívoca y `null` en los demás. Las vistas funcionales consolidan hojas equivalentes sin repetir registros. No se atribuye al estado de Afiliaciones el significado del estado Galeno ni se infieren acciones de cobranza.

## Fuentes y cálculos

- Identificación y contacto: `Empresa` actual. Patronal: `AccesoPortal.numeroPatronal`, nunca NIT. Observaciones generales, zona y correo no tienen fuente equivalente integrada.
- Ingresos: exclusivamente decisiones y declaraciones aprobadas con `ReciboGestion`. Se conserva la captura AF-06 del recibo, incluidos ceros y valores históricos. Los períodos corresponden a la planilla, no a la emisión del recibo. Borradores y declaraciones sin recibo no acreditan cobro.
- Un pago parcial aporta solo `ReciboGestion.total` al cobrado. Los importes monetarios se agregan con decimales PostgreSQL/Prisma y viajan como cadenas de dos decimales. No se suma el mismo recibo una vez por mes o trabajador.
- Deuda: `MatrizControlAportes.montoAdeudado` cuando existe; en su ausencia, total liquidado menos cobrado en recibos aprobados. No se suman ambas fuentes ni se vuelve a restar el cobro a la deuda oficial. Una discrepancia expone ambos importes como «Revisar diferencias». El monto de matriz corresponde al registro actual, no a una reconstrucción a una fecha histórica.
- Situación: se utilizan los estados oficiales de matriz, planilla y recibos. No se deduce mora del mero transcurso del tiempo o de la ausencia de un recibo. «Al día» anual exige todos los meses seleccionados acreditados; si solo algunos tienen pago y los otros carecen de información, se muestra «Con registros».
- Cuando hay varios recibos de un mes, no se suman trabajadores ni salarios como si fueran personas diferentes; esos valores se consultan en cada recibo.
- Vencimientos: se conserva primero el dato registrado de la planilla/matriz. Si falta, se presenta el motor existente como fecha **referencial**, identificando la fuente. No se toma un vencimiento como turno asignado de presentación.
- Notificaciones: `NotaAviso` y `NotaCargo` por **año de emisión**, independientemente del filtro mensual de aportes. Sus montos se muestran en cada nota; no se agregan otra vez a la deuda. La emisión no acredita entrega. El texto de períodos no se analiza para distribuir cargos entre meses.

Devengados contables anteriores, retroactivos, bajas médicas y deducciones de Ministerio de Salud requieren clasificación/fórmula/autorización en el proceso de origen. Se conservan como «Sin dato»; no se deducen del año del recibo ni del encabezado 10%/5%. El aporte es el aprobado por el motor existente, incluida la nivelación SMN cuando corresponda.

## Totales y navegación

Tabla inicial de seis columnas y selección de columnas adicionales; una empresa por fila. Buscador por nombre sin distinción de tildes, NIT o patronal, con `%` y `_` literales. Gestión/mes y filtros plegables por sector, situación de empresa, orden y páginas de 20/30. El estado filtrado es la situación consolidada de la empresa en los meses seleccionados. Las vistas de deuda y notas restringen empresas con registros pertinentes.

Los resúmenes se calculan para **todo el filtro**, no para la página visible. «Saldo registrado» suma solo importes conocidos e informa cuántos períodos carecen de importe. Por empresa también se indica esa cobertura. Un total del catálogo original que requiere meses desconocidos se conserva como `null`; no se presenta una suma incompleta como total anual. No se suman los dos totales generales repetidos en el libro.

El detalle se carga al abrir una fila y presenta meses, deuda, cronograma, notas, ficha, conceptos especiales y catálogo completo. Los enlaces abren Afiliaciones, Kárdex o el expediente exacto del recibo. Las peticiones se cancelan al abandonar la pantalla o cambiar de consulta. Actualización, detalle, paginación y PDF utilizan los filtros de la última consulta confirmada aunque el formulario tenga valores pendientes.

## Contratos

- `GET /api/cotizaciones/matriz-general`: `{ data: { registros, total, pagina, paginas, tamano, resumen, sectores, estados, filtros, consultadoEn } }`.
- `GET /api/cotizaciones/matriz-general/empresas/:id`: ficha, meses, recibos, notas y todos los encabezados principales y auxiliares.
- `GET /api/cotizaciones/matriz-general/imprimir`: PDF completo de las empresas filtradas, hasta 200 por reporte. Superado el límite se responde 422 y se solicita reducir filtros, sin truncamiento silencioso.

Filtros: `gestion` obligatorio (1900–2200), `q`, `sector`, `mes` (1–12), `estado`, `vista=anual|deuda|cronograma|notificaciones|padron`, `pagina`, `tamano=20|30`, `orden=nombre|saldo`. Entradas desconocidas se rechazan. Los endpoints requieren sesión institucional; los tokens del Portal están excluidos. Respuestas `Cache-Control: no-store`.

El PDF A3 horizontal distribuye las secciones en dos columnas de lectura, conserva los campos por empresa e incluye las referencias auxiliares, conciliación, vencimientos, notas y recibos. Repite identificación de empresa y cabecera al continuar página, pagina textos extensos e incluye resumen del filtro y fecha Bolivia. No reproduce una grilla de 181 columnas ni emite una nueva notificación, recibo o sello oficial.

## Verificación

Pruebas de componentes: filtros confirmados, carga progresiva, nulos/ceros, columnas, errores y cancelación. Pruebas backend: decimales, catálogo, agregación incompleta, varios recibos y PDF extenso. Integración PostgreSQL opt-in en un esquema efímero: totales globales, páginas, búsqueda literal, discrepancias, notas, autenticación y PDF. No se insertan datos de prueba en `public`.
