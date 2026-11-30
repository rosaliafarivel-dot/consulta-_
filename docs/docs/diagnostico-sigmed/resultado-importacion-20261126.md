# Importación de afiliaciones SIGMED — 26/11/2026

**Base:** PostgreSQL local `integra`. **Fuente:** `csccbbasalud_afiliacion.sql`, corte 17/09/2026. No se ejecutaron las sentencias SQL del respaldo, no se importaron módulos ajenos y no se reemplazaron registros preexistentes. La carga se simuló con rollback y luego se confirmó en una transacción.

| Concepto | Nuevos registros |
|---|---:|
| Personas | 178838 |
| Empresas | 2852 |
| Afiliaciones activas según el corte | 33360 |
| Afiliaciones históricas cerradas | 40933 |
| Vínculos vigentes pendientes de respaldo | 10031 |
| Vínculos familiares históricos | 11407 |
| Filas preservadas en padrón legado | 200687 |
| Filas de padrón pendientes de saneamiento | 21849 |

## Personas por regional

| Regional | Nuevas personas |
|---|---:|
| La Paz | 58587 |
| Cochabamba | 21545 |
| Santa Cruz | 37037 |
| Oruro | 16823 |
| Potosí | 14005 |
| Sucre | 7488 |
| Tarija | 5307 |
| Trinidad | 3705 |
| Cobija | 2566 |
| Tupiza | 4234 |
| Riberalta | 7541 |

La identidad no se certificó automáticamente; los datos de respaldo familiar permanecen pendientes. No se inventaron fechas, NIT, roles, causales, documentos o datos de identidad. La mayoría de los registros de bajas/reafiliaciones sin correspondencia inequívoca quedan preservados en la extracción local; no se crearon trámites de baja ficticios. Las versiones históricas de copia no se mezclaron para evitar duplicados. El estado activo refleja septiembre de 2026, no una validación de cobertura al día de hoy.

## Restauración y trazabilidad

Respaldo previo y extracción privada: `backend/backups/sigmed-20261126/`. Archivos `integra-antes-sigmed.dump`, `fuente-v2.sqlite` y CSV de preparación. No publicar estos archivos ni subirlos a Git. El ID del registro padrón de origen SIGMED se conserva como negativo en `pld_legado_id` para distinguirlo del sistema previo; el ID original también está en el JSON.

Verificación posterior: 178948 personas, 2867 empresas, 74312 afiliaciones, 21457 relaciones. El servicio de personas devuelve el mismo total (58681, incluidas las preexistentes) en Sopocachi, Obrajes y El Alto; Tupiza conserva 4234 y Riberalta se mantiene independiente de Trinidad. No se realizó despliegue ni sincronización entre servidores.
