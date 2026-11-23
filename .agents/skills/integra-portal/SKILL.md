---
name: integra-portal
description: Aplica a cambios funcionales, planificación, diseño UX/UI y QA de INTEGRA 2.0 y Portal del Empleador, incluidos los módulos de gestión, Cotizaciones, Planillas y Matriz de Aportes. Usa el código Angular/Ionic, TypeScript, Node.js/Express y Prisma/PostgreSQL del proyecto como base. En otros repositorios de gestión, úsala cuando se invoque expresamente.
---

# INTEGRA 2.0 y Portal del Empleador

Trabaja desde el directorio que contiene `integra/` y `backend/`. Lee el `AGENTS.md` aplicable y sigue un recorrido real desde la ruta y el rol hasta el servicio, la API y la persistencia que usa la funcionalidad. Confirma el comportamiento en el código, las pruebas y los manifiestos del checkout activo. Si una guía describe otra etapa del proyecto, identifica la diferencia antes de tomarla como decisión de diseño. Una invocación explícita en un sistema de gestión distinto usa la misma metodología con las rutas y reglas de ese repositorio.

## Según el encargo

- **Grill Me o Module Planner.** Usa [decisiones y planificación](references/planificacion.md) para cuestionar propuestas, diseñar módulos o coordinar un cambio que cruza roles, estados o aplicaciones. Una corrección acotada con aceptación clara puede ir directamente a implementación.
- **Implementación.** Usa [arquitectura y contratos](references/arquitectura.md) para localizar la funcionalidad y verificar los límites entre Angular, Express y Prisma. Mantén idiomática la capa que editas.
- **UX/UI.** Usa [interfaces de gestión](references/ux-ui.md) para formularios, tablas, estados de trámites, carga de archivos y flujos operativos. Reutiliza primero los componentes, estilos y convenciones del módulo.
- **QA.** Usa [verificación funcional](references/qa.md) para elegir pruebas según el riesgo y comprobar el resultado en su entrada habitual. Para cambios de estado, dinero, permisos o documentos, incluye las capas que pueden divergir.

## Decisiones que atraviesan capas

- Distingue empresa en el Portal y funcionario en INTEGRA. Identifica quién puede leer, ejecutar y descargar, con qué alcance y en qué estado. La API aplica los permisos sobre el recurso aunque la acción esté oculta en pantalla.
- Cuando un trámite cruza aplicaciones, parte del mismo expediente y verifica qué estado, saldo o documento debe presentar cada superficie. Asegura que un reintento o un fallo parcial conserve una única operación válida. Mantén el historial de decisiones, rectificaciones y resultados emitidos.
- Si cambia una liquidación o un plazo, identifica la regla institucional vigente para el período, la implementación canónica y su redondeo. Expón discrepancias con ejemplos reproducibles antes de cambiar la regla.
- Reporta el comportamiento verificado con comandos o recorridos, datos de prueba y pendientes concretos. Usa datos sintéticos o autorizados sin volcar credenciales, nóminas ni datos clínicos.
