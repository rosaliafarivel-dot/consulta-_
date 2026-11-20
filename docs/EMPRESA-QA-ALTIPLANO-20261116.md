# Empresa ficticia para pruebas de Afiliaciones, Portal y Gestión

Fecha: 16 de noviembre de 2026. Entorno: PostgreSQL local y API `localhost:3011`.

## 1. Resumen ejecutivo

Se creó **Servicios Integrales del Altiplano QA S.R.L.**, empresa ID **5**, NIT sintético `QA-20261116-001`, patronal **730-99-9001**. Los nombres, documentos y domicilio están identificados como ficticios. No se consultó SEGIP ni se marcaron identidades ficticias como verificadas.

La empresa, ocho personas y sus ocho afiliaciones se registraron mediante las API utilizadas por Afiliaciones. El alta patronal utilizó el procedimiento existente `habilitar-acceso-portal.js`; se comprobó el cambio obligatorio de contraseña antes de operar. No se insertaron empresas ni trabajadores directamente con SQL.

| Cargo | Total ganado (Bs) | Horas/día |
| --- | ---: | ---: |
| Gerente general | 12.000,00 | 8 |
| Ingeniera de obras | 8.200,00 | 8 |
| Contadora | 6.200,00 | 8 |
| Técnico de mantenimiento | 5.000,00 | 8 |
| Chofer | 4.000,00 | 8 |
| Auxiliar administrativa | 3.600,00 | 8 |
| Auxiliar de limpieza parcial | 2.500,00 | 4 |
| Apoyo logístico parcial | 3.000,00 | 6 |
| Total | 44.500,00 | |

La nómina distingue haber básico, antigüedad, producción y horas extraordinarias. Aporte general: **Bs 4.450**. Nivelación: **Bs 110** sobre una diferencia SMN de Bs 1.100. Aporte consolidado: **Bs 4.560**. Retención AFP según el modelo del sistema: Bs 5.655,95; líquido: Bs 38.844,05.

## 2. Historias de usuario y aceptación

- Como afiliador, registrar empresa y trabajadores. Dado un usuario institucional de pruebas, cuando crea las ocho afiliaciones activas, entonces el Portal recupera los ocho trabajadores con origen `PADRON_AFILIADOS` y sus salarios exactos.
- Como empleador, iniciar sesión y declarar octubre. Dado el acceso patronal nuevo, cuando se intenta operar antes del cambio inicial se recibe 403; después del cambio la autenticación funciona y la presentación devuelve 201.
- Como revisor de Cotizaciones, buscar y controlar el expediente. Dada la presentación **NTC-LP-26-000002**, cuando se consulta en Gestión, entonces muestra empresa 5, ocho dependientes, total `4560.00`, origen Portal, fuente digital de planillas disponible y estado **PENDIENTE**.
- Como empleador, continuar con noviembre. Dada la nómina de octubre presentada, cuando se autogenera noviembre, entonces conserva los ocho trabajadores y el desglose de bonos. Noviembre queda habilitado, sin crear otra declaración automáticamente.

Se comprobó el reintento idempotente sin duplicados. La sesión patronal no puede leer otra empresa ni entrar a Gestión de Planillas. El usuario de Cotizaciones puede revisar, y la aprobación permanece bloqueada mientras falte el cotejo de requisitos.

## 3. Arquitectura y contratos

`Afiliaciones → Empresa/Personas/Afiliaciones → Acceso patronal → Nómina digital → Declaración presentada → Gestión de Planillas`.

Se reutilizaron `POST /api/usuarios`, `/api/empresas`, `/api/personas`, `/api/afiliaciones`, `/api/portal-empleador/auth`, `/cambiar-password` y `/empresas/:id/declarar-en-linea`, además de consultas de períodos, autogeneración, historial, buscador y listado de Gestión. No se añadieron tablas, migraciones ni endpoints.

Usuarios: `qa_altiplano_afiliaciones` y `qa_altiplano_cotizaciones`. Ambos usan el perfil existente **Recepcionista**, que permite Afiliaciones y Cotizaciones; no son administradores ni perfiles separados por empresa. El empleador usa una cuenta patronal independiente. Desde el 20/11/2026, por decisión del equipo, las credenciales de desarrollo y una copia de la base se comparten en `backend/demo/accesos-demo.json` y `backend/prisma/backup_integra.sql`; ver [Base compartida](BASE-COMPARTIDA.md).

El expediente conserva la nómina como fuente digital. El sistema actual no ofrece en esta pantalla adjuntar un Excel original como archivo binario. Se entregan el Excel de 24 columnas con cálculos y los PDF de planilla y COT.01, conciliados con lo presentado.

## 4. Ejecución y verificación

1. Creados y autenticados los tres accesos; habilitación patronal y cambio de clave comprobados.
2. Empresa y trabajadores afiliados; salarios contrastados con la autogeneración del Portal.
3. Octubre de 2026 presentado y recuperado por código, listado e historial de empresa.
4. Declaración dejada **PENDIENTE**, sin pago ficticio ni decisión definitiva sobre este expediente. Aprobaciones, rechazos y pagos parciales se probaron en los esquemas efímeros de integración, no en esta empresa visible.
5. Excel exportado con fórmulas recalculadas, comprobación de cambio salarial y lectura independiente del archivo guardado. Los PDF se rasterizaron y revisaron.
6. Backend: **440 pruebas, 38 suites aprobadas**. Frontend: **127 pruebas aprobadas en Edge**. Lint y compilación de producción correctos.

La prueba con bonos detectó y corrigió dos fallos: el PDF actual omitía producción, frontera, extras y dominicales en el desglose; el historial reconstruía bonos y descuentos desde líneas resumidas aunque conservaba la nómina digital original. Ahora ambos usan los datos correctos y la columna «Otros ingresos» concilia el total. Se añadieron regresiones que fallaban antes de la corrección. También se estabilizó el fixture de impresión conectándolo explícitamente al DOM.

Para revisar manualmente: entrar en `/login` con el usuario de Cotizaciones, abrir `/cotizaciones/planillas` y buscar **NTC-LP-26-000002** o la razón social. Para declarar noviembre: entrar en `/portal-empleador` con patronal **730-99-9001**, seleccionar noviembre y revisar la nómina clonada antes de confirmar.

Los archivos entregables están en `outputs/empresa-qa-altiplano-20261116/`; el estado técnico de la preparación está en `.local/empresa-qa/`. La copia compartida del 20/11/2026 permite restaurar los mismos usuarios, credenciales y expedientes de la instantánea; los cambios posteriores de cada instalación siguen siendo locales.

## 5. Recrear las cuentas de pruebas desde main

El repositorio incluye `backend/scripts/preparar-empresa-qa.cjs`, ejecutable desde `integra/` mediante `npm.cmd --prefix ../backend run seed:qa`. Requiere PostgreSQL local con migraciones y seed inicial aplicados, y la API local encendida en el puerto 3011.

Proporcionar `QA_ADMIN_USUARIO` (por defecto `admin`) y `QA_ADMIN_PASSWORD` como variables de entorno de la terminal. También puede reutilizar una sesión administrativa local en `.local/empresa-qa/sesion-admin.json`. No guardar estos valores en archivos versionados.

El script registra por las API existentes los usuarios `qa_altiplano_afiliaciones` y `qa_altiplano_cotizaciones`, la empresa, sus ocho trabajadores y afiliaciones. Habilita el acceso patronal `730-99-9001`, verifica el cambio inicial de contraseña y comprueba la nómina autogenerada. Las contraseñas aleatorias se guardan únicamente en `.local/empresa-qa/accesos.json`, ignorado por Git. Para repetirlo en la misma base se conserva el estado local; no restablece contraseñas ni sobrescribe cuentas ajenas. Para una base nueva se utiliza un checkout limpio, sin copiar el estado `.local/` de otra base.

No presenta declaraciones, no verifica depósitos ni aprueba expedientes automáticamente. Los Excel y PDF sintéticos de `outputs/empresa-qa-altiplano-20261116/` permiten reproducir la carga de la nómina de octubre con bonos y nivelación SMN. El script deja además los trabajadores preparados en el estado local para los flujos de prueba.

## 6. Recibo AF-06

Las nuevas aprobaciones de Gestión de Planillas emiten el recibo con la plantilla institucional de 165 × 215 mm. El PDF y la descarga Excel utilizan los datos capturados al aprobar: cotizante, número patronal, período, salario real, trabajadores, aportes, nivelación, recargos y depósito cotejado. El monto literal corresponde al importe recibido. Los pagos parciales identifican el saldo y mantienen la boleta complementaria. Los datos ausentes figuran como no registrados; las firmas manuscritas conservan su espacio.

Los recibos anteriores mantienen su PDF original. No se generan recibos retroactivos ni se completa con datos actuales un documento histórico. La descarga Excel AF-06 sólo está disponible cuando el recibo conserva el nuevo desglose firmado por el sistema.
