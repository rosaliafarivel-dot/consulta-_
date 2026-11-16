---
name: refactoring
description: Mejora código existente sin alterar su comportamiento. Refactoriza componentes sobrecargados, extrae servicios desacoplados, simplifica lógica condicional, elimina código muerto y optimiza rendimiento, respaldado siempre por pruebas automatizadas. Úsalo para pagar deuda técnica y limpiar código.
---

# Skill: Refactoring (Refactorización y Deuda Técnica)

Esta skill guía la modernización y limpieza de código en **INTEGRA 2.0**, garantizando que las mejoras internas no alteren ni rompan el comportamiento del sistema. Es compatible tanto con **Antigravity** como con **Codex**.

---

## 1. Principio Fundamental: Preservación del Comportamiento
> **REGLA DE ORO:** Nunca iniciar una refactorización sin contar previamente con una suite de pruebas automatizadas en verde (`SUCCESS`). Si la funcionalidad carece de pruebas, primero se deben escribir las pruebas y luego proceder con la refactorización.

---

## 2. Oportunidades de Refactorización Comunes en INTEGRA

### A. Componentes Sobrepeso (Fat Components)
- **Problema:** Componentes Angular que manejan llamadas HTTP directas, validaciones complejas de planillas y generación de PDFs en un solo archivo `.ts`.
- **Solución:** Extraer la lógica hacia servicios de dominio especializados e inyectables (ej. `PortalDocumentosPdfService`, `CotizacionesCalculosService`).
- **Beneficio:** Facilita las pruebas unitarias y permite reutilizar la lógica en otros módulos.

### B. Lógica de Negocio en Controladores Express
- **Problema:** Controladores de más de 300 líneas con transacciones de base de datos incrustadas en el flujo de la petición.
- **Solución:** Mover toda la lógica transaccional y validaciones al servicio correspondiente (`<dominio>.service.js`), dejando el controlador con la única función de recibir y responder HTTP.

### C. Duplicación de Fórmulas Financieras
- **Problema:** Calcular el 10% patronal o la nivelación al SMN (Bs 3.300) en tres lugares distintos del código.
- **Solución:** Centralizar las funciones de cálculo matemático en una única fuente de verdad compartida.

### D. Eliminación de Tipos `any` y Código Muerto
- Reemplazar `any` por tipos explícitos para aprovechar el compilador de TypeScript en modo estricto.
- Eliminar imports no utilizados, variables huérfanas y bloques de código comentados.

---

## 3. Protocolo de Ejecución de Refactorización
1. **Paso 1: Ejecutar Pruebas Base:**
   ```bash
   cd integra && ng test --configuration=ci
   ```
   Verificar que todas las pruebas pasen con 0 errores.
2. **Paso 2: Aplicar Cambios Incrementales:**
   Realizar cambios pequeños y atómicos (extraer un método, renombrar una variable, mover una función a un servicio).
3. **Paso 3: Validar Inmediatamente:**
   Re-ejecutar las pruebas tras cada cambio atómico.
4. **Paso 4: Verificación Visual:**
   Comprobar en el navegador que la interfaz se comporta exactamente igual.

---

## 4. Checklist de Refactorización
- [ ] ¿El comportamiento observable sigue siendo 100% idéntico?
- [ ] ¿Los tests unitarios siguen pasando con 0 errores?
- [ ] ¿Se redujo la complejidad ciclomática del código?
- [ ] ¿El código resultante es más legible y fácil de mantener para los demás ingenieros?
