# Verificación de impresión del Portal del Empleador

Fecha: 16 de noviembre de 2026. Base: `dc7599d`.

## Problema reproducido

La liquidación generaba cinco casillas oscuras en la segunda fila de metadatos. Se ocultaban fecha de pago, fecha anterior, UFV y cotizaciones. El flujo PDF conservaba el color de relleno usado por el texto anterior: dibujar otra casilla sin restablecer el blanco heredaba ese color oscuro.

También había cabeceras azules con texto blanco, fondos grises y amarillos, valores rojos y razones sociales largas recortadas o superpuestas con la regional.

## Correcciones

- Cada casilla fija explícitamente relleno blanco y borde negro inmediatamente antes de dibujarse. Se aplica también a cabeceras, totales y sellos.
- Todos los textos y líneas de los tres formularios descargables son negros. El archivo del logotipo institucional se conserva.
- La liquidación separa el título del cajetín NTC y adapta la altura de metadatos a razones sociales extensas.
- Los metadatos del COT.01 y el encabezado conservan todas las líneas del texto. Las firmas de la nómina pasan a otra página cuando no queda espacio, en lugar de superponerse con las últimas filas.
- La impresión HTML (`Imprimir todo`) fuerza fondo blanco, letras y bordes negros incluso frente a colores inline o gráficos de fondo activados. Estos estilos solo afectan a impresión.
- Los recibos y boletas complementarias nuevos utilizan texto negro sobre papel blanco. Los comprobantes históricos ya almacenados permanecen inmutables.
- Se reemplazó la nota que pedía editar celdas rojas por una indicación coherente con el documento impreso de consulta.

## Evidencia

| Escenario | Documentos | Páginas |
| --- | ---: | ---: |
| Datos normales | Planilla, liquidación y COT.01 | 3 |
| 120 trabajadores, 55 casos SMN y razón social extensa | Planilla de 14 páginas, liquidación y COT.01 | 16 |
| Nómina vacía y datos opcionales vacíos | Planilla, liquidación y COT.01 | 3 |
| Pago parcial de prueba | Recibo y complementaria | 2 |
| Total | 11 PDF | 24 |

Se rasterizaron las 24 páginas a PNG con PyMuPDF. Se revisaron visualmente los formularios, los casos con razón social larga, la paginación de la nómina y ambos comprobantes. El análisis de cada página verificó rellenos vectoriales blancos, textos y bordes negros y ausencia de texto fuera de los límites del papel. Se comprobó la presencia de los 120 documentos de identidad y de los metadatos que antes quedaban ocultos.

Las pruebas de navegador inspeccionan los operadores gráficos PDF, incluido el color heredado después de texto, con 0, 1 y 120 trabajadores. También comprueban la cascada real de los estilos de impresión de los formularios Angular, sin llamadas HTTP reales.

- Frontend: **125 pruebas aprobadas en Edge Headless**.
- Backend: **440 pruebas aprobadas, 38 suites**, incluida integración en esquemas PostgreSQL aislados y regresiones de impresión de comprobantes.
- Lint completo: correcto.
- Compilación de producción: correcta; se conservan los avisos existentes de estilos, Sass y dependencias CommonJS.

## Reproducción

Desde `integra/`:

```powershell
$env:CHROME_BIN='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm.cmd test -- --configuration=ci --browsers=ChromeHeadless --reporters=dots
npm.cmd --prefix ../backend run test:integration
npm.cmd run lint
npm.cmd run build -- --progress=false
```

Los ejemplos, sus imágenes y el análisis JSON se guardan localmente en `.local/qa-pdfs-portal/` y no se incluyen en Git. Los datos son ficticios; no se emitieron pagos ni comprobantes sobre expedientes reales. Se validaron archivos y representación digital; no se realizó una impresión física ni se comprobaron controladores de impresora. Para aplicar el cambio, recompilar frontend y reiniciar backend; los formularios descargados anteriormente deben volver a generarse.
