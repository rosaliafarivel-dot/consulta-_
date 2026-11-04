# CONTEXTO DEL PROYECTO: PORTAL DEL EMPLEADOR Y MÓDULO DE COTIZACIONES
**Institución:** Caja de Salud de Caminos y R.A. (CSCyRA)  
**Sistema:** INTEGRA 2.0  
**Fecha de corte:** Noviembre 2026  
**Rama:** `main` (Último commit: `feat: reestructuracion integral portal empleador y cotizaciones ventanilla csc`)

---

## 1. Arquitectura y Reglas de Negocio Implementadas

1. **Aislamiento del Portal del Empleador (`/portal-empleador`):**
   - Ruta exterior e independiente del shell de INTEGRA para uso exclusivo de empresas afiliadas.
   - Acceso con **Número Patronal CSC** (ej: `730-01-0046`) y contraseña patronal.
   - **Cambio forzoso inicial:** Si la empresa ingresa con la contraseña provisional otorgada por la CSC (o clave débil), el sistema bloquea el tablero y exige cambiarla a una clave segura (8+ caracteres).

2. **Flujo Guiado en 3 Pasos en el Portal:**
   - **Paso 1 (Período y Origen):** Selector de gestión/mes. Cuenta con **Carga Inteligente Automática** (clona la nómina del mes anterior para no retranscribir) y soporte de carga masiva de Excel oficial del Ministerio de Trabajo (formato OVT de 24 columnas).
   - **Paso 2 (Grilla MinTrabajo & Subtabla SMN):**
     - Celdas editables estilo hoja de cálculo para Haber Básico, Bonos, Total Ganado, Aporte Gestora 12.71%, RC-IVA y Líquido Pagable.
     - **Subtabla de Nivelación al SMN (Bs 3.300,00):** Por normativa (**R.A. ASUSS Nº 035/2026** y **Art. 7 Reglamento CSCyRA**), todo dependiente con Total Ganado menor al SMN ingresa a la subtabla. Se cobra el 10% del sueldo real en la planilla general y el 10% sobre la diferencia restante en la subtabla, asegurando exactamente Bs 330,00 por dependiente.
   - **Paso 3 (Liquidación y Código CUT):**
     - Resumen consolidado del **FORM-COT-01**, cuentas bancarias fiscales (Banco Unión y Mercantil Santa Cruz).
     - Al confirmar se genera el **Código Único de Trámite (CUT)** (ej: `CUT-2026-05-4921`).
     - **PDF Oficial Unificado (`@media print`):** Pág. 1 FORM-COT-01 con código de barras/QR, cuentas y declaración jurada; Pág. 2+ nómina MinTrabajo y subtabla SMN.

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
