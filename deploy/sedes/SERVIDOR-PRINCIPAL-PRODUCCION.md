# Habilitar Servidor principal en el central Linux

## Por qué no aparecía

La implementación anterior permitía la opción únicamente en el equipo Windows
de desarrollo, con base local y fuera de `NODE_ENV=production`. Por eso no podía
aparecer en los servidores Linux aunque se copiaran los SQL de sucursales.

**Servidor principal es una opción virtual del login. No se inserta como una
fila en `establecimientos` y no requiere una migración SQL nueva.** El acceso
global exige una cuenta con rol `admin` y configuración del backend central.

## Alternativa desde pgAdmin: activación SQL

Esta revisión añade lectura de configuración SQL al arrancar el backend. Si las
variables de systemd no coinciden con las de la terminal, se puede habilitar el
central mediante `06_activar_servidor_principal.sql`.

1. Subir el backend actualizado, especialmente `src/server.js` y
   `src/config/servidor-principal-local.js`. El código anterior no consulta esta
   configuración y no se puede corregir únicamente con un INSERT.
2. Respaldar y abrir Query Tool de la base **integra del central**. Ejecutar
   completo `06_activar_servidor_principal.sql`. Es repetible y crea/actualiza
   únicamente una fila en `public.integra_configuracion_servidor`.
3. Ejecutar `sudo systemctl restart integra-api.service` y recargar el login.
   Al arrancar, la API carga la configuración de esa base; no hace consultas
   globales de configuración durante cada operación de negocio.
4. Comprobar la API de login y el diagnóstico. El diagnóstico debe indicar
   `origen: sql`, `perfil: principal`, `habilitado: true`.

El SQL no inserta un establecimiento con ID -1 ni cambia matrículas, cuentas o
contraseñas. La configuración pertenece al servidor: excluir esta tabla de la
sincronización de sedes. En hospital mantener `INTEGRA_PERFIL_SERVIDOR=sucursal`
y `SERVIDOR_PRINCIPAL_HABILITADO=0`, que prevalecen aunque una copia conserve la
fila del central. Una fila SQL deshabilitada también deshabilita el modo central;
el cambio se toma después de reiniciar.

Si la cuenta PostgreSQL de la aplicación difiere del propietario que ejecutó
el SQL, concederle SELECT sobre esta tabla. No se requieren permisos de escritura
para que la API la lea. Un problema de lectura se avisa al iniciar el servicio.
La configuración .env sigue disponible para instalaciones sin esta tabla.

## En el principal de producción

1. Desplegar el backend completo de esta revisión. Incluye configuración,
   autenticación, middleware por sede y catálogo de login. Desplegar también el
   frontend actualizado que consulta `/api/establecimientos?paraLogin=true`,
   reconoce el identificador virtual y muestra el selector para filtrar/operar.
   Subir sólo un SQL no actualiza esta funcionalidad ni las correcciones de
   Afiliación y Reservas.
2. Confirmar el nombre real de la base de producción en pgAdmin:

   ```sql
   SELECT current_database();
   ```

3. Agregar al entorno **del proceso backend central** estas tres variables,
   sustituyendo el nombre de la base por el resultado anterior:

   ```dotenv
   INTEGRA_PERFIL_SERVIDOR=principal
   SERVIDOR_PRINCIPAL_HABILITADO=1
   SERVIDOR_PRINCIPAL_BASE=TU_BASE_DE_PRODUCCION
   ```

   Se incluye `principal-produccion.env.example` como referencia. No reemplazar
   el `.env` completo ni copiar el de Windows: conservar `DATABASE_URL`,
   `JWT_SECRET`, usuarios, contraseñas, puertos y demás configuración existente.
   No se necesita `SERVIDOR_PRINCIPAL_LOCAL=1` ni el nombre del equipo Windows.
   PostgreSQL puede estar en el mismo equipo o en un servidor privado distinto.

4. Reiniciar/recrear el proceso para que reciba las variables nuevas. Usar el
   mismo gestor con el que ya funciona la API:

   - **systemd:** editar el `EnvironmentFile` o `Environment` de la unidad real y
     reiniciar esa unidad. Si se cambió el archivo de unidad, ejecutar primero
     `sudo systemctl daemon-reload`. No asumir un nombre de servicio inventado.
   - **PM2:** si las variables vienen del archivo ecosystem o del entorno de
     PM2, actualizarlas allí y reiniciar el proceso correspondiente con
     `--update-env`. Si proceden de `backend/.env`, comprobar que el directorio
     de trabajo sea `backend` y que no haya variables de PM2 que las contradigan.
   - **Docker Compose:** añadirlas al `environment` o `env_file` del servicio API
     y recrear ese servicio con la imagen de código actualizada. Reiniciar un
     contenedor sin recrearlo no cambia su entorno definido por Compose.

5. Cerrar sesión y recargar la página; si hay una versión anterior en caché,
   hacer una recarga completa. Elegir **Servidor principal** e ingresar con una
   cuenta administradora. Las cuentas de sucursal siguen limitadas a su sede.

## En hospital y otras sucursales

Mantener el perfil de sucursal explícitamente; ver `hospital.env.example`:

```dotenv
INTEGRA_PERFIL_SERVIDOR=sucursal
SERVIDOR_PRINCIPAL_HABILITADO=0
```

No llevar al hospital el `.env` del central. No es necesario modificar el
entorno Windows, que conserva su configuración de desarrollo anterior.

## Comprobar que el despliegue es el correcto

Desde la carpeta `backend` instalada en el servidor:

```sh
node scripts/diagnosticar-servidor-principal.js
```

El diagnóstico lee configuración, no modifica la base ni muestra credenciales. Debe informar
`habilitado: true` y `perfil: principal`. Si el archivo no existe, todavía no se
desplegó esta revisión. Esta comprobación evalúa el entorno de esa terminal y el
`.env` del backend: el gestor del servicio puede usar otro entorno. La respuesta
de la API es la comprobación definitiva del proceso que atiende usuarios.

Abrir en el navegador la ruta de la API publicada:

```text
https://integra.csc.tecnologia.bo/api/establecimientos?paraLogin=true
```

En `data` debe aparecer un objeto con `stb_id: -1` y
`stb_nombre: "Servidor principal"`. La ruta sin `?paraLogin=true` continúa
devolviendo sólo establecimientos reales: los formularios no deben asignar una
persona o activo al identificador virtual.

Si el diagnóstico dice habilitado y la API no lo muestra, comprobar proceso sin
reiniciar, imagen/directorio anterior, variables del gestor, balanceador con
instancias desactualizadas y caché del proxy. Si la API lo muestra y el login no,
falta publicar o recargar el frontend correcto. Si el login responde 403,
comprobar rol `admin` y que todas las instancias de API compartan la misma
configuración. No cambiar contraseñas para resolverlo.

Si aparece un error de columna inexistente, falta desplegar las migraciones de
sede del proyecto; la configuración de principal no sustituye el procedimiento
de `TODOS-LOS-MODULOS.md`. Los 409 de registro se revisan aparte siguiendo
`docs/observaciones-afiliacion-reservas-20261118.md`.

## Comportamiento habilitado

- «Todas las sucursales» consulta globalmente los datos de **esa base central**.
- Elegir una sucursal filtra y recarga los datos; las modificaciones quedan
  limitadas a esa sucursal y conservan la pertenencia de sus registros.
- No se añade una sucursal física ni se modifican cuentas o contraseñas.
- Poner `SERVIDOR_PRINCIPAL_HABILITADO=0` y reiniciar invalida las sesiones
  globales; las sesiones normales siguen funcionando con su filtro.
- No habilita la sincronización entre bases. Los datos que sólo existan en una
  base hospitalaria seguirán sin estar en el central hasta implementar el
  intercambio descrito en `deploy/sincronizacion/README.md`.

## Verificación de esta revisión

Pasaron las pruebas de configuración para Linux/producción con perfil y base
explícitos, rechazo del perfil sucursal y conservación del modo Windows. En una
copia PostgreSQL se comprobaron login, vista global de 186 modelos, edición y
filtrado por sucursal, restricción a administradores y deshabilitación del modo
principal al cambiar al perfil sucursal. **No se accedió ni se aplicaron cambios
directamente al servidor de producción.**
