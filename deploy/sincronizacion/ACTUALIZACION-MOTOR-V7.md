# Actualización del motor ya instalado

Mercury confirmó su instalación: hay eventos aplicados e identidades verificadas. Las colas grandes corresponden a la carga inicial en curso; los conflictos de sede continúan pendientes según la decisión del usuario.

La v7 añade dos correcciones concretas:

- `CierreCensoEnfermeria.detalle` es una copia histórica congelada, utilizada para imprimir. Sus IDs embebidos pertenecen al origen y se conservan con la copia. El autor y la sede del registro se traducen normalmente. No se intentan convertir esos IDs históricos en enlaces a pacientes y camas actuales.
- El motor puede resolver separadores de Windows y el prefijo legado `uploads/dicom/` en rutas DICOM relativas. Prueba primero la ruta literal y sólo busca el sufijo exacto si la primera no existe. Mantiene la comprobación de límites y enlaces simbólicos de `uploads`; no realiza búsquedas por nombre en otras carpetas ni fabrica imágenes.

Los rechazos por JSON ambiguo de cierres de censo se reintentan automáticamente con esta versión. Los archivos faltantes se siguen reintentando; únicamente se retira su bloqueo cuando el archivo puede leerse realmente.

## Aplicar sólo el código del motor

Guardar `instalar-sync-integrado-v7.js` en `/home/kdu/` de ambos equipos. Con la opción **`--actualizar-motor`** se verifican las unidades, se guardan sus versiones anteriores y se cambia el ejecutable. Se mantienen las colas, claves, mapas, revisión de sedes y estado del aplicador. No se ejecutan migraciones ni se publica otra carga inicial.

Primero en Hyperium:

```bash
cd /opt/lampp/htdocs/INTEGRA/backend
sudo -v && node "$HOME/instalar-sync-integrado-v7.js" principal --actualizar-motor
```

Después en Mercury:

```bash
cd "$HOME/Documents/INTEGRA/backend"
sudo -v && node "$HOME/instalar-sync-integrado-v7.js" hospital --actualizar-motor
```

El intercambio de Mercury se inicia sin bloquear la terminal y continúa cada cinco minutos. `actualizado:true` confirma el cambio del motor, no que todas las colas y revisiones estén resueltas.

## Comprobar las imágenes de Mercury

`backend/src/modules/dicom` contiene código JavaScript. Los archivos médicos son distintos y el backend los busca bajo `backend/uploads/dicom`.

Una revisión de sólo lectura, con el mismo archivo:

```bash
cd "$HOME/Documents/INTEGRA/backend"
node "$HOME/instalar-sync-integrado-v7.js" hospital --revisar-archivos
```

La salida muestra la carpeta esperada y cantidades de registros, archivos encontrados, no disponibles, inaccesibles o rutas inseguras. No imprime nombres de pacientes ni rutas individuales. Encontrar imágenes en otra carpeta no demuestra que correspondan a las instancias registradas; deben recuperarse las imágenes originales asociadas a sus rutas.
