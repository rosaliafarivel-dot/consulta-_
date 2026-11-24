# Mercury: actualizar el cliente antes de continuar

Hyperium terminó la instalación v5. Sus identidades y colas aún esperan el intercambio con Mercury; los contadores pendientes no son un fallo de instalación.

`CLIENTE_EMPRESAS_SIN_NUMERO_PATRONAL` indica que el cliente Prisma generado de Mercury no contiene ese campo. Puede faltar también la actualización del código o las migraciones. Regenerarlo con un esquema antiguo no resuelve el problema.

## Actualizar la aplicación en Mercury

El siguiente bloque crea un respaldo privado, descarga los cambios con fast-forward, aplica las migraciones oficiales y genera el cliente con el Prisma local instalado. `&&` detiene la secuencia si falla algún paso. Git conserva los cambios locales cuando impiden el pull; no se descartan ni se hace reset.

```bash
cd "$HOME/Documents/INTEGRA/backend" &&
umask 077 &&
sudo -v &&
sudo -n -u postgres pg_dump -h /var/run/postgresql -p 5432 -Fc -d integra > "$HOME/integra-antes-actualizacion-$(date +%Y%m%d-%H%M%S).dump" &&
git -C .. pull --ff-only origin main &&
./node_modules/.bin/prisma migrate deploy &&
./node_modules/.bin/prisma generate
```

Si una migración falla porque ya existe una columna u otro objeto, el bloque se detiene. Conservar ese resultado para revisar antes de continuar.

## Compatibilidad del transporte

La v6 admite también la definición de captura de Empresa anterior a `numeroPatronal`, además de las versiones anteriores a los cuatro campos de contacto. Conserva las definiciones y los eventos originales. Un UPDATE anterior a esos campos no borra sus valores actuales en el destino.

El instalador requiere que la migración oficial de `numeroPatronal` ya exista físicamente: no sustituye esa migración ni finge que fue aplicada. La compatibilidad añadida sirve para leer el diario antiguo una vez actualizada la aplicación.

Debe actualizarse el motor en **ambos** servidores: Mercury puede tener paquetes antiguos guardados antes del primer intercambio, y Hyperium debe poder recibirlos. Usar el mismo archivo `instalar-sync-integrado-v6.js`, guardado en `/home/kdu/`.

Primero, Hyperium:

```bash
cd /opt/lampp/htdocs/INTEGRA/backend
sudo -v && node "$HOME/instalar-sync-integrado-v6.js" principal
```

Después, Mercury:

```bash
cd "$HOME/Documents/INTEGRA/backend"
sudo -v && node "$HOME/instalar-sync-integrado-v6.js" hospital
```

Se conservan respaldos, claves, mapas y puntos de control. No se inicia otro piloto ni se reemplazan las bases operativas. Las diferencias de sucursal siguen pendientes de revisión. El informe distingue instalación completada de carga y sincronización totalmente resueltas.
