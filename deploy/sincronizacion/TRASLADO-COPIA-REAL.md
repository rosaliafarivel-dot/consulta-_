# Reunir las copias para la carga inicial real

Estado confirmado el 20/11/2026:
- Hyperium: integra_revision_sedes_real_p_20261120201232_c58f4a.
- Mercury: integra_revision_sedes_real_h_20261120201043_725cc8, sedes alineadas,
  documentos 66, 103 y 106 corregidos a CI. Son cambios en copia, no en integra.
- Transporte piloto bidireccional HTTPS comprobado. Aún no captura tablas reales.

El ensayo de unión necesita ambas copias en Hyperium. Se traslada la copia de
Mercury cifrada con AES-256-GCM y clave aleatoria protegida mediante RSA-OAEP-SHA256.
La clave privada de recepción permanece en Hyperium. Se verifica la huella SHA256
mostrada por Mercury y la etiqueta GCM antes de ejecutar cualquier restauración.
Esta herramienta NO implementa todavía la unión ni activa replicación.

Guardar trasladar-copia-sincronizacion.js en
/home/kdu/integra-conciliacion/ en ambos servidores. Mantener la transferencia de
archivos fuera de las carpetas web. El respaldo contiene datos reales, usuarios y
posiblemente credenciales almacenadas: no adjuntarlo al chat, ni siquiera cifrado.

## Hyperium: generar claves nuevas una sola vez

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
node "$HOME/integra-conciliacion/trasladar-copia-sincronizacion.js" crear-claves "$HOME/integra-claves-carga-20261120"
```

Copiar sólo receptor-publica.pem de la carpeta generada a
/home/kdu/integra-conciliacion/receptor-publica.pem en Mercury mediante el
intercambio de archivos de la conexión remota que ya utiliza el operador.
No copiar receptor-privada.pem. No necesita nuevas conexiones a PostgreSQL públicas.

## Mercury: exportar la copia preparada

```sh
cd "$HOME/Documents/INTEGRA/backend"
sudo -v
node "$HOME/integra-conciliacion/trasladar-copia-sincronizacion.js" exportar integra_revision_sedes_real_h_20261120201043_725cc8 "$HOME/integra-conciliacion/receptor-publica.pem" "$HOME/integra-hospital-carga-20261120.enc"
```

Conservar el valor sha256 de la salida. Transferir el archivo cifrado
/home/kdu/integra-hospital-carga-20261120.enc a la misma ruta en Hyperium mediante
intercambio privado de archivos. No copiar .env, claves privadas ni dumps en claro.

## Hyperium: importar a una base nueva de ensayo

Reemplazar HUELLA_SHA256_DE_MERCURY por los 64 caracteres exactos de la salida:

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
sudo -v
node "$HOME/integra-conciliacion/trasladar-copia-sincronizacion.js" importar "$HOME/integra-hospital-carga-20261120.enc" "$HOME/integra-claves-carga-20261120/receptor-privada.pem" HUELLA_SHA256_DE_MERCURY
```

El resultado identifica una base nueva integra_revision_sedes_import_h_...
Sin DROP ni --clean. createdb rechaza bases existentes; restore es transaccional.
Conservar las carpetas de trabajo privadas incluso si falla un paso, para revisar.
El archivo descifrado permanece en HOME con permisos 600, carpeta 700.
Compartir únicamente la salida JSON, que no incluye filas ni claves.

La huella de Mercury debe obtenerse de su salida de terminal confiable. La clave
pública permite cifrar para el receptor, pero no prueba por sí sola la identidad
del remitente. No importar archivos recibidos de terceros o con otra huella.

Verificación local: tres pruebas de cifrado, integridad y rechazo de sobrescritura;
el dump y la restauración Linux deberán verificarse con estas copias.
Los pasos posteriores son resolver los mapas de referencias, preservar versiones
en conflicto, ensayar la carga y configurar captura y aplicación de cambios reales.
