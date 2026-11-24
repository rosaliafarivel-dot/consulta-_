# Bitácora recibida sin sede: revisión 2

El diagnóstico de ambos servidores muestra un INSERT con sede JSON null y
afecta_hospital=false. La sede local del hospital es 16 en Mercury y 18 en
Hyperium; esos IDs no son la causa de este caso concreto.

No se puede inferir la pertenencia de la bitácora sólo por el equipo que la
envió. Un login sin contexto autenticado o una consulta global pueden generar
legítimamente una auditoría sin sede. El diagnóstico no revela la ruta auditada
y, por sí solo, no identifica cuál de estas causas produjo el evento histórico.

## Aplicar la bitácora recibida en Hyperium

Copiar `aplicar-trazabilidad-recibida-v2.js` a
`/home/kdu/integra-conciliacion/`. Es autocontenido y no usa el archivo v1.

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
node "$HOME/integra-conciliacion/aplicar-trazabilidad-recibida-v2.js" principal --simular &&
node "$HOME/integra-conciliacion/aplicar-trazabilidad-recibida-v2.js" principal --aplicar &&
node "$HOME/integra-conciliacion/control-aplicacion.js" estado principal
```

Para el evento recibido se espera una fila nueva con sede NULL, procedencia
Mercury indicada en el detalle y recibo `APLICADO`. La
simulación revierte las filas, pero puede consumir números de secuencia. No
requiere reiniciar el backend. Se mantienen los controles de integridad,
transacciones completas y reintentos del aplicador anterior. Ningún otro modelo
admite automáticamente registros sin sede.

La bitácora sin sede será visible en la consulta global del principal, no en los
listados restringidos a una sucursal. El evento original y su huella permanecen
intactos en la bandeja y el diario de Mercury. No se aplica ninguna actualización
masiva de sedes ni se habilita la aplicación general.

## Cambios de aplicación para nuevas auditorías

El parche `auditoria-sede-20261123.patch` contiene cuatro cambios:

- Login: asigna el actor y sede de sesión a req únicamente después de validar
  credenciales y establecimiento. No usa la sede histórica del usuario.
- Auditoría: reentra en AsyncLocalStorage para finish, conservando la solicitud
  correcta aunque el evento sea emitido fuera del contexto del router.
- Sesión global: login/logout y auditoría global pueden conservar sede NULL;
  esto no da permiso a escrituras de negocio sin una sede operativa.

Los siguientes comandos sólo instalan estos cambios de código, sin SQL. Copiar
el parche a `/home/kdu/integra-conciliacion/` de cada servidor. Ejecutar desde
su carpeta backend. Git comprueba primero que los cambios sean aplicables a
esa versión; si hay diferencias incompatibles, se detiene sin sobrescribirlas.

```sh
git -C .. apply --check "$HOME/integra-conciliacion/auditoria-sede-20261123.patch" &&
git -C .. apply "$HOME/integra-conciliacion/auditoria-sede-20261123.patch"
```

En Hyperium, después de aplicar el parche:

```sh
sudo systemctl restart integra-api.service
sudo systemctl status integra-api.service --no-pager
```

En Mercury se debe reiniciar el proceso que realmente ejecuta su API. No se ha
comprobado el nombre de su unidad; no usar un servicio de otro producto ni los
servicios de intercambio como sustituto de ese reinicio. El aplicador de la
bitácora histórica es independiente del despliegue de este parche.

Validación: 22 pruebas, incluidas las de contexto concurrente, login validado,
aislamiento por sede e inserción PostgreSQL con NULL, rollback e idempotencia.
No se modificó la base de trabajo Windows ni se habilitó sincronización general.
