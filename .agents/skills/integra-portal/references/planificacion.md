# Decisiones y planificación de módulos

## Grill Me

Usa este modo si el usuario pide cuestionar una propuesta o hacer un Grill Me. Inspecciona primero la implementación, pruebas y documentación para resolver hechos comprobables. En cada ronda plantea las decisiones pendientes que ya pueden responderse y da una recomendación con su consecuencia práctica. Espera las respuestas antes de abrir decisiones que dependan de ellas. Cierra con el acuerdo, supuestos y criterios de aceptación. Un encargo de entrevista o planificación termina en ese entregable. Si también se pidió implementación, continúa cuando estén resueltas las decisiones que afectan el resultado.

Ordena las preguntas por dependencia. Empieza por el rol y objetivo operativo, luego la fuente de verdad y el alcance (empresa, sede, establecimiento o período), después las transiciones y permisos, y finalmente las excepciones, interfaz y comprobación. Si existe una disyuntiva material, explica qué verá y hará cada rol en el caso recomendado.

## Module Planner para sistemas de gestión

- Define el resultado observable para cada actor, el inicio y cierre del flujo y qué dato confirma que se completó. Distingue Portal, INTEGRA interno y funciones compartidas.
- Para un flujo con estados, mapea origen, acción, rol, precondición, destino y efecto persistido. Considera devolución, rechazo, rectificación, duplicados, expiración y reapertura según el módulo. Declara qué necesita decisión y quién la valida.
- Identifica contratos entre aplicaciones, datos existentes que se deben conservar, dependencias reales y puntos de recuperación. Incluye documentos y reportes cuando sean parte de la operación. Usa el punto de integración actual como evidencia.
- Ordena entregas por dependencia y valor demostrable. Cada entrega indica objetivo, cambio observable, dependencias, prueba de aceptación y recorrido de ejemplo. Si el cambio es grande, prioriza un flujo útil que atraviese interfaz, API y persistencia antes de ampliar variantes. Usa criterios del tipo Dado/Cuando/Entonces cuando aclaren una decisión.

En una recepción con pago parcial, por ejemplo, el caso de aceptación debe permitir seguir el mismo trámite en ambas pantallas y verificar el importe del recibo, la complementaria, el saldo visible y el efecto de repetir la confirmación. Los importes se derivan de la regla activa y de la fixture.
