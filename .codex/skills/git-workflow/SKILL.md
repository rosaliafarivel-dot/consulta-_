---
name: git-workflow
description: Organiza cambios, ramas y commits. Aplica la estrategia de branching (main, develop, feature/*, hotfix/*), convenciones de Conventional Commits (feat, fix, docs, refactor, test), resolución limpia de conflictos y sincronización con remotos. Úsalo para planificar commits, ramas o resolver merges.
---

# Skill: Git Workflow (Flujo de Trabajo y Control de Versiones)

Esta skill regula la gestión de ramas, organización de cambios y políticas de commits en el repositorio de **INTEGRA 2.0**. Es compatible tanto con **Antigravity** como con **Codex**.

---

## 1. Estrategia de Ramas (Branching)

- **`main`:** Rama principal de producción / release estable. Todo commit que entra a `main` debe compilar sin errores y tener sus pruebas unitarias en verde.
- **`develop`:** Rama de integración continua de desarrollo activo.
- **`feat/<nombre-funcionalidad>`:** Ramas para nuevas características (ej. `feat/cotizaciones-mora`, `feat/portal-empleador`).
- **`fix/<nombre-arreglo>`:** Ramas para corrección de bugs específicos (ej. `fix/pdf-fondo-negro-celdas`).
- **`integracion/<descripcion-fecha>`:** Ramas de sincronización entre colaboradores (ej. `integracion/portal-y-planillas-20261111`).

---

## 2. Convención de Mensajes de Commit (Conventional Commits)

Los commits deben ser concisos y seguir la estructura estándar:
```text
<tipo>(<alcance>): <descripción corta en infinitivo o presente>

[cuerpo opcional con detalles del cambio o justificación]
```

### Tipos Válidos:
- **`feat`:** Nueva funcionalidad para el usuario (ej. `feat(portal-empleador): agregar boton de impresion de liquidacion`).
- **`fix`:** Corrección de un bug (ej. `fix(pdf): corregir fondo negro en celdas de liquidacion`).
- **`refactor`:** Cambio en el código que no corrige un bug ni añade una funcionalidad (ej. `refactor(cotizaciones): desacoplar servicio de calculo de mora`).
- **`test`:** Adición o corrección de pruebas automatizadas (ej. `test(planillas): agregar pruebas de nivelacion al SMN`).
- **`docs`:** Cambios exclusivos en la documentación (ej. `docs: actualizar ESTADO_ACTUAL_SISTEMA.md`).
- **`chore`:** Tareas de mantenimiento, dependencias o configuración (ej. `chore(deps): actualizar angular-eslint`).

---

## 3. Protocolo de Sincronización con el Remoto
Antes de iniciar trabajo o enviar cambios:
1. **Actualizar estado remoto:**
   ```bash
   git fetch origin
   ```
2. **Verificar estado de ramas:**
   ```bash
   git status
   git log -n 5 --oneline
   ```
3. **Regla de Integridad de Archivos:**
   - **NUNCA** commitear carpetas compiladas (`integra/www/`, `dist/`).
   - **NUNCA** commitear dependencias (`node_modules/`).
   - **NUNCA** commitear archivos de entorno con contraseñas de producción (`.env.production`).
4. **Protocolo Automático Post-Pull (`git pull origin main`):**
   - Después de ejecutar `git pull`, instalar dependencias nuevas (ej. `nodemailer` introducido con **Detalle de Mora**) y aplicar migraciones pendientes de Prisma automáticamente:
     ```bash
     cd backend
     npm install
     npx prisma migrate deploy
     ```

---

## 4. Resolución de Conflictos
Si se detectan conflictos al hacer `merge` o `rebase`:
1. Identificar los archivos en conflicto con `git status`.
2. Inspeccionar los marcadores `<<<<<<< HEAD`, `=======` y `>>>>>>>`.
3. Preservar la lógica correcta de ambas partes, prestando especial atención a que no se pierdan modelos ni rutas recién integradas.
4. Ejecutar las pruebas (`ng test --configuration=ci`) para comprobar que la resolución no rompió la compilación ni los tests.
5. Concluir el merge con `git commit`.
