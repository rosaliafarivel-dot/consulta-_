# CONTEXTO DEL PROYECTO: PORTAL DEL EMPLEADOR Y MÓDULO DE COTIZACIONES
**Institución:** Caja de Salud de Caminos y R.A. (CSCyRA)  
**Sistema:** INTEGRA 2.0  
**Fecha de corte:** Noviembre 2026  
**Rama:** `main` (Último cambio: `feat: implementacion formulario oficial FORM. COT. 01 institucional CSCyRA y sustitucion integral de proforma`)

---

## 1. Arquitectura y Reglas de Negocio Implementadas

1. **Aislamiento del Portal del Empleador (`/portal-empleador`):**
   - Ruta exterior e independiente del shell de INTEGRA para uso exclusivo de empresas afiliadas.
   - Acceso con **Número Patronal CSC** (ej: `730-01-0046`) y contraseña patronal.
   - **Cambio forzoso inicial:** Si la empresa ingresa con la contraseña provisional otorgada por la CSC (o clave débil), el sistema bloquea el tablero y exige cambiarla a una clave segura (8+ caracteres).

2. **Flujo Guiado en 4 Pasos en el Portal:**
   - **Paso 1 (Período y Origen):** Selector de gestión/mes. Cuenta con **Carga Inteligente Automática** (clona la nómina del mes anterior para no retranscribir) y soporte de carga masiva de Excel oficial del Ministerio de Trabajo (formato OVT de 24 columnas).
   - **Paso 2 (Grilla MinTrabajo, Tipo de Personal & Subtabla SMN):**
     - Celdas editables estilo hoja de cálculo para Haber Básico, Bonos, Total Ganado, Aporte Gestora 12.71%, RC-IVA y Líquido Pagable.
     - **Clasificación de Tipo de Personal:** Selector por dependiente entre `PERMANENTE` (10%), `EVENTUAL` (10%) y `RENTISTA` (3%), mapeados a las filas oficiales del FORM. COT. 01.
     - **Subtabla de Nivelación al SMN (Bs 3.300,00):** Por normativa (**R.A. ASUSS Nº 035/2026** y **Art. 7 Reglamento CSCyRA**), todo dependiente con Total Ganado menor al SMN ingresa a la subtabla. Se cobra el 10% del sueldo real en la planilla general y el 10% sobre la diferencia restante en la subtabla (Fila 5 / CÓD. 07 del FORM. COT. 01), asegurando exactamente Bs 330,00 por dependiente.
   - **Paso 3 (Liquidación de Aportes Devengados y Presentación Fuera de Plazo D.S. 25714 / Ley 2434):**
     - **Hoja Oficial de Control de Empresas CSCyRA:** Cálculo y liquidación reactiva exacta de recargos patronales por mora y planillas extemporáneas.
     - **Valores UFV del Banco Central de Bolivia (BCB):** Lookup automático mediante utilidad `ufv-bcb.util.ts` (`obtenerUfvBcb`) y botón de sincronización directa, con edición manual permitida.
     - **Parámetros reglamentarios interactivos:** Fecha de obligación formal (último día hábil del mes siguiente), fecha de pago prevista, fecha del día anterior al pago, días de retraso, tasa de interés bancaria activa anual (9.99% / 360 días comerciales), factor UFV con 8 decimales y salario cotizable de la última planilla para el 1% de sanción.
     - **Fórmulas oficiales aplicadas:**
       1. $\text{Aporte Actualizado} = \text{Aporte Base} \times \text{Factor UFV}$
       2. $\text{Actualización UFV (CÓD. 15)} = \text{Aporte Actualizado} - \text{Aporte Base}$
       3. $\text{Intereses (CÓD. 16)} = \text{Aporte Actualizado} \times (\text{Tasa}/360) \times \text{Días de retraso}$
       4. $\text{Multa 10\% s/Interés (CÓD. 17)} = \text{Intereses} \times 0.10$
       5. $\text{Multa 1\% Fuera de Plazo (CÓD. 18)} = (\text{Cotización Última Planilla} \times \text{Factor UFV}) \times 0.01$
       6. $\text{Total Recargos (CÓD. 19)} = \text{CÓD. 15} + \text{CÓD. 16} + \text{CÓD. 17} + \text{CÓD. 18}$
       7. $\text{Total General de Liquidación (CÓD. 20)} = \text{Aporte Base} + \text{Total Recargos}$
     - Si la declaración se encuentra en plazo legal, se emite distintivo verde ("DECLARACIÓN DENTRO DE PLAZO LEGAL") con 0,00 Bs de recargos.
   - **Paso 4 (Formulario Oficial FORM. COT. 01 y Código CUT):**
     - Formulario oficial de liquidación y declaración jurada mensual de la CSCyRA estructurado en:
       - **(A) Datos del Empleador:** Razón Social, N° Patronal, NIT, Período, Email, Teléfono, Zona/Barrio, Calle/Av. y N°.
       - **(B) Formularios Anexos:** Declaración regular, rectificatoria (FORM. COT. 02 / COT. 03) o por inspección.
       - **(C) Base Cotizable:** 7 filas oficiales (Permanentes CÓD. 03, Eventuales CÓD. 04, Rentistas CÓD. 05, Voluntarios CÓD. 06, **Diferencia SMN CÓD. 07**, Otros CÓD. 08, Total CÓD. 09).
       - **(D) Recargos D.S. 25714:** Conectado directamente a los resultados de la Hoja de Control de Empresas del Paso 3.
       - **(E) Importe a Cancelar:** Fila 18 / CÓD. 20 con total en bolivianos y conversión automática a palabras legales en español (`numeroALetras`, ej. *"DOS MIL CIENTO VEINTICINCO 60/100 BS."*).
       - **(F) Declaración Jurada:** Texto legal reglamentario (Inc. i, Art. 59, D.L. 13214), datos de Representante Legal, C.I., fecha y recuadro para sello de recepción física/digital de la CSCyRA.
     - Emisión del **Código Único de Trámite (CUT)** (ej: `CUT-2026-05-4921`).
     - **PDF Oficial Unificado (`@media print`):** Pág. 1 FORM. COT. 01 idéntico al formulario oficial administrativo; Pág. 2 anexo de nómina MinTrabajo y subtabla SMN; Pág. 3 Hoja de Liquidación de Aportes Devengados y Mora D.S. 25714 con membrete institucional de Control de Empresas.

3. **Módulo de Cotizaciones en INTEGRA (`/cotizaciones/planillas`):**
   - **Ventanilla de Recepción (Trámites CUT):** Búsqueda directa por CUT o N° Patronal. Formulario para cotejar el depósito bancario físico (Banco, N° Comprobante, Fecha, Monto).
   - **Conciliación Inteligente:** Si el monto coincide, aprueba y sella con Recibo Oficial. Si hubo ajustes de última hora y el depósito es menor, aprueba el pago parcial y emite automáticamente una **Boleta Complementaria** por el saldo faltante sin trabar el trámite.
   - **Historial de Planillas por Empresa:** Consulta y auditoría con modal de nómina.
   - **Matriz de Control de Aportes y Mora (`/cotizaciones/matriz`):** 12 meses cronológicos con semáforo (`AL DÍA`, `PRE-LIQUIDADA`, `EN MORA`) y cálculo de mora según D.S. 25714 y Ley 2434.

---

## 2. Pila Tecnológica y Servicios

* **Backend:** Node.js, Express, Prisma ORM, PostgreSQL.
  - Puerto: `3011` (`cd backend && npm start`)
  - Endpoints clave:
    - `/api/portal-empleador/auth`
    - `/api/portal-empleador/cambiar-password`
    - `/api/portal-empleador/empresas/:id/autogenerar-planilla`
    - `/api/portal-empleador/empresas/:id/declarar-en-linea`
    - `/api/cotizaciones/planillas/buscar-cut/:codigo`
    - `/api/empresas/:id/cotizaciones/planillas/:id/aprobar-ventanilla`
* **Frontend:** Angular 20, Ionic 8 (Modo MD), TypeScript estricto.
  - Puerto: `4211` (`cd integra && npm start`)
  - Proxy inverso configurado en `integra/proxy.conf.json` para reenviar `/api` a `http://localhost:3011`.
* **Tests:** Jest (Backend 42/42 tests pasando) y compilación de producción validada (`ng build` con 0 errores).

---

## 3. Credenciales y Datos Demo de Prueba

* **Empresa 1:**
  - Razón Social: `Empresa Minera Nacional S.A.`
  - N° Patronal: `730-01-0046`
  - NIT: `1023456789`
  - Contraseña inicial: `123456`
* **Empresa 2:**
  - Razón Social: `CONSTRUCTORA SAN ANDRES S.R.L.`
  - N° Patronal: `400-01-0012`
  - NIT: `3491029015`

---

## 4. Instrucción para Retomar en Otra Máquina

Al abrir una nueva sesión con el asistente de IA en la otra laptop:
1. Hacer `git pull origin main`.
2. Crear `integra/src/environments/environment.prod.ts` (si no existe por ser git-ignored):
   ```typescript
   export const environment = { production: true, apiUrl: '/api' };
   ```
3. Indicar al asistente:
   > *"Hola, estoy continuando el desarrollo del sistema INTEGRA 2.0 y el Portal del Empleador de la Caja de Salud de Caminos. Revisa el archivo `docs/CONTEXTO_COTIZACIONES_PORTAL.md` en el repositorio para tener todo el contexto de arquitectura, normativa y estado actual. Hoy continuaremos con [la tarea del día]."*
