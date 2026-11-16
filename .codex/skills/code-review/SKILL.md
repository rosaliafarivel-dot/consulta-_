---
name: code-review
description: Revisa el código y detecta errores o malas prácticas. Analiza TypeScript strict, RxJS leaks (falta de takeUntil/unsubscribe), anti-patrones en Angular, vulnerabilidades de tipado any, DRY/SOLID y cumplimiento de guías de estilo. Úsalo al revisar PRs, commits o cambios antes de mergear.
---

# Skill: Code Review (Revisor de Código y Buenas Prácticas)

Esta skill establece la guía estricta de revisión de código para pull requests, parches y commits en **INTEGRA 2.0**. Es compatible tanto con **Antigravity** como con **Codex**.

---

## 1. Criterios de Evaluación Obligatorios

### A. Calidad de TypeScript y Angular
1. **No Standalone Components:** Verificar que no se introduzcan componentes `standalone: true`. Todo componente debe pertenecer a su respectivo `NgModule` (`@angular-eslint/prefer-standalone: off`).
2. **Tipado Estricto (Sin `any` innecesario):** Rechazar el uso de `any` en modelos de negocio, cálculos de planillas o firmas de servicios. Exigir interfaces en `core/models/`.
3. **Gestión de Memoria RxJS:**
   - Todo `subscribe()` en componentes debe tener su mecanismo de desuscripción (`takeUntil(this.destroy$)`, `take(1)`, `Subscription.unsubscribe()` en `ngOnDestroy`), o resolverse mediante el pipe `async` en la plantilla HTML.
4. **Plantillas HTML y CSS:**
   - Cumplir las directivas de Ionic en modo Material Design (`mode: 'md'`).
   - Evitar estilos inline repetitivos; usar clases SCSS del componente o variables de tema de Ionic.
   - Formato de moneda consistente: pipes de Angular (`currency:'BOB':'symbol':'1.2-2'`) o formatos institucionales en Bs.

### B. Calidad de Backend (Express + Prisma)
1. **Separación de Capas:** No colocar lógica de negocio compleja dentro del controlador; delegar en el servicio.
2. **Validación de Entradas:** Verificar que se validen los datos requeridos antes de consultar Prisma.
3. **Manejo Asíncrono Limpio:** Usar `async/await` con bloques `try/catch` bien estructurados. Evitar callbacks anidados (callback hell).
4. **Seguridad en Consultas:** Asegurar que las consultas Prisma no expongan contraseñas ni campos sensibles (`select: { id: true, usuario: true, contrasena: false }`).

---

## 2. Clasificación de Observaciones en el Review
Al reportar hallazgos, usar la siguiente convención:
- **[BLOQUEANTE / ERROR]:** Errores lógicos, riesgo de pérdida de datos, memory leaks severos, fallos en cálculos legales o ruptura de pruebas. Impide el merge.
- **[ADVERTENCIA / MEJORA]:** Oportunidades de refactorización, optimización de consultas, nombres ambiguos o duplicación de código.
- **[SUGERENCIA / NIT]:** Ajustes menores de formato, comentarios o detalles cosméticos.

---

## 3. Checklist Rápido de Aprobación
- [ ] ¿El código compila sin errores (`npm run build` o `ng build`)?
- [ ] ¿Pasan todos los tests existentes (`ng test --configuration=ci`)?
- [ ] ¿Se respetan las convenciones de nombrado del proyecto?
- [ ] ¿No se añadieron dependencias `npm` innecesarias o no aprobadas?
- [ ] ¿El commit describe con claridad qué y por qué se cambió?
