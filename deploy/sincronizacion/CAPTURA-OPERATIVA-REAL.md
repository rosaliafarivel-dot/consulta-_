# Captura de cambios en las bases operativas — 23/11/2026

La copia unificada pasó la verificación: 15.032 filas principales intactas,
14.500 filas hospitalarias con destino, 768 filas agregadas y 725 diferencias
archivadas. Su corte es del 20/11; no sustituir una base actual por esa copia.

Esta etapa instala un diario transaccional sobre las tablas de negocio de las
bases integra actuales. Es instalación real, no otra base piloto. Todavía no
implementa el transporte ni la aplicación de eventos a la otra base.

## Instalación

Guardar instalar-captura-real.js en /home/kdu/integra-conciliacion/ de ambos nodos.

Hyperium:

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
sudo -v
node "$HOME/integra-conciliacion/instalar-captura-real.js" principal --instalar
```

Mercury:

```sh
cd "$HOME/Documents/INTEGRA/backend"
sudo -v
node "$HOME/integra-conciliacion/instalar-captura-real.js" hospital --instalar
```

## Efectos y límites

- Añade el esquema integra_sync_runtime, sus tablas y funciones, y un trigger por
  tabla de negocio incluida. No actualiza ni elimina filas de las tablas públicas.
- Conserva la PK local, la operación, antes y después, versión del modelo y
  transacción de origen. Mantiene versiones antiguas de los metadatos.
- No cambia IDs ni estados de sedes. Detecta Hospital Obrajes por nombre, para
  identificar su ID local diferente en cada nodo.
- No captura usuarios, permisos, navegación, tokens, perfiles ni configuración
  local. Incluye catálogos de negocio como empresas y medicamentos.
- No accede a red, no modifica .env ni requiere reiniciar el backend o Apache.
- La captura forma parte de la transacción de negocio. Un rollback tampoco deja
  su evento confirmado. No se ocultan errores de captura: si no puede guardar el
  evento, la modificación de negocio falla, conservando consistencia.
- Se usa lock_timeout=2s y una transacción para la instalación; si hay bloqueo o
  error se revierte. No parar servicios ni alterar permisos para eludir un fallo.
- Un trigger con el mismo nombre que pertenezca a otra función causa rechazo.
- Excluye el diario de la captura, y reconoce el marcador de aplicación remota
  para impedir futuros ecos. No tiene un aplicador remoto instalado todavía.
- El diario contiene datos personales. Se revoca acceso PUBLIC y sólo los roles
  administrativos pueden leerlo. No exportar su contenido ni abrirlo por HTTP.
- No borra eventos automáticamente. Requiere retención/confirmación y monitorizar
  su crecimiento cuando se instale el transporte definitivo.

El resultado esperado incluye capturaInstalada=true, envioHabilitado=false y
aplicacionHabilitada=false. Estos últimos valores son intencionales: la captura
no equivale a una sincronización completa. Compartir sólo la salida resumida.

La captura empieza en la instalación, no reconstruye las modificaciones entre el
20/11 y el 23/11. La carga inicial final deberá leer las bases actuales con captura
ya instalada, preservar cambios concurrentes y comprobar conflictos y adjuntos.
No usar la copia antigua como reemplazo ni purgar el diario.

Verificación local: tres pruebas unitarias; ejecución del instalador completo
para 211 modelos sobre una copia local, captura bajo rol sin superusuario y
rollback; prueba de SQL NULL frente a JSON null y marcador sin eco. La base de
desarrollo original no se usó como destino de escritura de estas pruebas.
