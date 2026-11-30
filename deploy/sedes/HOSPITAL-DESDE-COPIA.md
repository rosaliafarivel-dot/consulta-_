# Actualizar el hospital cuando su base es una copia con varias sedes

## Caso confirmado

El hospital actualizó su copia Git en `~/Documents/INTEGRA` al commit `21efbf2`.
Su PostgreSQL `integra` todavía tenía pendientes las migraciones
`20261118140000_personas_sede` y `20261118160000_sedes_todos_modulos`.
La base contiene datos de varias sucursales. **Añadir columnas y reiniciar no
basta**: las filas antiguas quedarían sin sede y el filtro las ocultaría.

El archivo nuevo `07_preparar_hospital_desde_copia.sql` reúne la clasificación
institucional y la preparación hospitalaria en una sola transacción. No está en
el commit `21efbf2` descargado anteriormente: transferir el archivo nuevo al
hospital o abrirlo desde la estación con pgAdmin conectada al hospital.

## Procedimiento

1. Confirmar la carpeta real usada por el servicio del hospital:

   ```sh
   sudo systemctl show integra-api.service --property=WorkingDirectory --property=FragmentPath
   ```

   Si apunta a otra instalación distinta de `~/Documents/INTEGRA/backend`,
   actualizar esa instalación preservando su `.env` y `uploads`; no reiniciar una
   copia antigua esperando que utilice los archivos de otra carpeta. Si el
   servicio no existe, identificar primero cómo se inició la API hospitalaria.

2. Programar una pausa de uso y respaldar la base del hospital en pgAdmin:
   **Backup → formato Custom**, comprobar que terminó, y guardar también sus
   adjuntos. No reemplazar esta base por la de Windows. Detener el servicio real
   durante la migración/clasificación; si se confirmó la unidad anterior:

   ```sh
   sudo systemctl stop integra-api.service
   ```

3. Desde la carpeta `backend` actualizada, con el `.env` propio del hospital:

   ```sh
   ./node_modules/.bin/prisma migrate deploy
   ./node_modules/.bin/prisma generate
   ./node_modules/.bin/prisma migrate status
   ```

   Ejecutar una a una, deteniéndose ante errores. El proyecto utiliza Prisma
   5.22.0 del lockfile, no Prisma 8 descargado desde la raíz. La instalación de
   dependencias ya realizada fue `npm ci --include=dev`.

4. En pgAdmin, abrir la conexión del **hospital** y comprobar el destino:

   ```sql
   SELECT current_database(), inet_server_addr(), inet_server_port();
   ```

   Abrir y ejecutar **completo** `07_preparar_hospital_desde_copia.sql`, sin
   seleccionar fragmentos. Ante un error, ejecutar `ROLLBACK;`, guardar el
   mensaje y revisar antes de iniciar la API. No ejecutar los SQL de limpieza o
   activación del principal sobre el hospital.

5. El resultado final debe mostrar sólo el Hospital de segundo nivel de Obrajes
   como establecimiento activo y una sucursal de Farmacia activa. La
   configuración SQL de servidor queda `perfil=sucursal`, `habilitado=false`.
   Mantener en el entorno del backend:

   ```dotenv
   INTEGRA_PERFIL_SERVIDOR=sucursal
   SERVIDOR_PRINCIPAL_HABILITADO=0
   ```

6. En la instalación de frontend que realmente publica el servidor:

   ```sh
   npm ci --include=dev
   npm run build -- --configuration production
   ```

   Publicar el resultado de `frontend/www` en el destino configurado de Apache
   o del servidor web. No basta compilar otra copia que el servidor no publique.

7. Iniciar la unidad confirmada, revisar su estado y volver a ingresar en la
   aplicación para renovar la selección de sede y datos en memoria:

   ```sh
   sudo systemctl start integra-api.service
   sudo systemctl status integra-api.service --no-pager
   ```

   Comprobar altas CE/CN, vínculo familiar, planificación, ausencias, y que los
   listados correspondan al hospital. Si la copia conservaba la misma clave JWT
   y sesiones de otros entornos, usar una clave propia del hospital e invalidar
   esas sesiones anteriores; los usuarios deberán volver a iniciar sesión.

## Qué hace el SQL 07

Dentro de **una única transacción**:

1. Prepara el catálogo institucional completo para poder reconocer procedencias.
2. Clasifica Personas y Padrón legado con las reglas de texto ya acordadas.
3. Clasifica los modelos operativos siguiendo ubicación y relaciones.
4. Deja únicamente el hospital activo para el login y Farmacia.
5. Deshabilita la configuración SQL de «Servidor principal» heredada de la copia.
6. Comprueba el catálogo final y confirma, o revierte todo ante un error.

Conserva las asignaciones ya existentes. Un afiliado identificado como Tarija
permanece en Tarija. Los casos sin señal identificable quedan en Oficina
Nacional, según la regla previamente acordada; **no se convierten en registros
del hospital** por ejecutar el archivo allí. La clasificación puede añadir
eventos de auditoría de los disparadores existentes; se conservan los anteriores.

No borra identidades, usuarios, activos, pacientes ni movimientos. Los registros
de otras sedes permanecen físicamente en la base y el filtrado de la aplicación
no sustituye la extracción física ni las restricciones del acceso directo a
PostgreSQL. Tampoco implementa sincronización ni garantiza que los textos
históricos ambiguos identifiquen el establecimiento exacto: esos casos requieren
revisión y reasignación autorizada.

## Validación realizada

Prueba sobre una nueva copia local de revisión, nunca sobre el hospital real:

- Contenido previo conservado en 185 modelos (se excluye el catálogo de
  sucursales de Farmacia cuyos estados se ajustan deliberadamente). Para
  auditoría se comprueba que los eventos previos no cambien, permitiendo eventos
  nuevos legítimos de la clasificación.
- Un único hospital y sucursal de Farmacia activos.
- Persona con regional Tarija conservada en Tarija, caso sin ubicación en
  Oficina Nacional y activo por zona hospitalaria asignado al hospital.
- Fallo forzado antes del commit: catálogo y clasificación se revierten.
- Segunda ejecución sin duplicar ni borrar registros.

Para regenerar el paquete desde la raíz del repositorio:

```text
node backend/scripts/generar-sql-hospital-desde-copia.js
```

No aplicar este archivo en el central ni en el Windows de desarrollo.
