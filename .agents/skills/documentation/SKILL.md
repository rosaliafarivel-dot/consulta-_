---
name: documentation
description: Documenta los módulos y sus funcionalidades. Genera documentación técnica en Markdown, diagramas de arquitectura en Mermaid, manuales de endpoints de API, especificaciones funcionales y guías de usuario. Úsalo para documentar código, módulos o flujos de trabajo.
---

# Skill: Documentation (Documentador Técnico de Módulos)

Esta skill define los estándares y formatos para producir documentación técnica de alta calidad para el sistema **INTEGRA 2.0**. Es compatible tanto con **Antigravity** como con **Codex**.

---

## 1. Tipos de Documentación Requeridos

### A. Documentación de Arquitectura y Módulos (`docs/` o archivos `.md` en la raíz)
Toda documentación de un módulo debe contener:
1. **Propósito y Marco Legal:** Qué hace el módulo y bajo qué leyes o reglamentos opera (ej. Ley 924, R.A. ASUSS Nº 035/2026).
2. **Estructura de Directorios:** Árbol de carpetas y archivos clave creados en frontend y backend.
3. **Diagramas de Flujo y Secuencia (Mermaid):**
   - Usar bloques de código ````mermaid` con sintaxis estándar (`flowchart TD`, `sequenceDiagram`).
   - Evitar caracteres especiales sin comillas en nodos de Mermaid.
4. **Modelos de Datos:** Tablas relacionales involucradas, claves foráneas y restricciones.

### B. Especificación de Endpoints de API
Documentar cada endpoint con la siguiente ficha:
- **Método y Ruta:** `POST /api/cotizaciones/tramites`
- **Descripción:** Registro y pre-liquidación de una declaración patronal.
- **Headers:** `Authorization: Bearer <token>`, `Content-Type: application/json`
- **Body de Entrada (JSON):** Ejemplo completo y descripción de campos obligatorios.
- **Respuesta Exitosa (200/201):** Ejemplo JSON con su estructura.
- **Errores Posibles (400, 401, 409):** Causas comunes de rechazo.

### C. Manuales de Usuario y Operador
- Guías paso a paso con capturas o referencias a pantallas.
- Descripción de botones, campos de entrada y alertas visuales del sistema.

---

## 2. Buenas Prácticas de Redacción
- Redacción clara en español, usando términos oficiales de la Seguridad Social de Corto Plazo (Cotizaciones, Total Ganado, SMN, CUT, Mora, UFV).
- Formato GitHub Flavored Markdown (GFM).
- Uso estratégico de alertas:
  > [!NOTE] Información de contexto o reglas institucionales.
  > [!IMPORTANT] Pasos obligatorios o fórmulas legales no modificables.
  > [!WARNING] Advertencias sobre posibles desajustes o fallos de validación.

---

## 3. Checklist de Documentación
- [ ] ¿El archivo tiene títulos y subtítulos claros con tabla de contenido si supera las 100 líneas?
- [ ] ¿Los diagramas Mermaid renderizan sin errores de sintaxis?
- [ ] ¿Todos los ejemplos de código o JSON son válidos y reflejan el estado real del software?
- [ ] ¿Se mantuvo actualizado el archivo `AGENTS.md` y `ESTADO_ACTUAL_SISTEMA.md` tras cambios significativos?
