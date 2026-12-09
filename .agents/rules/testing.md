---
trigger: model_decision
description: "Pruebas de INTEGRA: cómo ejecutar Jest (backend) y Karma/Jasmine (frontend), qué suites fallan por antecedentes y cómo informar resultados. Úsala al escribir, ejecutar o reportar pruebas."
---

# Reglas de pruebas

Contexto: `docs/PROJECT_STATE.md` (estado de pruebas), skill `testing-qa`.

## Comandos
| Capa | Comando | Notas |
|---|---|---|
| Backend | `cd backend; npm test` (`jest`) | Supertest para rutas. Integración con PostgreSQL: `GESTION_INTEGRATION=1` y base local inicializada, p. ej. `npm test -- --runInBand trazabilidad-documental` (usa esquema efímero) |
| Frontend | `cd frontend; npx ng test --configuration=ci` | Karma + Jasmine 5. `npm test` queda en watch. Aislar con `fdescribe`/`fit` o `--include='**/x.spec.ts'` |
| Lint | `cd frontend; npm run lint` | angular-eslint |
| Build | `cd frontend; npm run build` | Valida compilación y presupuestos |

PowerShell 5.1: no usar `&&`; encadenar con `;`. Si no hay Chrome de escritorio, usar un navegador headless disponible (los docs usan Edge headless con una configuración local que excluye `carnet.util.spec.ts`).

## Antecedentes conocidos (no atribuir a tu cambio sin verificar)
- Según docs del 3-dic: 18 suites / 40 casos backend fallando (Almacenes, Activos, Sincronización); tres pruebas de histórico de mora omitidas sin su esquema; `carnet.util.spec.ts` tiene un import sin resolver que rompe la compilación global de Karma. Compara contra `git stash`/base antes de afirmar regresión.

## Qué probar
- **Dinero, estados, permisos, PDF:** pruebas en todas las capas que pueden divergir (cálculo, ruta, persistencia, documento emitido). Casos límite: `haberBasico` justo bajo/igual a 3.300, rentista 3 %, redondeo, mora con UFV ausente, pago exacto vs parcial, reintento idempotente, rollback de transacción.
- **Portal:** aislamiento por empresa, token de portal en ruta interna (403), bloqueo por proceso coactivo, segmento público vs privado, rectificación.
- **Frontend:** carga, vacío, error y permisos; sin HTTP reales (mocks / `HttpTestingController`).
- No usar datos reales; sin credenciales en tests. Aislar bases de datos de prueba; nunca la de producción.

## Informe de resultados (obligatorio al terminar una tarea)
Indicar: comandos ejecutados, totales (pasan/fallan/omitidas), fallos preexistentes vs nuevos, qué **no** se pudo ejecutar y por qué. Si no se corrieron pruebas, decirlo explícitamente.
