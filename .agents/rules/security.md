---
trigger: model_decision
description: "Seguridad de INTEGRA: autenticación, RBAC, Portal del Empleador, secretos, datos personales y documentos oficiales. Úsala al tocar login, tokens, permisos, roles, rutas protegidas, cargas de archivos, configuración .env o datos sensibles."
---

# Reglas de seguridad

Contexto: `docs/ARCHITECTURE.md` (sección Autenticación), `docs/BUSINESS_RULES.md`, skill `security-audit`.

## Secretos y datos
- **No leer ni reproducir** `backend/.env`, `.env.*` (salvo `*.example`), `frontend/src/environments/environment.ts|prod.ts`, `integra.sql`, `.local/`, `backend/uploads/`, `backend/demo/accesos-demo.json` ni respaldos `.sql`/`.gz`. Usar siempre las plantillas `.env.example` y `environment.example.ts`.
- No imprimir contraseñas, hashes, tokens, claves API, documentos de identidad ni datos clínicos en código, logs, docs o respuestas. Usar datos sintéticos.
- No conectar a producción ni a bases que no sean las locales del proyecto.

## Autenticación
- Dos JWT distintos: interno (`rolCodigo`, `establecimientoId`) y portal (`aud: portal-empleador`, `rolCodigo: PORTAL_EMPLEADOR`, HS256, 8 h). `authJwt` rechaza tokens de portal (403). No relajar esa separación.
- Contraseñas con bcrypt (portal: 12 rondas). Cambio obligatorio en primer ingreso (`debeCambiarPassword`). Login del portal con `limitarIntentos`.
- La sesión de "Servidor principal" solo la puede abrir un `admin` en un entorno habilitado; las escrituras exigen `x-integra-sede-operacion` válido.
- `AuthGuard`/`ModuloGuard` son solo UX: toda autorización real va en el servidor.

## Autorización
- Roles de mora: `admin`, `cotizaciones`, `juridica` (`rolesMora`). Etapa de Informe Coactivo: rechazar acceso patronal y envío externo.
- Portal: cada consulta/escritura se limita a la empresa del token (`limitarEmpresa`, `empresaId` de la identidad). Evitar IDOR: nunca confiar en `empresaId` de params/body.
- Bloqueos por proceso coactivo (`bloquearSiProcesoCoactivo`) y congelamiento jurídico no deben eludirse.
- `enfermeria_exclusiva` restringido por middleware y guard.

## Entradas y archivos
- Prisma parametrizado; evitar `$queryRawUnsafe`. Validar/whitelistear JSON. En cargas (multer/XLSX): validar tipo, tamaño y nombre; no confiar en el nombre de archivo.
- Rutas públicas permitidas: `/api/health`, `/api/verificar/documento/:uuid` (con límite por IP y datos mínimos), UFV (`GET /api/cotizaciones/ufv/*` y `POST /ufv/sync` hoy sin `authJwt` — **[POR CONFIRMAR]** si debe protegerse el `sync`).

## Documentos oficiales
- Todo PDF oficial con UUID, QR, SHA-256, versionado y expediente (`trazabilidad-documental`). No eliminar ni modificar emisiones; anular solo con motivo y usuario registrados.

## Revisión
Ante cambios sensibles listar riesgos con severidad, evidencia (archivo/línea) y mitigación; no ejecutar exploits ni pruebas destructivas.
