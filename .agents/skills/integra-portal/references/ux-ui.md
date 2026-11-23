# UX/UI para interfaces de gestión

## Prioridades por usuario

- **Portal del Empleador.** Orienta el flujo por empresa, período, estado y siguiente acción. En carga Excel o edición de planilla, explica el error con fila, campo y corrección aplicable. Preserva datos válidos durante un reintento según el mecanismo de borrador disponible. Antes del envío muestra los totales y qué se emitirá. Después, permite volver al expediente y encontrar su código, estado y documentos.
- **INTEGRA interno.** Optimiza el trabajo repetido de consulta y revisión. Mantén visibles filtros, empresa, período y estado. En tablas densas conserva el contexto de cada fila y facilita retomar la búsqueda al volver del detalle. Separa acciones de consulta de las que cambian el trámite y explica el efecto de aprobar, rechazar o registrar un pago parcial.
- **Otros módulos de gestión.** Define el dato con el que trabaja el operador y las acciones que necesita por estado. Usa el vocabulario del área y el contexto de paciente, establecimiento u operación cuando realmente correspondan.

## Interacción verificable

- Reusa Ionic, los componentes compartidos y los estilos de la superficie que editas. Mantén la jerarquía visual y un estado legible sin depender únicamente del color.
- Comprueba carga, vacío, error recuperable y permisos, además del recorrido exitoso. Las confirmaciones deben indicar el resultado esperado. Si la API devuelve conflicto o un estado actualizado, sincroniza la vista y explica cómo continuar. El botón puede prevenir un doble clic y el contrato de escritura debe cubrir el reintento.
- Usa etiquetas visibles, orden de foco coherente, navegación por teclado y mensajes asociados al campo. En móvil conserva acceso a las acciones y datos esenciales de las grillas, mediante desplazamiento localizado o un detalle equivalente cuando corresponda.
- Comprueba en el navegador con los roles que el cambio afecta y datos suficientes para observar el comportamiento. Para recibos, planillas o complementarias, abre el archivo generado y revisa legibilidad, campos, totales y recortes.
