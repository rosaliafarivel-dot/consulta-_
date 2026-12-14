# Guía del Sistema — Control de Personal (Caja de Salud de Caminos y R.A.)

Esta guía resume **roles, reglas de negocio, pantallas y accesos** acordados y verificados en el sistema.

---

## 1. Roles y Jerarquía de Acceso

| Rol | Qué puede ver | Qué puede editar / crear | Dónde opera |
|---|---|---|---|
| **Gestor Nacional** (`gestor`) | **Todo** el sistema y **todas las regionales** (cambia de regional desde el selector superior). | **Solo lectura** en módulos de personal, contratos, file, vacaciones y bajas. **Único autorizado** para crear/editar/activar **Regionales** y crear **usuarios para las regionales** (máx. 1 usuario activo por rol en cada regional). | Barra superior (selector de regional) + `/usuarios` (pestañas *Usuarios* y *Regionales*) + consulta de todos los módulos. |
| **Administrador / RRHH Regional** (ej. `adminLaPaz`) | Todo lo de **su propia regional**. | Gestiona **Personal**, **File y Contrataciones** (incluyendo **Añadir/Retirar Documento Requerido**), **Contratos**, **Adendas y Modificatorios**, **Vacaciones**, **Bajas Médicas** y **Movimientos**. En **Usuarios**, solo crea cuentas de **Personal (`Empleado`)** para sus funcionarios. | Módulos de Gestión de Personal, Vacaciones y Permisos, y Usuarios (`/usuarios`). |
| **Personal (`Empleado`)** | Su propio portal: **Inicio**, **Mi File Personal**, y según su modalidad **Mis vacaciones** y/o **Baja Médica**. | Consulta su expediente/contratos y registra sus propias solicitudes (vacaciones o certificados de baja médica según modalidad). | `/home`, `/mi-file`, `/mis-vacaciones`, `/mis-bajas-medicas`. |

---

## 2. Reglas por Modalidad de Personal

### A. Personal por ÍTEM (Modalidad 1 — Planta permanente)
- **Portal del funcionario:** ve **Inicio** (con insignia `Modalidad: PERSONAL POR ÍTEM`), **Mi File Personal**, **Mis vacaciones** y **Baja Médica**.
- **Vacaciones:**
  - Acumulación máxima de **2 años** (saldos anteriores a 2 años se anulan automáticamente).
  - Permite pedir **medio día (0.5)** en la **mañana** o en la **tarde/noche**.
  - Sin campo de *N° de Folio* en la solicitud.
  - No permite solicitar más días que el saldo disponible.
- **Bajas Médicas:** permite registrar *Primera Baja* o *Baja Continua* y tipo de incapacidad (*Enfermedad 75%*, *Maternidad 90%*, *Riesgo Profesional 90%*).

### B. Personal LABORAL (Modalidad 2 — Contrato a plazo)
- **Portal del funcionario:** ve **Inicio** (con insignia `Modalidad: LABORAL`), **Mi File Personal** y **Baja Médica**.
- **Oculto:** no tiene **Mis vacaciones** (ni en el menú lateral ni en *Accesos Rápidos*).
- **Mi File Personal:** no muestra el botón *Ver Subidos y Faltantes* (ese botón se mantiene únicamente en la vista de RRHH `/file`).

### C. CONSULTORES (Modalidad 3 — En línea / Por producto)
- **Portal del funcionario:** ve **Inicio** (con insignia `Modalidad: CONSULTOR`) y **Mi File Personal** (sin *Mis vacaciones* ni *Baja Médica*).
- **Contratos del Personal** (en `/mi-file`): la columna muestra **Modificatorios** en lugar de *Adendas*.
- **Contratos Modificatorios** (en RRHH `/adendas` → *Contratos Modificatorios*):
  - El selector de contratos filtra únicamente contratos de **Consultor** con indicador `X/2 mod.`.
  - El backend (`POST /api/contratos/:id/adendas`) bloquea registrar más de **2 contratos modificatorios vigentes** por contrato.

---

## 3. Reglas de Regionales y Usuarios (`/usuarios`)

- **Regionales activas actuales (10):** La Paz, Santa Cruz, Cochabamba, Oruro, Potosí, Chuquisaca, Tarija, Beni, Pando y Oficina Nacional.
- **Creación de regionales:** solo `gestor` desde `/usuarios` → pestaña **Regionales** → **Nueva Regional**.
- **Límite por regional:** cada regional admite como máximo **1 usuario activo por rol** (excluyendo `Empleado` y `gestor`). Si ya existe uno, el sistema responde `HTTP 409`.
- **Usuarios de prueba verificados en esta sesión:**
  - `gestor` / `gestor123` (Gestor Nacional · solo lectura + gestión de regionales y usuarios regionales)
  - `luis.cuno` / `1234321` (Consultor · prueba de portal Consultor)

---

## 4. Diseño e Interfaz

- **Tarjetas KPI (`.kpi-card` en `frontend/src/styles.scss`):** ícono circular arriba, etiqueta clara y número grande abajo, adaptadas automáticamente a **Modo Día** y **Modo Noche** en Inicio, Contratos, Adendas y Modificatorios, Bajas Médicas, File y Mi File Personal.
- **Filtros de Contratos (`/contratos`):** píldoras de **Modalidad** (`Todos`, `ÍTEM`, `LABORAL`, `CONSULTORES`) + filtro **Vence** (se eliminó el selector redundante *Tipo*).
- **Requisitos del File (`/file`):** el botón **Añadir Documento Requerido** y retirar requisito solo aparecen para **RRHH / Administrador** (`auth.canEdit()`), no para `gestor`.
