---
name: testing-qa
description: Comprueba que los módulos funcionen correctamente mediante pruebas automatizadas. Ejecuta y escribe tests unitarios e integración en Angular (Karma + Jasmine con ChromeHeadless, ng test --configuration=ci) y pruebas de API en backend. Úsalo para validar calidad, evitar regresiones y verificar cálculos críticos.
---

# Skill: Testing & QA (Aseguramiento de Calidad y Pruebas)

Esta skill define la estrategia de aseguramiento de calidad y pruebas automatizadas en **INTEGRA 2.0**. Es compatible tanto con **Antigravity** como con **Codex**.

---

## 1. Pruebas Unitarias en Frontend (Angular 18)

### A. Entorno de Ejecución
- **Framework:** Karma + Jasmine 5.
- **Comando CI (Headless sin bloqueo de terminal):**
  ```bash
  cd integra
  ng test --configuration=ci
  ```
  *(O `npm test` para modo interactivo Chrome).*
- **Aislamiento de pruebas:** Usar `fdescribe` o `fit` en archivos `.spec.ts` para ejecutar pruebas específicas de un componente o servicio sin correr toda la suite.

### B. Estándares para Specs de Angular
- **Componentes:** Probar inicialización (`expect(component).toBeTruthy()`), binding de datos en el template, respuestas a eventos de botones y formularios reactivos (`form.valid`, validaciones de SMN y campos requeridos).
- **Servicios:** Probar lógica pura, cálculos matemáticos (10% patronal, cálculo de diferencia al SMN Bs 3.300, intereses UFV) y simular `HttpClient` mediante `HttpTestingController`.
- **Mocks Limpios:** Nunca hacer llamadas HTTP reales en pruebas unitarias; simular siempre con fixtures o mocks.

Ejemplo estándar:
```typescript
it('debe calcular correctamente la nivelacion al SMN de Bs 3.300', () => {
  const totalGanado = 2000;
  const smnVigente = 3300;
  const diferencia = smnVigente - totalGanado; // 1300
  const aporteNivelacion = service.calcularAporteNivelacion(totalGanado, smnVigente);
  expect(aporteNivelacion).toBe(130); // 10% de 1300
});
```

---

## 2. Pruebas de Backend y Endpoints (Node.js/Express)
- Validar códigos de estado (200, 201, 400, 401, 404).
- Comprobar que las validaciones de negocio impidan registros corruptos (ej. planillas duplicadas para el mismo período patronal, depósitos menores al monto liquidado sin boleta complementaria).
- Verificar que las transacciones Prisma hagan rollback en caso de fallo parcial.

---

## 3. Checklist de QA antes de Merge o Despliegue
- [ ] ¿Se ejecutó `ng test --configuration=ci` en `integra/` y todas las pruebas pasaron con 0 fallas (`SUCCESS`)?
- [ ] ¿Los cálculos financieros (mora, aportes, nivelación SMN) tienen tests de casos límite (border cases)?
- [ ] ¿Se probó la interfaz con datos vacíos, datos nulos y listas de alta densidad (100+ filas)?
- [ ] ¿Los mensajes de error y validaciones se presentan en español claro para el operador?
- [ ] ¿No hay advertencias graves en la consola del navegador ni errores no capturados?
