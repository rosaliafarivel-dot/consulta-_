# Instalar las correspondencias confirmadas

Resultado recibido de Mercury: 107 personas, 310 empleados y 312 contratos
confirmados (729). Los seis registros pendientes de la propuesta original no
están incluidos en estas correspondencias y todavía requieren carga o revisión.

## Archivos

Copiar `instalar-identidades-confirmadas.js` a
`/home/kdu/integra-conciliacion/` en ambos equipos.

Copiar desde Mercury hacia la misma ruta en Hyperium:

```text
/home/kdu/integra-conciliacion/identidades-confirmadas-mercury-v1.json
```

Conservar el plan original y la clave en sus ubicaciones actuales. La clave ya
existe en ambos equipos; no se genera ni se transfiere una nueva.

## Hyperium

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
sudo -v &&
node "$HOME/integra-conciliacion/instalar-identidades-confirmadas.js" principal --simular &&
node "$HOME/integra-conciliacion/instalar-identidades-confirmadas.js" principal --instalar
```

## Mercury

```sh
cd "$HOME/Documents/INTEGRA/backend"
sudo -v &&
node "$HOME/integra-conciliacion/instalar-identidades-confirmadas.js" hospital --simular &&
node "$HOME/integra-conciliacion/instalar-identidades-confirmadas.js" hospital --instalar
```

Se esperan 729 mapas de negocio y uno de sede en cada equipo. Una reinstalación
idéntica informa mapas existentes; no los duplica. Si hubo cambios de identidad o
un mapa previo distinto, se detiene en lugar de sobrescribirlo.

## Alcance real

- Comprueba la firma del plan original y de la confirmación y su vínculo.
- Vuelve a comprobar las identidades contra la base actual de cada nodo.
- Traduce claves físicas en ambos sentidos sin cambiar los PK de negocio.
- Sólo crea y rellena `integra_sync_runtime.identidades_operativas_v1`.
- Incluye exclusivamente el mapa de hospital: Mercury 16 / Hyperium 18. No
  infiere la identidad de otra sede por tener igual ID.
- No copia personas ni contratos, no mueve su sede propietaria, no propaga
  permisos o usuarios, y no modifica las banderas de aplicación ni los servicios.
- Estos mapas todavía no están conectados al aplicador general. Falta implementar
  esa integración, las políticas de campos, carga inicial, otros modelos y
  resolución de conflictos antes de afirmar sincronización de negocio.

La simulación sólo lee. La instalación prepara la tabla privada con sudo y luego
instala todos los mapas en una sola transacción. Puede permanecer una tabla vacía
si falla una verificación posterior. La escritura de mapas se revierte completa.
La transacción toma bloqueos SHARE breves sobre las cuatro tablas de referencia
para impedir cambios de identidad durante la verificación. Si están ocupadas y
no obtiene el bloqueo en tres segundos, se detiene. No requiere reiniciar API.

Ocho pruebas pasaron, incluida preparación de tabla/permisos e inserción de un
mapa en PostgreSQL sobre una copia local, con rollback. No se escribió en la base
de trabajo Windows. Las salidas a compartir son sólo los resúmenes, sin archivos
de clave ni contenido de documentos privados.
