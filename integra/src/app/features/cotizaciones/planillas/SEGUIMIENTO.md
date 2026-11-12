# Gestión de Planillas — implementación documental

La implementación vigente está documentada en
[la entrega técnica](../../../../../../docs/GESTION-PLANILLAS.md).

La pantalla `/cotizaciones/planillas` contiene exclusivamente Seguimiento de
Planillas, Búsqueda General de Declaratoria e Historial de Empresa.

`GestionPlanillasService` consume `/api/cotizaciones/gestion-planillas`.
`SeguimientoPlanillasComponent` presenta listados paginados y se reutiliza para
el historial mediante selección explícita de empresa. `PlanillasPage` coordina
la búsqueda exacta, el expediente, el visor, las verificaciones y las decisiones.

El endpoint antiguo `/api/cotizaciones/planillas/seguimiento` permanece por
compatibilidad, pero esta pantalla ya no lo utiliza. Sus categorías anteriores
no representan los estados documentales de la nueva bandeja.
