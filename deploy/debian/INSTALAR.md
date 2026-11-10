# Instalar INTEGRA en Debian

Esta guía instala la aplicación web en la red local: Nginx publica el frontend, Node ejecuta la API y PostgreSQL guarda los datos. Mantén PostgreSQL accesible solo desde el servidor; no abras el puerto 5432 en el router ni en el cortafuegos.

## 1. Dependencias y clúster de PostgreSQL

El respaldo creado en Windows proviene de PostgreSQL 18. Para restaurarlo de forma compatible, usa PostgreSQL 18 también en Debian. El paquete instalado inicialmente en Debian 12 es PostgreSQL 15; no restaures el volcado de PostgreSQL 18 en PostgreSQL 15, porque PostgreSQL no garantiza compatibilidad descendente de los volcados.

Comprueba la versión base y la arquitectura:

```bash
cat /etc/debian_version
dpkg --print-architecture
```

Si confirma Debian 12 (Bookworm), configura PGDG indicando explícitamente el nombre admitido por el repositorio:

```bash
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh bookworm
sudo apt update
sudo apt install -y postgresql-18
```

El instalador intentó usar `boron` automáticamente, pero PGDG publica paquetes para `bookworm`, no para ese nombre modificado. El repositorio PGDG admite Debian 12 Bookworm y PostgreSQL 18. Si `/etc/debian_version` no confirma Debian 12, detente y dime qué muestra antes de añadir el repositorio.

Comprueba el clúster:

```bash
sudo pg_lsclusters
```

Debe aparecer PostgreSQL 18 con estado `online`. Si aparece `down`, inicia el clúster con `sudo pg_ctlcluster 18 main start`. Si no aparece el clúster 18, créalo con `sudo pg_createcluster 18 main --start`. Conserva el clúster 15 hasta confirmar que el 18 funciona y que la restauración está completa.

Instala Nginx, unzip y rsync:

```bash
sudo apt update
sudo apt install -y nginx unzip rsync
```

INTEGRA usa Angular 20 y Prisma 5. Usa Node.js 22 LTS (22.12 o superior). Comprueba `node --version` y `npm --version` antes de instalar dependencias; Node 18 incluido en algunas versiones Debian no sirve para compilar Angular 20.

## 2. Copiar el código

Extrae el paquete de código en el servidor. Si lo copiaste a `~/INTEGRA-linux.zip`:

```bash
mkdir -p ~/integra-paquete
unzip ~/INTEGRA-linux.zip -d ~/integra-paquete
sudo mkdir -p /opt/integra
sudo cp -a ~/integra-paquete/. /opt/integra/
sudo useradd --system --home-dir /opt/integra --shell /usr/sbin/nologin integra 2>/dev/null || true
sudo chown -R integra:www-data /opt/integra
sudo mkdir -p /opt/integra/backend/uploads /var/www/integra
```

El paquete no contiene `.env`, `node_modules`, copias SQL ni archivos subidos. No copies el `.env` de Windows: crea el del servidor con credenciales propias.

## 3. Base de datos

Para trasladar los datos existentes, copia por separado el archivo `integra-para-servidor-....sql` generado junto al paquete. El paquete de código no contiene la base ni credenciales. Restaura el SQL solo en una base vacía con el mismo nombre y propietario; no lo ejecutes sobre una base con datos.

Si vas a iniciar una base vacía, crea un usuario y una base:

```bash
sudo -u postgres createuser --pwprompt integra
sudo -u postgres createdb --owner=integra integra
```

Si trasladarás los datos, importa el archivo SQL después de crear la base y antes de aplicar migraciones. `psql` pedirá la contraseña del usuario `integra`:

```bash
/usr/lib/postgresql/18/bin/psql -h 127.0.0.1 -U integra -d integra -v ON_ERROR_STOP=1 -f ~/integra-para-servidor.sql
```

Si no vas a trasladar los datos, omite la importación y continúa con la base vacía.

Luego crea `/opt/integra/backend/.env` y configura los valores reales:

```dotenv
DATABASE_URL="postgresql://integra:CONTRASENA_URL_ENCODED@127.0.0.1:5432/integra?schema=public"
PORT=3011
NODE_ENV=production
JWT_SECRET="REEMPLAZAR_POR_UN_SECRETO_LARGO_ALEATORIO"
JWT_EXPIRES_IN="8h"
CORS_ORIGIN="http://IP_O_NOMBRE_DEL_SERVIDOR"
```

Codifica los caracteres especiales de la contraseña en la URL. Protege el archivo:

```bash
sudo chown integra:www-data /opt/integra/backend/.env
sudo chmod 640 /opt/integra/backend/.env
```

Instala dependencias del backend y Prisma Client:

```bash
cd /opt/integra/backend
sudo -u integra npm ci
sudo -u integra npx prisma generate
```

Después de restaurar el volcado (o para crear el esquema vacío), aplica las migraciones pendientes del proyecto:

```bash
cd /opt/integra/backend
sudo -u integra npm run prisma:deploy
```

No ejecutes scripts `seed` de demostración en una base con datos reales.

## 4. Compilar el frontend

```bash
cd /opt/integra/frontend
sudo -u integra npm ci
sudo -u integra npm run build
sudo rsync -a --delete /opt/integra/frontend/www/ /var/www/integra/
```

La configuración de producción llama a `/api`, y Nginx reenvía esa ruta a la API local.

## 5. Activar servicios

```bash
sudo cp /opt/integra/deploy/debian/integra-api.service /etc/systemd/system/integra-api.service
sudo cp /opt/integra/deploy/debian/integra.nginx.conf /etc/nginx/sites-available/integra
sudo ln -sfn /etc/nginx/sites-available/integra /etc/nginx/sites-enabled/integra
sudo rm -f /etc/nginx/sites-enabled/default
sudo systemctl daemon-reload
sudo nginx -t
sudo systemctl enable --now integra-api nginx
```

Verifica la API desde el servidor con `curl http://127.0.0.1:3011/api/health`. Desde otro dispositivo de la misma red abre `http://IP_DEL_SERVIDOR/`. Para encontrar la IP local usa `hostname -I`.

Si algo no inicia, revisa `sudo journalctl -u integra-api -n 100 --no-pager` y `sudo systemctl status nginx`.
