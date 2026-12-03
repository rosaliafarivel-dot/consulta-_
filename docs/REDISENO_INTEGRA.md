# Rediseño visual de INTEGRA 2.0

El acceso interno usaba la preferencia del sistema operativo de forma independiente del selector de INTEGRA. La interfaz interna conservaba fondos lavanda y el Portal ya tenía una paleta cálida propia. Las rutas, formularios y componentes reutilizables están en el frontend Angular e Ionic. Los estilos de impresión y la generación de PDF se mantienen en sus plantillas.

## Paleta y componentes

| Área | Archivos | Aplicación |
| --- | --- | --- |
| Temas | `frontend/src/theme/_paleta-integra.scss` | Los nueve colores institucionales de INTEGRA y sus variantes para superficies, acciones y foco. Los estados semánticos se siguen definiendo en `variables.scss`. |
| Navegación | `frontend/src/theme/_liquid-glass.scss`, `frontend/src/global.scss`, `app-bar.component.html` y `.scss` | Cristal moderado en barras y navegación, foco visible, selección identificable por borde y apariencia accesible desde el encabezado. |
| Acceso y pantalla principal | `login.page.html`, `.scss`, `.ts` y `landing.page.scss` | Superficies cálidas en ambos temas, marca por tema y texto oscuro sobre el naranja institucional. |
| Cotizaciones y Mora | `_gestion.scss`, `_liquid-glass.scss` y `data-table.component.scss` | Pestañas, filtros, indicadores y controles comparten la paleta. Cabeceras y filas usan superficies sólidas en planillas y reportes. |
| Portal del Empleador y verificación pública | `frontend/src/theme/_paleta-portal.scss` | Paleta propia, excluida del rediseño de INTEGRA. |
| Arranque y preferencias | `assets/tema-inicial.js`, `app-routing.module.ts`, `app.component.ts` y `theme.service.ts` | Claro, oscuro o automático. La clase `tema-integra` se resuelve antes de cargar Angular y se sincroniza con la ruta activa. |

Los recursos verificados son el logotipo horizontal de INTEGRA, el logotipo institucional completo de CSCyRA y el símbolo institucional a color. El archivo de INTEGRAnet corresponde a otra marca. Para el modo oscuro se utiliza el símbolo original con el rótulo de la aplicación donde corresponde. Los PNG conservan sus colores y proporciones.

## Mantenimiento

Para incorporar una pantalla, usa los tokens `surface-*`, `text-*` y `border-*`, además de `action-fill` y `action-text` para la acción principal. Usa los tokens `status-*` para estados y conserva el acento de cada módulo. Los paneles pueden reutilizar `material-acceso.flotante` o `material-acceso.panel`. Ambos usan un fondo sólido cuando el navegador carece del filtro de fondo o el usuario prefiere menos transparencias. Las tablas deben mantener la superficie sólida y el desplazamiento dentro de su contenedor.

Cuando se cambie el fondo general, actualiza también su valor de arranque en `assets/tema-inicial.js`. Si se añade una ruta pública con identidad patronal, marca `data.paletaPortal` en el enrutador y contempla la ruta en el script de arranque.

## Comprobaciones

- Compilación de producción de Angular completada y 126 pruebas del componente raíz, Cotizaciones y Portal ejecutadas con éxito en Edge. Para las pruebas se usó la configuración local que excluye el import sin resolver de `carnet.util.spec.ts`.
- Navegación autenticada en Edge con la base QA de Mora. Se comprobó Inicio, Gestión de Planillas, Matriz, Detalle Mora, Kardex, Estado de Ingresos y Convenios en ambos temas. También se recorrieron Afiliación, Farmacia, Enfermería, Almacenes y Seguridad. Se verificaron el cambio de marca en el encabezado, los filtros avanzados de Planillas, el ancho del encabezado a 375 px en Inicio y Planillas y la apertura y el cierre del modal de notificación de Mora sin enviar datos.
- Accesos de INTEGRA y del Portal comprobados en Edge a 1366 y 375 px en claro y oscuro. Se comprobó la persistencia tras recargar y la respuesta del modo automático a la preferencia del navegador. La referencia visual anterior se capturó desde una copia del commit `5291e8b`.
- Se compararon los colores calculados del Portal y del verificador con el commit `5291e8b` en ambos modos y anchos. La navegación interna entre INTEGRA y las rutas públicas aplica la paleta correspondiente sin recargar.
- Contrastes calculados para combinaciones base. Texto sobre la acción naranja 5,91:1, texto sobre fondo claro 14,69:1, texto sobre tarjeta oscura 12,71:1 y bordes de controles 3,44:1 en claro y 4,70:1 en oscuro. Estas mediciones cubren los pares indicados.
- Afiliación / Empresas registra una excepción de Ionic en `onAriaChanged`, reproducida en el commit previo. Quedaron fuera de la prueba en navegador las sesiones patronales autenticadas, el envío de notificaciones, la paginación con varias páginas y los recorridos completos por los demás módulos. No se midió el rendimiento en equipos institucionales.
