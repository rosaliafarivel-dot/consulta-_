# Sincronización de sedes con producción cada cinco minutos

Estado: **preparación y diagnóstico; intercambio todavía no instalado ni activo**.
Principal y hospital usan Linux; Windows queda únicamente como desarrollo y no
participará en la sincronización institucional. No se accedió a esos servidores,
no se cambiaron sus bases y no se instalaron tareas programadas.

## Diseño propuesto

```text
Hospital: INTEGRA + PostgreSQL local + agente de sincronización
                       ⇅ cambios por red privada
Producción: INTEGRA + PostgreSQL central + agente de sincronización
```

Cada sede conserva API y base propias para operar sin conexión. El principal
concentra los datos de todas las sedes. El hospital recibe únicamente sus datos
y los catálogos compartidos necesarios. Al editar en el principal un registro
del hospital, el cambio también debe viajar de regreso al hospital.

La propuesta es WireGuard para la conexión y SymmetricDS para la captura e
intercambio de cambios. Radmin VPN indica soporte para Windows: no corresponde
a estos servidores Linux. WireGuard dispone de instalación para Debian,
Ubuntu y otras distribuciones. Si el principal no puede recibir conexiones
(por ejemplo por CGNAT sin redirección disponible), se necesita un nodo VPN
alcanzable o una solución de red superpuesta adecuada a esa infraestructura.

Se expondría el servicio de intercambio exclusivamente en la red privada y con
registro/autenticación de nodos. Cada agente accede a su PostgreSQL local con una
cuenta de servicio. No es necesario abrir el puerto PostgreSQL en Internet.

## Qué significa «cada cinco minutos»

El fragmento `intervalo-5-minutos.properties.example` programa intentos de envío
y recepción cada 300000 ms en un motor SymmetricDS ya configurado. No instala el
motor ni conecta bases por sí solo. En la sede, el push envía cambios al principal
y el pull obtiene los cambios autorizados de su sede desde el principal.

Es una frecuencia de intentos, **no una garantía de que todos los datos lleguen
en cinco minutos**: depende de conexión, volumen, errores y conflictos. Los
cambios pendientes deben conservarse durante desconexiones; se deben dimensionar
disco, retención de colas y alertas para el tiempo de desconexión esperado.
Configurar servicios que arranquen con Linux; no dependen de dejar el navegador
abierto. No agregar un cron que vuelque/restaure la base completa cada cinco minutos.

## Revisión que puedes ejecutar ahora

En cada servidor, dentro de su carpeta `backend`, con el código y las dependencias
actualizados, ejecutar con su `DATABASE_URL` local o su `.env` habitual. No copiar
el `.env` del desarrollo ni enviarlo por chat. Puede usarse un usuario de sólo
lectura con acceso al esquema y a las tablas que revisa el script.

Principal:

```sh
node scripts/revisar-sincronizacion.js principal /ruta/privada/principal.json
```

Hospital:

```sh
node scripts/revisar-sincronizacion.js hospital /ruta/privada/hospital.json
```

Los archivos deben ser nuevos y el directorio debe existir. El script usa una
transacción PostgreSQL de sólo lectura y una instantánea coherente. Lee versión,
esquema, migraciones, sedes, conteos y huellas de filas operativas; no exporta filas
de negocio, contraseñas ni cadenas de conexión en claro. **Los informes siguen
siendo internos**: conservarlos fuera de la web y no publicarlos en Git.
La revisión puede consumir CPU en bases grandes; ejecutarla en horario tranquilo.
Las huellas son un diagnóstico, no firmas de seguridad ni prueba de equivalencia
semántica entre bases.

Llevar ambos informes de forma privada a un mismo equipo y comparar sin conectar
las bases:

```sh
node scripts/revisar-sincronizacion.js --comparar /ruta/privada/principal.json /ruta/privada/hospital.json /ruta/privada/comparacion.json
```

Una misma PK con huella distinta puede significar ediciones legítimas o dos
registros distintos que recibieron el mismo número. El informe **nunca autoriza
automáticamente una fusión**, aunque no encuentre diferencias. El catálogo puede
tener diferencias de estado deliberadas por el perfil hospital/principal.
Los catálogos compartidos no llevan huellas de filas: sus identidades deben
revisarse y alinearse explícitamente antes de cargar datos.

Para identificar Linux y PostgreSQL sin compartir secretos:

```sh
cat /etc/os-release
```

En Query Tool de pgAdmin ejecutar en cada base:

```sql
SELECT current_database(), version();
```

## Preparación necesaria antes de activar el intercambio

1. Respaldar ambas bases y los archivos adjuntos. Probar la restauración en copias
   independientes. Mantener el Windows de desarrollo fuera del intercambio.
2. Igualar versiones de aplicación y migraciones. Confirmar la sede hospitalaria
   y revisar la correspondencia de sus IDs y catálogos. Aplicar el catálogo de una
   sola sede no extrae físicamente sus datos de una copia completa.
3. Reconciliar la historia inicial. Si el hospital ya tiene registros propios,
   no restaurar encima una copia del principal. Resolver coincidencias y
   colisiones con sus referencias antes de la carga inicial.
4. Diseñar identidad estable para nuevas altas. La aplicación usa enteros
   autoincrementales: pueden colisionar entre servidores. Decidir y probar UUID
   con correspondencias, o asignación de IDs no superpuestos por nodo que cubra
   todas las tablas y todas las altas. Separar secuencias no resuelve las
   colisiones históricas ni los folios de negocio.
5. Configurar captura de transacciones, rutas y carga inicial. Las 186 tablas
   operativas con sede requieren revisión junto con los catálogos necesarios,
   referencias cruzadas y tablas fuera del modelo. El filtro del API no protege
   un agente de replicación que escribe directamente en PostgreSQL: el agente
   necesita límites propios por nodo y por sede, verificados también al recibir.
6. Definir catálogos y configuración por dirección. No copiar indiscriminadamente
   estados de establecimientos, credenciales, tokens, configuración de servidores,
   logs ni tablas internas del motor. Un cambio en el principal no debe reactivar
   otras sucursales en el hospital.
7. Configurar detección de conflicto y resolución manual para cambios concurrentes.
   SymmetricDS tiene por defecto una política que favorece cambios recientes;
   **no usar esa política sin revisión** para clínica, inventarios o reservas.
   Su resolución manual detiene el lote y conserva datos del conflicto; necesita
   un responsable y supervisión. No equivale a una pantalla ya integrada en INTEGRA.
8. Verificar reglas de negocio entre varias filas. Dos reservas offline distintas
   para un mismo cupo o dos consumos de la misma existencia pueden producir un
   conflicto de negocio aunque no cambien la misma fila. Probar transacciones,
   restricciones y resolución por módulo; no basta activar conflicto por fila.
9. Incluir borrados, traslados y reenvíos. Probar que no haya duplicados, bucles ni
   resurrecciones. Al trasladar un registro hay que retirarlo del nodo antiguo
   de forma controlada; filtrar sólo por la sede nueva deja copias antiguas.
10. Intercambiar también los archivos necesarios de `uploads` y de los demás
    repositorios externos, con permisos, integridad y detección de conflicto.
    Replicar la fila del adjunto no copia el PDF ni la imagen.
11. Instalar el servicio en copias piloto y probar: alta en cada extremo, edición
    desde principal, desconexión, reconexión, conflicto simultáneo, transacción
    fallida, reintento y permisos de sede. Revisar colas y último lote confirmado.
12. Sólo después de validar, preparar el corte y habilitar los nodos institucionales.

## Lo que falta para los archivos de instalación específicos

- Distribución/versiones de Linux y versión real de PostgreSQL de ambos servidores.
- Dirección privada elegida, acceso entre servidores y cuál puede recibir VPN.
- Estado del hospital: base nueva o con altas propias diferentes del principal.
- Diagnósticos de ambas bases y correspondencia de identidades iniciales.

No se han generado instrucciones para sustituir datos de producción ni un SQL de
replicación listo para ejecutar sin esas comprobaciones. El modo «Servidor
principal» de la aplicación continúa habilitado sólo en el desarrollo Windows;
para habilitar administración central en producción seguir
`deploy/sedes/SERVIDOR-PRINCIPAL-PRODUCCION.md` y desplegar esa revisión. El agente de sincronización es otro servicio.

## Referencias verificadas

- [Radmin VPN: sistemas soportados](https://www.radmin-vpn.com/es/help/index.html).
- [WireGuard: instalación en Linux](https://www.wireguard.com/install/).
- [SymmetricDS 3.17: trabajos e intervalos](https://symmetricds.sourceforge.net/doc/3.17/html/user-guide.html#_jobs).
- [SymmetricDS 3.17: conflictos](https://symmetricds.sourceforge.net/doc/3.17/html/user-guide.html#_conflicts).
- [PostgreSQL: límites de la replicación lógica](https://www.postgresql.org/docs/current/logical-replication-restrictions.html).

La replicación lógica básica de PostgreSQL no sincroniza secuencias ni cambios de
esquema y puede sobrescribir cambios locales del suscriptor; por eso no se presenta
como solución bidireccional completa para este caso.
