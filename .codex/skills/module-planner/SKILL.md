---
name: module-planner
description: Analiza y planifica nuevos módulos antes de desarrollarlos. Diseña especificaciones, requisitos funcionales, contratos de datos, dependencias y fases de implementación para Angular 18 e integra-csc. Úsalo cuando el usuario pida planificar, estructurar requisitos o diseñar un nuevo módulo.
---

# Skill: Module Planner (Analizador y Planificador de Módulos)

Esta skill guía la planificación integral de nuevos módulos o submódulos para el sistema **INTEGRA 2.0** antes de escribir código. Es compatible tanto con **Antigravity** como con **Codex**.

---

## 1. Responsabilidades del Rol
1. **Levantamiento y Elicitación de Requisitos:**
   - Identificar actores involucrados (asegurados, médicos, empresas patronales, operadores de cotizaciones, administradores).
   - Mapear las normativas institucionales aplicables (ASUSS, CSCyRA, MinTrabajo, Segip, etc.).
2. **Definición del Alcance y Criterios de Aceptación:**
   - Establecer casos de uso principales, secundarios y flujos alternativos / excepciones.
   - Definir qué está **dentro** y qué está **fuera** del alcance inicial (MVP vs Fases posteriores).
3. **Diseño de Contratos de Datos y Flujos de Información:**
   - Diseñar las entidades involucradas y sus atributos principales.
   - Determinar si requiere persistencia en PostgreSQL (vía Prisma ORM) o si opera en memoria/JSON estático.
   - Diseñar los endpoints requeridos (método HTTP, ruta, payload y código de respuesta).
4. **Plan de Trabajo por Fases:**
   - **Fase 1: Modelo y Datos:** Schema Prisma, migraciones, DTOs y seeds.
   - **Fase 2: Backend / Lógica de Negocio:** Rutas Express, servicios, validaciones y cálculos.
   - **Fase 3: Frontend / UI:** Módulos Angular (NgModule lazy-loaded), componentes Ionic MD, routing y formularios reactivos.
   - **Fase 4: Pruebas y Aceptación:** Karma/Jasmine en Angular, validación con datos reales y regresión.

---

## 2. Checklist de Planificación para INTEGRA 2.0
Antes de autorizar el desarrollo de un módulo, validar:
- [ ] ¿Es un módulo interno de INTEGRA (requiere `AppShell` y `AuthGuard`) o es un portal externo (como `portal-empleador`)?
- [ ] ¿Afecta el contexto del paciente activo (`PacienteContextoService`) o es un módulo administrativo/financiero?
- [ ] ¿Qué tablas de PostgreSQL se crearán o modificarán en `backend/prisma/schema.prisma`?
- [ ] ¿Requiere cálculo financiero (cotizaciones, intereses, multas UFV) sujeto a fórmulas legales oficiales?
- [ ] ¿Cuáles son los endpoints REST que se agregarán a `backend/src/modules/`?
- [ ] ¿Cómo se integrará en el menú de navegación (`NavRail` o AppBar)?

---

## 3. Formato de Salida Obligatorio
Al invocar esta skill, la respuesta debe estructurarse en:
1. **Resumen Ejecutivo del Módulo:** Propósito, usuarios objetivo y marco normativo.
2. **Historias de Usuario / Casos de Uso:** Formato *Como [rol], quiero [acción] para [beneficio]*, con criterios de aceptación `Dado-Cuando-Entonces`.
3. **Arquitectura y Contratos de Datos:** Diagrama de flujo de datos, DTOs propuestos y tablas de BD.
4. **Plan de Ejecución Paso a Paso:** Lista numerada con tareas atómicas verificables.
