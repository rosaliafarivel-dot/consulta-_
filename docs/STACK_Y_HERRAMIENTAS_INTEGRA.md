# INTEGRA 2.0 — Stack Tecnológico, Arquitectura y Herramientas

**Institución:** Caja de Salud de Caminos y R.A. (CSCyRA)  
**Sistema:** INTEGRA 2.0 & Portal del Empleador  
**Versión del Documento:** 2.0.0 (Noviembre 2026)  
**Entorno de Operación:** Producción y Desarrollo Local  

---

## 1. Visión General del Sistema

**INTEGRA 2.0** es la plataforma hospitalaria y administrativa integral de la Caja de Salud de Caminos y R.A. (CSCyRA). Abarca desde la gestión clínica ambulatoria, internación, emergencias, farmacia, laboratorios e imagenología, hasta el subsistema financiero de **Cotizaciones Patronales, Fiscalización de Mora y Portal del Empleador**.

El sistema opera bajo una arquitectura desacoplada:
- **Frontend SPA / Híbrido:** Desarrollado con Angular 20, Ionic Framework 8 y Capacitor 8.
- **Backend API RESTful:** Desarrollado sobre Node.js, Express, Prisma ORM y PostgreSQL.
- **Portal del Empleador:** Módulo web independiente para empresas cotizantes con flujo guiado en 4 pasos, emisión del Código Único de Trámite (CUT) y liquidación de recargos por mora bajo normativa boliviana (D.S. 25714, R.A. ASUSS 035/2026).

```mermaid
graph TD
    subgraph Clientes ["Capa de Presentación / Clientes"]
        A["Navegador Web (Personal Médico y Administrativo)<br/>http://localhost:4211"]
        B["Portal del Empleador (Empresas Aportantes)<br/>http://localhost:4211/portal-empleador"]
        C["App Móvil / Tablet Android (Capacitor 8)"]
    end

    subgraph Frontend ["Frontend Angular 20 + Ionic 8 (Puerto 4211)"]
        D["AppShell & Routing Lazy Loading"]
        E["15 NgModules Clínicos y Administrativos"]
        F["Módulo Cotizaciones & Portal Empleador"]
        G["SharedModule (Componentes, Pipes, Directivas)"]
    end

    subgraph Backend ["Backend Node.js API (Puerto 3011)"]
        H["Express Router (/api)"]
        I["Middlewares: Auth JWT, Helmet, CORS, Multer"]
        J["Servicios de Negocio: Cotizaciones, Mora DS 25714, Pacientes"]
        K["Prisma Client ORM (5.20)"]
    end

    subgraph Persistencia ["Capa de Persistencia y Datos"]
        L[("PostgreSQL Database")]
        M["20 Archivos JSON Estáticos (Fallback / Modo Mock)"]
    end

    A --> D
    B --> F
    C --> D
    D --> E
    D --> F
    F -->|Proxy inverso /api| H
    H --> I --> J --> K --> L
    E -.->|Modo Offline / Demo| M
```

---

## 2. Stack Tecnológico del Frontend (`integra/`)

El cliente es una aplicación web progresiva y aplicación híbrida móvil desarrollada sobre las tecnologías más modernas de Angular e Ionic.

### 2.1. Frameworks Principales

| Tecnología | Versión | Rol / Propósito |
|---|---|---|
| **Angular** | `20.0.0` | Framework empresarial SPA. Arquitectura modular basada en `NgModule` con compilación Ivy, tipado estricto y enrutamiento perezoso (*lazy loading*). |
| **Ionic Framework** | `8.0.0` (`@ionic/angular`) | Biblioteca de componentes UI adaptativos forzados a diseño Material Design (`mode: 'md'`), provisión de modales, alertas, toasts y navegación móvil. |
| **Capacitor** | `8.4.0` (`@capacitor/core`, `@capacitor/cli`) | Runtime nativo para compilación de aplicaciones Android (`bo.gob.rmx.integra`), acceso a hardware, notificaciones locales y barra de estado. |
| **TypeScript** | `5.9.0` | Lenguaje principal con modo estricto (`strict: true`, `useDefineForClassFields: false`). |
| **RxJS** | `7.8.0` | Programación reactiva mediante Observables, `BehaviorSubject` para el estado global y operadores de tubería. |
| **Zone.js** | `0.15.0` | Motor de detección de cambios de Angular. |

### 2.2. Bibliotecas y Utilidades de Frontend

| Biblioteca | Versión | Uso Específico en INTEGRA 2.0 |
|---|---|---|
| **Ionicons** | `7.4.0` | Iconografía institucional en todo el sistema. |
| **Leaflet** | `1.9.4` | Renderizado de mapas geoespaciales para el rastreo y despacho de ambulancias en tiempo real. |
| **jsPDF** | `4.2.1` | Generación e impresión de reportes médicos, recetas y comprobantes en formato PDF descargable. |
| **qrcode-generator** | `2.0.4` | Generación de códigos QR de validación fiscal e institucional impresos en el formulario **FORM. COT. 01** y recetas. |
| **@capacitor/local-notifications** | `8.2.1` | Envío de notificaciones locales al personal de turno sobre alertas de pacientes o resultados críticos. |
| **@capacitor/haptics / keyboard / status-bar** | `8.0.x` | Control de experiencia de usuario en dispositivos móviles Android. |

### 2.3. Herramientas de Desarrollo y Calidad (Frontend)

- **Angular CLI (`@angular/cli`):** `20.0.0` — Gestión de compilación, empaquetado y servidor de desarrollo.
- **ESLint & Angular-ESLint:** `9.16.0` / `20.0.0` — Análisis estático de código para archivos `.ts` y plantillas `.html`.
- **Karma & Jasmine:** Karma `6.4.0` con Jasmine `5.1.0` y lanzador ChromeHeadless para pruebas unitarias (`numero-a-letras.util.spec.ts`, etc.).
- **Sass (SCSS):** Preprocesador CSS con soporte de variables CSS globales, grillas responsivas y directivas `@media print`.

---

## 3. Stack Tecnológico del Backend (`backend/`)

El servidor es una API RESTful modular de alto rendimiento diseñada con arquitectura en capas (Controladores, Servicios, Repositorios/Prisma, Middlewares y Validadores).

### 3.1. Núcleo del Servidor

| Tecnología | Versión | Rol / Propósito |
|---|---|---|
| **Node.js** | `>= 18.x` / LTS | Entorno de ejecución en servidor. |
| **Express** | `4.19.2` | Framework HTTP minimalista y rápido para endpoints RESTful. |
| **Prisma ORM** | `5.20.0` (`@prisma/client`, `@prisma/engines`) | ORM tipado para modelado de base de datos, migraciones declarativas y consultas a PostgreSQL. |
| **PostgreSQL** | `>= 14.x` | Motor de base de datos relacional transaccional (soporta esquemas `pls_`, `dap_`, `mca_`, `lqm_`). |

### 3.2. Seguridad y Middlewares

| Dependencia | Versión | Propósito de Seguridad |
|---|---|---|
| **JSON Web Token (`jsonwebtoken`)** | `9.0.2` | Autenticación basada en tokens JWT para usuarios del sistema y acceso patronal del portal. |
| **bcrypt** | `6.0.0` | Hashing unidireccional y salado seguro de contraseñas de usuarios institucionales y empresas. |
| **Helmet** | `7.1.0` | Protección de cabeceras HTTP contra vulnerabilidades web estándar (XSS, Clickjacking, MIME sniffing). |
| **CORS** | `2.8.5` | Control de acceso cruzado entre el puerto frontend (`4211`) y backend (`3011`). |
| **Zod** | `3.23.8` | Validación y tipado estricto de esquemas de datos entrantes en requests HTTP. |
| **Morgan** | `1.10.0` | Logger HTTP para registro y auditoría de peticiones en consola y archivos de registro. |
| **Dotenv** | `16.4.5` | Gestión segura de variables de entorno (`.env`, `PORT`, `DATABASE_URL`, `JWT_SECRET`). |

### 3.3. Procesamiento de Planillas y Archivos

| Biblioteca | Versión | Uso en el Subsistema de Cotizaciones |
|---|---|---|
| **ExcelJS** | `4.4.0` | Generación programática de la plantilla oficial de 24 columnas del Ministerio de Trabajo (OVT) con celdas formateadas, fórmulas y estilos. |
| **XLSX (SheetJS)** | `0.18.5` | Lectura, análisis y validación rápida de planillas de sueldos cargadas por los empleadores. |
| **Multer** | `2.3.0` | Middleware para la recepción y almacenamiento en memoria o disco de archivos Excel cargados. |

### 3.4. Pruebas y Desarrollo (Backend)

- **Jest:** `29.7.0` — Framework de pruebas unitarias y de integración end-to-end con mocks automáticos.
- **Supertest:** `7.0.0` — Emulación de llamadas HTTP a rutas de Express para pruebas de integración de API (26 suites / 344 tests pasando).
- **Nodemon:** `3.1.4` — Recarga automática del servidor backend ante cambios en código fuente.

---

## 4. Arquitectura de Módulos del Sistema

```
integra-2.0/
├── backend/                             # API Node.js Express + Prisma
│   ├── prisma/schema.prisma             # Modelo de datos relacional (Planillas, Mora, Empresas)
│   ├── src/
│   │   ├── config/                      # Variables de entorno y cliente Prisma
│   │   ├── middlewares/                 # Auth JWT, validación, manejo de errores
│   │   ├── modules/
│   │   │   ├── cotizaciones/            # Motor de planillas, mora DS 25714, portal empleador
│   │   │   ├── pacientes/               # Registro clínico y asegurados
│   │   │   └── ...
│   │   └── server.js                    # Inicialización del servidor Express en puerto 3011
│   └── tests/                           # Suites de pruebas Jest y Supertest
│
├── integra/                             # Frontend Angular 20 + Ionic 8
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/                    # Servicios base, AuthGuard, utilidades (UFV, letras)
│   │   │   ├── shared/                  # Módulo común reutilizable (tablas, tarjetas, modales)
│   │   │   ├── shell/                   # Estructura de layout autenticado (AppShell, NavRail)
│   │   │   └── features/                # 15 módulos con carga perezosa (Lazy Loading):
│   │   │       ├── cotizaciones/        # Ventanilla de planillas, CUT, matriz de aportes y portal
│   │   │       ├── consulta-externa/    # Atención médica, diagnósticos CIE-10
│   │   │       ├── historia-clinica/    # Expediente clínico electrónico
│   │   │       ├── internacion/         # Gestión de camas, censos hospitalarios
│   │   │       ├── emergencias/         # Triage Manchester / RAC, shock room
│   │   │       ├── quirofano/           # Programación y partes quirúrgicos
│   │   │       ├── farmacia/            # Dispensación y control de stocks
│   │   │       ├── laboratorio/         # Solicitudes y resultados de laboratorio
│   │   │       ├── imagenologia/        # Estudios de Rayos X, Tomografía, Ecografía
│   │   │       ├── banco-sangre/        # Donantes, serología y hemoderivados
│   │   │       ├── uti/                 # Unidad de Terapia Intensiva
│   │   │       ├── ambulancias/         # Despacho y mapas satelitales Leaflet
│   │   │       ├── trabajo-social/      # Evaluaciones socioeconómicas
│   │   │       ├── afiliacion/          # Registro biométrico y vigencia de derechos
│   │   │       └── asuss/               # Reportes normativos de la Autoridad de Salud
│   │   └── assets/data/                 # 20 archivos JSON estáticos (reserva de datos)
│   └── capacitor.config.ts              # Configuración híbrida Android / Web
│
└── docs/                                # Documentación normativa y funcional del proyecto
```

---

## 5. Marco Normativo y Reglas Institucionales Implementadas

El subsistema de cotizaciones patronales y portal del empleador ejecuta en código las siguientes normas bolivianas:

1. **Ley Nº 924 y Código de Seguridad Social (D.L. Nº 13214):**
   - Aporte patronal obligatorio del **10%** sobre el Total Ganado de dependientes del Sector Activo.
   - Declaración jurada mensual bajo el Art. 59, inciso i) del D.L. 13214.
2. **Resolución Administrativa ASUSS Nº 035/2026 (Regla SMN Bs 3.300,00):**
   - Ninguna cotización patronal en salud puede ser menor al 10% del Salario Mínimo Nacional (**Bs 330,00** por trabajador).
   - Generación automática de la **Subtabla de Nivelación SMN** para contratos a tiempo parcial o carga horaria reducida.
3. **Decreto Supremo Nº 25714 (23/03/2000) y Ley Nº 2434:**
   - Régimen de sanciones e intereses por presentación tardía y aportes devengados en mora:
     - **Actualización UFV:** Ajuste por mantenimiento de valor del Banco Central de Bolivia.
     - **Interés Activo Comercial:** 9,99% anual aplicado sobre el monto actualizado (`Aporte * (0.0999/360) * Días`).
     - **Multa del 10% sobre Interés:** Recargo punitivo sobre los intereses devengados.
     - **Multa del 1% por Incumplimiento Formal:** 1% sobre la última cotización actualizada.
4. **Código Único de Trámite (CUT):**
   - Identificador alfanumérico único (ej: `CUT-2026-05-4921`) generado con hash criptográfico SHA-256 para conciliación y pago en entidades financieras (Banco Unión S.A., Banco Mercantil Santa Cruz).

---

## 6. Puertos, Comandos de Ejecución y Despliegue

### 6.1. Puertos de Red

| Servicio | Puerto | URL Local | Descripción |
|---|---|---|---|
| **Frontend Web** | `4211` | `http://localhost:4211` | Aplicación INTEGRA 2.0 y Portal del Empleador (`/portal-empleador`). |
| **Backend API** | `3011` | `http://localhost:3011` | Servidor Express y endpoints `/api/...`. |
| **Build Preview** | `4203` | `http://localhost:4203` | Servidor estático de `www/` vía script `start.sh` (`npx serve`). |

### 6.2. Comandos Principales de la Solución

```bash
# -------------------------------------------------------------
# 1. SERVICIOS EN DESARROLLO (Ejecutar en terminales separadas)
# -------------------------------------------------------------
# Levantar el Backend (Puerto 3011):
cd backend
npm run dev

# Levantar el Frontend Angular (Puerto 4211):
cd integra
npm start

# -------------------------------------------------------------
# 2. PRUEBAS AUTOMATIZADAS Y CALIDAD
# -------------------------------------------------------------
# Pruebas de integración Jest en Backend:
cd backend
npm test

# Pruebas unitarias de Frontend (Karma + Jasmine en modo CI):
cd integra
npx ng test --configuration=ci

# Linter de código TypeScript y plantillas HTML:
cd integra
npm run lint

# -------------------------------------------------------------
# 3. BASE DE DATOS Y PRISMA ORM
# -------------------------------------------------------------
cd backend
npx prisma generate       # Genera el cliente tipado de Prisma
npx prisma migrate dev    # Aplica migraciones en PostgreSQL
npm run seed              # Puebla datos iniciales institucionales

# -------------------------------------------------------------
# 4. COMPILACIÓN PARA PRODUCCIÓN
# -------------------------------------------------------------
cd integra
npm run build             # Genera los archivos optimizados en 'www/'
```
