# Transporte del diario operativo por HTTPS

Estado: captura instalada en ambas bases integra para 211 modelos. Este paquete
transporta esos eventos reales a una bandeja privada del otro nodo. NO contiene
todavía el aplicador de cambios a tablas de negocio. Por tanto, recibir eventos
no hace que las pantallas de personas o afiliaciones se actualicen todavía.

No reemplaza bases con la copia del día 20, no reinstala Docker ni modifica
los motores SymmetricDS piloto. No cambia el backend API ni Mercurio.

## 1. Preparar ambos nodos

Guardar transporte-eventos-reales.js en /home/kdu/integra-conciliacion/ de ambos.
Usa Node y Prisma del backend ya instalado. Genera una clave específica mediante
HMAC con separación de propósito a partir del secreto compartido que ya existe
en /home/kdu/integra-piloto-sync/secretos-piloto.json. No imprime ni transmite ese
secreto; guarda la clave derivada localmente con permisos 600. Una futura rotación
debe coordinar ambos nodos. No enviar configuracion.json al chat ni a la carpeta web.

Hyperium:

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
sudo -v
node "$HOME/integra-conciliacion/transporte-eventos-reales.js" configurar principal
```

Mercury:

```sh
cd "$HOME/Documents/INTEGRA/backend"
sudo -v
node "$HOME/integra-conciliacion/transporte-eventos-reales.js" configurar hospital
```

Las dos huellaClave deben coincidir. La huella no es el secreto. Si difieren,
detener la configuración y revisar qué archivo compartido se usó, sin generar
otro ni publicar su contenido. Los servicios todavía no se inician en este paso.

El preparador añade tablas técnicas de recepción, acuses, esquemas y nonces en
integra_sync_runtime. Da al usuario existente del backend los permisos mínimos
necesarios sobre esas tablas, lectura del diario y actualización del indicador
de envío. No otorga nuevos permisos de escritura a las tablas públicas.

## 2. Arrancar receptor en Hyperium

```sh
sudo install -m 644 "$HOME/integra-transporte-real/integra-sync-transporte.service" /etc/systemd/system/integra-sync-transporte.service
sudo systemctl daemon-reload
sudo systemctl enable --now integra-sync-transporte.service
curl --fail --silent --show-error --max-time 10 http://127.0.0.1:31426/salud
```

Debe responder servicio=integra-transporte-real, aplicacionAutomatica=false.
Si falla, revisar:

```sh
sudo journalctl -u integra-sync-transporte.service -n 30 --no-pager
```

No matar procesos de otros servicios si el puerto ya está ocupado.

## 3. Publicar únicamente la ruta en Apache de Hyperium

Respaldar la configuración, abrir su VirtualHost HTTPS de INTEGRA y añadir el
bloque una sola vez, antes de cualquier ProxyPass genérico. Conservar /api/ y
la ruta del piloto existentes.

```sh
sudo cp -a /opt/lampp/etc/extra/httpd-ssl.conf "/opt/lampp/etc/extra/httpd-ssl.conf.bak-$(date +%Y%m%d-%H%M%S)"
sudo nano +274 /opt/lampp/etc/extra/httpd-ssl.conf
```

Dentro del VirtualHost integra.csc.tecnologia.bo:

```apache
ProxyPass "/integra-sync-real/" "http://127.0.0.1:31426/" connectiontimeout=5 timeout=90
ProxyPassReverse "/integra-sync-real/" "http://127.0.0.1:31426/"
<Location "/integra-sync-real/">
    LimitRequestBody 8388608
</Location>
```

```sh
sudo /opt/lampp/bin/apachectl -t -D SSL && sudo /opt/lampp/bin/apachectl -k graceful -D SSL
curl --fail --silent --show-error --max-time 20 https://integra.csc.tecnologia.bo/integra-sync-real/salud
```

La salud es pública y no muestra datos, conteos ni credenciales. El endpoint de
intercambio exige firma. No poner claves en URLs ni habilitar logs de cuerpos.

## 4. Intercambiar manualmente desde Mercury

```sh
cd "$HOME/Documents/INTEGRA/backend"
node "$HOME/integra-transporte-real/control.js" intercambiar hospital
```

Se espera intercambioHTTPS=true. Los conteos pueden ser cero si nadie ha cambiado
datos desde instalar la captura. Los acuses sólo confirman recepción en bandeja;
aplicadosEnNegocio=0 y aplicacionAutomatica=false son intencionales. No afirmar
sincronización funcional de INTEGRA con este resultado.

## 5. Programar Mercury cada cinco minutos, tras probar el intercambio

```sh
sudo install -m 644 "$HOME/integra-transporte-real/integra-sync-intercambio.service" /etc/systemd/system/integra-sync-intercambio.service
sudo install -m 644 "$HOME/integra-transporte-real/integra-sync-intercambio.timer" /etc/systemd/system/integra-sync-intercambio.timer
sudo systemctl daemon-reload
sudo systemctl enable --now integra-sync-intercambio.timer
sudo systemctl start integra-sync-intercambio.service
sudo journalctl -u integra-sync-intercambio.service -n 20 --no-pager
```

El servicio intenta vaciar lotes durante un máximo aproximado de cuatro minutos,
sin crear ejecuciones solapadas por el temporizador. Una caída de red deja los
eventos pendientes: los acuses por UUID permiten reintentos idempotentes. No usa
un cursor que pueda saltarse transacciones que confirman fuera de orden.

## Garantías y trabajo restante

- Verificación TLS estándar de Node, sin certificados deshabilitados.
- HMAC sobre contexto, tiempo, nonce y cuerpo. Nonces persistidos contra replay.
- Firmas también en la respuesta. No se registran cuerpos o claves en logs.
- El principal entrega sólo eventos con afecta_hospital=true; otros eventos del
  principal quedan en su diario. Mercury envía sus eventos locales al principal.
- Metadatos y manifiestos transaccionales permiten reconocer grupos incompletos.
- Un UUID repetido con contenido distinto produce rechazo, no sobrescritura.
- Eventos mayores de unos cuatro MiB quedan pendientes y se informan; todavía
  requieren transporte por fragmentos. El resto puede seguir intercambiándose.
- El historial y la bandeja no se purgan automáticamente: definir retención tras
  implementar y verificar la aplicación, confirmación y archivo definitivos.
- Faltan el aplicador con traducción de referencias, la carga inicial actualizada,
  adaptadores de campos no relacionales, los adjuntos externos y resolución de
  conflictos. El transporte por sí solo no satisface la sincronización pedida.

Verificación local: seis pruebas del protocolo y HTTP; preparación de permisos
para un rol sin superusuario en una copia PostgreSQL y rollback. El servicio
Linux, el proxy y el intercambio entre ambos hosts deben comprobarse en ellos.
