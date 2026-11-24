# Instalador v5: captura de empresas y recuperación del transporte

La revisión de Hyperium confirmó que su captura de Empresa no incluía cuatro campos opcionales de texto: `celularOficial`, `correoOficial`, `empleadoContacto` y `regionalPatronal`.

La v5 verifica específicamente esa ampliación. Después de crear y comprobar un respaldo:

- Conserva la definición anterior en `versiones_modelos` y registra la nueva definición de Empresa.
- Comprueba o agrega las cuatro columnas de texto nullable. No elimina columnas ni cambia valores existentes. Otras diferencias de esquema siguen requiriendo revisión.
- Actualiza la definición que usa el disparador de captura; no borra, renumera ni cambia las huellas originales del diario.
- Al leer eventos de una versión anterior compatible, adapta sólo los campos opcionales que no existían. Un UPDATE anterior no borra valores nuevos porque esos campos no cambian entre su antes y después. El paquete recibido y el evento original se conservan.
- Mantiene el contador patronal como configuración local: no mezcla los correlativos internos de los servidores.

En Mercury, un primer intercambio con conexión rechazada, DNS temporalmente inaccesible o receptor HTTP 404/502/503/504 queda pendiente y se reintenta cada cinco minutos. No se afirma que haya sincronizado. Los errores de firma/autenticación, validación de datos o aplicación siguen provocando un fallo explícito.

Si un servicio falla, la salida intenta incluir el código JSON emitido por el proceso (`falloServicio`). Si ya se cambió el esquema o las unidades, la recuperación conserva la versión compatible del transporte con el aplicador deshabilitado, en vez de restituir un ejecutable antiguo que no entiende la captura actual. Se conservan las unidades originales en el respaldo para revisión.

## Aplicación

Guardar el mismo archivo `instalar-sync-integrado-v5.js` en `/home/kdu/` de ambos equipos. Ejecutar primero en Hyperium:

```bash
cd /opt/lampp/htdocs/INTEGRA/backend
sudo -v && node "$HOME/instalar-sync-integrado-v5.js" principal
```

Y después en Mercury:

```bash
cd "$HOME/Documents/INTEGRA/backend"
sudo -v && node "$HOME/instalar-sync-integrado-v5.js" hospital
```

No requiere editar la base con SQL manual, eliminar respaldos ni regenerar claves. La carga continúa con los puntos de control existentes. Las discrepancias de sucursal permanecen pendientes, conservando ambas versiones.

Si el cliente Prisma instalado es tan antiguo que ni siquiera incluye `numeroPatronal`, el instalador lo identifica con `CLIENTE_EMPRESAS_SIN_NUMERO_PATRONAL`; en ese caso hace falta completar la actualización de la aplicación. La v5 no reemplaza el despliegue del backend ni el frontend.

Las pruebas locales utilizan dos bases nuevas, aisladas, creadas a partir de una copia de revisión y eliminadas al terminar. Incluyen el cambio de captura de Empresa, conservación de eventos de ambas versiones y transmisión bidireccional de los cuatro campos. El arranque real de systemd y el recorrido HTTPS se confirman al ejecutar esta revisión en Linux.
