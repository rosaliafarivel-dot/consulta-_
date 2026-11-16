---
name: security-audit
description: Revisa permisos, autenticación y vulnerabilidades. Audita tokens JWT, cifrado de contraseñas con bcrypt, control de acceso basado en roles (RBAC), AuthGuard en Angular, sanitización de entradas, prevención de inyecciones y resguardo de datos sensibles (RGPD/normativa de salud). Úsalo al revisar seguridad y autenticación.
---

# Skill: Security Audit (Auditor de Seguridad y Permisos)

Esta skill audita la postura de seguridad, control de acceso, gestión de secretos y resguardo de datos clínicos y financieros en **INTEGRA 2.0**. Es compatible tanto con **Antigravity** como con **Codex**.

---

## 1. Vectores de Auditoría Obligatorios

### A. Autenticación y Gestión de Sesiones
1. **Contraseñas y Almacenamiento Seguro:**
   - Las contraseñas en PostgreSQL nunca deben almacenarse en texto plano; deben usar hashing con `bcrypt` (mínimo 10 rondas de salt).
   - Validar la política de cambio obligatorio de contraseña en el primer acceso patronal (`debeCambiarPassword: true`).
2. **Tokens y Autorización:**
   - Validar expiración de tokens y firma digital.
   - Asegurar que el cierre de sesión destruya el estado almacenado en `StorageService` y la memoria del navegador.
3. **Protección de Rutas en Frontend:**
   - Todas las rutas internas de INTEGRA deben estar blindadas por `AuthGuard`.
   - Si un usuario no autenticado intenta acceder a una URL directa, debe redirigirse automáticamente a `/login`.

### B. Control de Acceso Basado en Roles (RBAC)
- Verificar que las acciones de aprobación financiera (sellado de recibos, aprobación de planillas en ventanilla, condonación de multas) solo puedan ser ejecutadas por roles autorizados (`COTIZACIONES_OPERADOR`, `SUPERVISOR`, `ADMIN`).
- El portal del empleador (`/portal-empleador`) debe estar estrictamente limitado a la empresa autenticada mediante su Número Patronal, sin permitir ver ni modificar declaraciones de otras empresas (prevención de IDOR - Insecure Direct Object Reference).

### C. Sanitización y Resguardo de Datos
- **Prevención de Inyecciones SQL:** Asegurar que todas las consultas a base de datos se realicen a través de Prisma Client parametrizado, evitando la concatenación directa de cadenas en `$queryRawUnsafe`.
- **Datos Sensibles y Logs:** Prohibir terminantemente imprimir contraseñas, hashes, tokens de sesión o datos clínicos de pacientes en `console.log()` o salidas de depuración en producción.
- **Subida de Archivos:** En la carga de planillas Excel MinTrabajo, validar el tipo de archivo (MIME type `.xlsx`, `.xls`), tamaño máximo (ej. 10MB) y sanitizar nombres de archivo para evitar Path Traversal.

---

## 2. Checklist de Auditoría de Seguridad
- [ ] ¿Hay credenciales, API keys o contraseñas quemadas (hardcoded) en el código fuente?
- [ ] ¿El portal del empleador aísla completamente los trámites por `empresaId` / `numeroPatronal`?
- [ ] ¿Los endpoints de actualización y eliminación validan que el usuario emisor sea el propietario o tenga rol supervisor?
- [ ] ¿Se previene la alteración de montos liquidados (integridad del Código Único de Trámite - CUT)?
- [ ] ¿Los encabezados de seguridad CORS están configurados correctamente en el backend?
