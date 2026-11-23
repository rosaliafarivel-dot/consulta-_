# Carga inicial en la copia principal

No habilita todavía captura ni sincronización de las bases en servicio. Es una
carga de datos reales en una copia, a partir de las dos instantáneas ya reunidas.

Entradas existentes en Hyperium:
- Base principal copia: integra_revision_sedes_real_p_20261120201232_c58f4a.
- Base hospital copia: integra_revision_sedes_import_h_20261120203331_6766c2.
- Preparación privada: /home/kdu/integra-union-real-20261120204048_2a5bc1.

El ejecutor sólo permite bases con el patrón de la copia principal, en Hyperium.
Rechaza integra y conexiones externas. Comprueba que todas las filas actuales de
la copia principal coincidan con su instantánea antes de escribir. Si ya cambió,
no repite la carga. No requiere detener el API, que usa la base original integra.

## Qué carga

- Emplea los mapas de personas, empleados y contratos ya preparados.
- Conserva como independientes las personas 109 y 111 según el mapa decidido.
- Para personas sin documento sólo reconoce una matrícula única con coincidencia
  de nombres, apellidos, nacimiento y sexo; una discrepancia bloquea la carga.
- Resuelve claves únicas y referencias declaradas de los demás modelos. Una PK
  numérica igual por sí sola no identifica la misma entidad.
- Mantiene IDs de sedes alineadas por ID, nombre y departamento, sin propagar sus
  flags activos locales como identidad de sedes nuevas.
- Inserta filas nuevas en orden de dependencia, con IDs nuevos cuando corresponde.
- Sólo difiere FK opcionales. Rechaza ciclos de FK obligatorias sin desactivar las
  restricciones de PostgreSQL.
- No sobrescribe los valores de filas emparejadas de la copia principal. Conserva
  las versiones de ambos extremos en integra_sync_preparacion.conflictos y guarda
  sus correspondencias en integra_sync_preparacion.identidades.
- Distingue SQL NULL y JSON null consultando la copia hospitalaria, conserva bytes
  y claves compuestas y comprueba conteos. Avanza secuencias sólo al finalizar.

Todo se ejecuta en una transacción. Si falla, se revierte la carga y su esquema
de preparación; las secuencias ya avanzadas pueden consumir números, no filas.
No usar --clean, DROP ni repetir crear-db o crear-metadata.

## Ejecución en Hyperium

Guardar cargar-union-real-copia.js en /home/kdu/integra-conciliacion/ y ejecutar:

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
node "$HOME/integra-conciliacion/cargar-union-real-copia.js" "$HOME/integra-union-real-20261120204048_2a5bc1" --aplicar-en-copia
```

Compartir únicamente el resumen. El esquema de conflictos y los archivos privados
contienen datos personales y versiones originales; no exportarlos al chat.
Si falla, conservar las copias y la preparación. Los errores Prisma muestran
código, modelo y campos, nunca filas ni valores clínicos.

## Límite de esta etapa

La carga no demuestra por sí sola la validez de referencias embebidas en JSON,
textos de auditoría ni campos polimórficos ajenos a las FK declaradas. Sus valores
originales se conservan en la preparación privada. Es necesario adaptar y verificar
esas referencias antes de sustituir una base operativa. Tampoco copia los archivos
externos de uploads, cambia perfiles .env, configura motores reales, elige ganadores
de los conflictos o cambia el servidor hospitalario en servicio.

Verificación realizada localmente:
- Nueve pruebas de mapas, FK, ciclos, conflictos, matrículas, sedes, JSON y bytes.
- Lectura de una copia local con 228 modelos y 14.505 filas: comparar la misma
  instantánea produce cero inserciones y cero conflictos.
- Inserción real de una empresa de prueba y archivo de una versión en conflicto
  sobre una copia local, verificada y revertida; sin cambios en la base principal.
La carga completa de las dos instantáneas Linux aún debe comprobarse en Hyperium.
