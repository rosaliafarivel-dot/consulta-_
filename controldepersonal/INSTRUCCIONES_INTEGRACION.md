# Control de Personal dentro de INTEGRA

Desde Recursos Humanos, seleccione Control de personal en /rrhh/control-personal.
La aplicación utiliza la sesión de INTEGRA. Cada petición verifica el usuario, los
permisos del módulo y la sede en el backend principal. INTEGRA_API_ORIGIN apunta a
http://127.0.0.1:3011 por defecto. Ajustarlo si el backend escucha en otro puerto.
Los asientos internos de auditoría @integra: no tienen contraseña de acceso local.
La base laboral se conserva separada del padrón preexistente de RR. HH.

## Configuración por instalación

1. Crear una cuenta de PostgreSQL exclusiva para Control de Personal y una base vacía
   `controldepersonal_pg` de su propiedad. El respaldo contiene instrucciones DROP.
   Restaurarlo una sola vez en esa base nueva con `psql -X --single-transaction -v ON_ERROR_STOP=1 -d controldepersonal_pg -f backup_controldepersonal.sql`.
   Verificar antes el servidor, el usuario y el nombre de la base. Para una base ya
   instalada conservar los datos y comprobar las diferencias con Prisma.
2. En `controldepersonal/backend` copiar `.env.example` a `.env` sólo si falta.
   Configurar DATABASE_URL para la base independiente y una clave JWT aleatoria de al
   menos 32 caracteres. Se puede generar con `node -e "console.log(require('crypto').randomBytes(40).toString('hex'))"`.
   Mantener HOST en 127.0.0.1 y PORT en 3001. Para producción configurar NODE_ENV=production.
3. En el **backend principal** de INTEGRA aplicar `npm run prisma:deploy`, `npm run prisma:generate`
   y `npm run prisma:generate:sync`. La migración 20261214170000_integrar_control_en_rrhh
   conserva un único módulo y coloca las nueve vistas en Control de personal.
   El script integranet_menu_control_personal.sql es una alternativa para psql.
4. En `controldepersonal/backend` ejecutar `npm ci`, `npm run prisma:generate` y `npm run build`.
   En `controldepersonal/frontend` ejecutar `npm ci` y `npm run build`.
   Cuando cambie el código, repetir la compilación y reiniciar el servicio.

## Windows

Desde la raíz, `instalar-dependencias.bat` prepara los paquetes y compila el módulo.
`iniciar-integra.bat` inicia INTEGRA y también Control de Personal si existe su .env.
Para ejecutar sólo Control de Personal usar `controldepersonal/INICIAR_SISTEMA.bat`.
El frontend compilado se sirve desde el mismo proceso Node que la API.
La comprobación local es `http://127.0.0.1:3001/personal-api/health`.
El proxy de Angular requiere reiniciar Ionic tras cambiar frontend/proxy.conf.json.

## Linux con Apache

Ejecutar `npm start` como servicio desde `controldepersonal/backend` con un usuario
sin privilegios y con permisos sobre sus documentos. Conservar las carpetas archivos
y uploads fuera del directorio web y de los reemplazos de código. Mantener copias
privadas de los archivos y la base. Usar una clave nueva y revisar las cuentas del
respaldo antes de habilitar acceso en producción.

Incluir `deploy/control-personal/apache.conf` dentro del VirtualHost HTTPS, ajustando
el directorio de instalación y excluyendo /personal-api/ y /personal-app/ de cualquier
reescritura hacia index.html. Comprobar la sintaxis de Apache antes de recargarlo.
Compilar y publicar el frontend principal con su procedimiento habitual.

El navegador usa /personal-app/ y /personal-api/ en el origen de INTEGRA.
Los documentos se entregan por /personal-api/documentos/ con sesión y comprobación
de acceso. No publicar el repositorio, los respaldos, las carpetas de documentos
ni los archivos .env mediante Apache.
