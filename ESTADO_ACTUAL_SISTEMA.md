# Estado Actual del Sistema — Módulo de Cotizaciones y Portal del Empleador
**Sistema:** INTEGRA 2.0 (CSCyRA / ASUSS)  
**Fecha de generación:** 13 de Noviembre de 2026  
**Rama activa:** `main` (Sincronizada con `origin/main`)

Este documento consolida el estado arquitectónico, técnico y funcional del subsistema de **Cotizaciones, Gestión de Planillas y Portal Digital del Empleador**, diseñado para compartir contexto completo con otros ingenieros del equipo.

---

## 1. Árbol de Archivos Actual

### 1.1 Backend (`backend/src/modules/`)

```
backend/src/modules/
├── cotizaciones/
│   ├── cotizaciones.controller.js               # Controlador HTTP de endpoints de cotizaciones y portal
│   ├── cotizaciones.routes.js                   # Definición y middlewares de rutas Express
│   ├── cotizaciones.routes.test.js              # Suite de pruebas de integración de rutas (Supertest)
│   ├── cotizaciones.service.js                  # Lógica de negocio, cálculos SMN, mora y transacciones
│   ├── cotizaciones.service.test.js             # Pruebas unitarias de servicios de cotizaciones
│   ├── portal-empleador-periodos.service.js     # Detector de correlatividad mensual, moras y código NTC
│   ├── portal-empleador-periodos.service.test.js# Pruebas de reglas de correlatividad y estados
│   ├── seguimiento-planillas.routes.test.js     # Pruebas de seguimiento de planillas
│   ├── seguimiento-planillas.service.js         # Consulta consolidada de seguimiento para ventanilla
│   └── seguimiento-planillas.service.test.js    # Pruebas unitarias de seguimiento
│
└── gestion-planillas/                           # Módulo documental de ventanilla y sincronización portal
    ├── acceso-portal.js                         # Autenticación JWT patronal, control de tasa y hash de claves
    ├── base-pruebas.js                          # Helpers de mock y fixtures de base de datos
    ├── gestion.integration.test.js              # Pruebas de integración de recepción documental
    ├── gestion.routes.js                        # Rutas de ventanilla (/api/cotizaciones/gestion-planillas)
    ├── gestion.service.js                       # Servicios de verificación, checklist y decisiones
    ├── historial-fuentes.js                     # Deduplicación y trazabilidad de archivos presentados
    ├── plantilla-portal.js                      # Generador y validador de plantillas Excel MinTrabajo
    ├── portal-integracion.service.js            # Puente de interoperabilidad Portal ↔ Ventanilla
    ├── portal.integracion.test.js               # Pruebas de integración del flujo de presentación
    ├── recepcion.js                             # Recepción de trámites físicos y conciliación bancaria
    ├── recibo.js                                # Emisión de recibos oficiales con sello digital
    ├── reglas.js                                # Reglas de validación institucional y códigos de error
    ├── reglas.test.js                           # Pruebas de validación de reglas de negocio
    └── tiempo-real.js                           # Publicador de eventos en tiempo real (Server-Sent Events)
```

### 1.2 Frontend (`integra/src/app/features/cotizaciones/`)

```
integra/src/app/features/cotizaciones/
├── cotizaciones.module.ts                       # NgModule de Cotizaciones (rutas internas)
├── cotizaciones.page.html                       # Shell de navegación y tabs del módulo interno
├── cotizaciones.page.scss                       # Estilos del shell institucional
├── cotizaciones.page.ts                         # Lógica del contenedor principal
│
├── convenios/                                   # Pantalla de Convenios de Pago y Cobranza Coactiva
│   ├── convenios.page.html                      # Vista de convenios, cuotas y acuerdos
│   ├── convenios.page.scss                      # Estilos de convenios y semáforos de mora
│   └── convenios.page.ts                        # Lógica de cálculo de cuotas y estado
│
├── matriz/                                      # Matriz Anual de Control de Aportes
│   ├── matriz.page.html                         # Cronograma de 12 meses con semáforo por período
│   ├── matriz.page.scss                         # Estilos de matriz y estados de morosidad
│   ├── matriz.page.spec.ts                      # Pruebas unitarias de la matriz
│   └── matriz.page.ts                           # Lógica de consulta de matriz por empresa
│
├── planillas/                                   # Ventanilla de Recepción y Gestión de Planillas
│   ├── gestion-planillas.model.ts               # Modelos TypeScript del flujo documental
│   ├── gestion-planillas.service.ts             # Cliente HTTP para ventanilla institucional
│   ├── planillas.page.html                      # Vista principal de ventanilla y recepción de boletas
│   ├── planillas.page.scss                      # Estilos del visor de expedientes y checklist
│   ├── planillas.page.spec.ts                   # Pruebas unitarias de la página de planillas
│   ├── planillas.page.ts                        # Lógica de búsqueda por CUT/NTC y aprobación
│   ├── seguimiento-planillas.component.html     # Componente embebido de seguimiento
│   ├── seguimiento-planillas.component.scss     # Estilos de la tabla de seguimiento
│   ├── seguimiento-planillas.component.spec.ts  # Pruebas del componente de seguimiento
│   ├── seguimiento-planillas.component.ts       # Lógica del componente de seguimiento
│   └── SEGUIMIENTO.md                           # Especificación técnica del seguimiento
│
└── portal-empleador/                            # Portal Digital Externo para Empleadores (Público/Patronal)
    ├── evolucion-mora.component.html            # Visualizador de cálculo detallado de recargos
    ├── evolucion-mora.component.scss            # Estilos de la tarjeta de mora
    ├── evolucion-mora.component.ts              # Lógica de actualización de UFVs e intereses
    ├── portal-empleador.documents.scss          # Estilos del visor y botones de descarga de PDF
    ├── portal-empleador.forms.scss              # Estilos de formularios, inputs e iconos
    ├── portal-empleador.liquidacion.scss        # Estilos del desglose de liquidación FORM-COT-01
    ├── portal-empleador.module.ts               # NgModule independiente del Portal del Empleador
    ├── portal-empleador.page.html               # Plantilla completa (Login, Asistente 4 pasos, Historial)
    ├── portal-empleador.page.scss               # Estilos principales del portal
    ├── portal-empleador.page.spec.ts            # Pruebas unitarias del flujo del empleador
    ├── portal-empleador.page.ts                 # Controlador del asistente, grilla SMN y emisión CUT
    ├── portal-empleador.responsive.scss         # Reglas responsivas para móviles y tablets
    └── services/
        ├── portal-documentos-pdf.service.spec.ts# Pruebas unitarias de generación de PDFs
        └── portal-documentos-pdf.service.ts     # Generador con jsPDF de Planilla, Liquidación y COT-01
```

---

## 2. Modelos Actuales de Cotizaciones en `backend/prisma/schema.prisma`

Los modelos de cotizaciones y gestión de planillas se encuentran integrados en la base de datos PostgreSQL (`localhost:5433/integra`):

```prisma
// ============================================================================
// MODELOS DEL SUBSISTEMA DE COTIZACIONES, PLANILLAS Y MORA
// ============================================================================

/// Planilla salarial de una empresa para un período devengado.
model PlanillaSalarios {
  codigoTramite       String?   @unique
  portalDatos         Json?
  presentadaEn        DateTime?
  clavePresentacion   String?   @unique
  versionPortal       Int       @default(0)
  id                  Int       @id @default(autoincrement()) @map("pls_id")
  empresaId           Int       @map("pls_empresa_id")
  periodoGestion      Int       @map("pls_periodo_gestion")
  periodoMes          Int       @map("pls_periodo_mes")
  fechaPresentacion   DateTime  @map("pls_fecha_presentacion") @db.Date
  numeroEmpleados     Int       @map("pls_numero_empleados")
  tipoPlanilla        String    @map("pls_tipo_planilla") // ACTIVO_10, PASIVO_3, DIFERENCIA_SMN
  estado              String    @default("BORRADOR") @map("pls_estado") // BORRADOR | PRESENTADA | OBSERVADA | APROBADA
  totalAporte         Decimal   @default(0) @map("pls_total_aporte") @db.Decimal(14, 2)
  observaciones       String?   @map("pls_observaciones")
  usuarioRegistroId   Int?      @map("pls_usuario_registro_id")
  creadoEn            DateTime  @default(now()) @map("pls_creado_en")
  actualizadoEn       DateTime  @updatedAt @map("pls_actualizado_en")

  empresa              Empresa                @relation(fields: [empresaId], references: [id])
  detalles             DetalleAporte[]
  matrizControl        MatrizControlAportes?
  liquidaciones        LiquidacionMora[]
  sancion              SancionPlanilla?
  declaracionesGestion DeclaracionGestion[]

  @@unique([empresaId, periodoGestion, periodoMes])
  @@index([empresaId, estado])
  @@map("planillas_salarios")
}

/// Línea de aporte por dependiente con regla de nivelación al SMN (Bs 3.300).
model DetalleAporte {
  id                   Int     @id @default(autoincrement()) @map("dap_id")
  planillaId           Int     @map("dap_planilla_id")
  ciTrabajador         String? @map("dap_ci_trabajador")
  nombreTrabajador     String? @map("dap_nombre_trabajador")
  totalGanado          Decimal @map("dap_total_ganado") @db.Decimal(14, 2)
  haberBasico          Decimal @map("dap_haber_basico") @db.Decimal(14, 2)
  smnVigente           Decimal @default(3300.00) @map("dap_smn_vigente") @db.Decimal(14, 2)
  esPlanillaDiferencia Boolean @default(false) @map("dap_es_planilla_diferencia")
  baseCalculo          Decimal @map("dap_base_calculo") @db.Decimal(14, 2)
  porcentajeAporte     Decimal @map("dap_porcentaje_aporte") @db.Decimal(5, 2)
  montoAporte          Decimal @map("dap_monto_aporte") @db.Decimal(14, 2)
  cargo                String? @map("dap_cargo")
  observacion          String? @map("dap_observacion")

  planilla PlanillaSalarios @relation(fields: [planillaId], references: [id], onDelete: Cascade)

  @@index([planillaId])
  @@map("detalles_aporte")
}

/// Cronograma y matriz de correlatividad mensual de aportes patronales.
model MatrizControlAportes {
  id                 Int       @id @default(autoincrement()) @map("mca_id")
  empresaId          Int       @map("mca_empresa_id")
  periodoGestion     Int       @map("mca_periodo_gestion")
  periodoMes         Int       @map("mca_periodo_mes")
  estadoAporte       String    @default("PENDIENTE") @map("mca_estado_aporte") // PENDIENTE | VIGENTE | EN_MORA | EN_CONVENIO | COACTIVO
  fechaVencimiento   DateTime  @map("mca_fecha_vencimiento") @db.Date
  fechaPago          DateTime? @map("mca_fecha_pago") @db.Date
  planillaSalariosId Int?      @unique @map("mca_planilla_salarios_id")
  montoAdeudado      Decimal   @default(0) @map("mca_monto_adeudado") @db.Decimal(14, 2)
  observaciones      String?   @map("mca_observaciones")
  creadoEn           DateTime  @default(now()) @map("mca_creado_en")
  actualizadoEn      DateTime  @updatedAt @map("mca_actualizado_en")

  empresa          Empresa           @relation(fields: [empresaId], references: [id])
  planillaSalarios PlanillaSalarios? @relation(fields: [planillaSalariosId], references: [id])

  @@unique([empresaId, periodoGestion, periodoMes])
  @@index([empresaId, estadoAporte])
  @@map("matriz_control_aportes")
}

/// Cálculo de recargos por mora: Actualización UFV + Tasa BCB + Multa del 10 % (DS 25714).
model LiquidacionMora {
  id                  Int       @id @default(autoincrement()) @map("lqm_id")
  planillaSalariosId  Int       @map("lqm_planilla_salarios_id")
  fechaLiquidacion    DateTime  @default(now()) @map("lqm_fecha_liquidacion") @db.Date
  ufvVencimiento      Decimal   @map("lqm_ufv_vencimiento") @db.Decimal(14, 6)
  ufvLiquidacion      Decimal   @map("lqm_ufv_liquidacion") @db.Decimal(14, 6)
  factorUfv           Decimal   @map("lqm_factor_ufv") @db.Decimal(14, 8)
  montoOriginal       Decimal   @map("lqm_monto_original") @db.Decimal(14, 2)
  montoActualizadoUfv Decimal   @map("lqm_monto_actualizado_ufv") @db.Decimal(14, 2)
  diasMora            Int       @map("lqm_dias_mora")
  tasaInteresBcb      Decimal   @map("lqm_tasa_interes_bcb") @db.Decimal(7, 4)
  interesesMora       Decimal   @map("lqm_intereses_mora") @db.Decimal(14, 2)
  multaSobreIntereses Decimal   @map("lqm_multa_sobre_intereses") @db.Decimal(14, 2)
  totalLiquidado      Decimal   @map("lqm_total_liquidado") @db.Decimal(14, 2)
  estado              String    @default("CALCULADA") @map("lqm_estado") // CALCULADA | NOTIFICADA | PAGADA | ANULADA
  observaciones       String?   @map("lqm_observaciones")
  usuarioId           Int?      @map("lqm_usuario_id")
  creadoEn            DateTime  @default(now()) @map("lqm_creado_en")

  planillaSalarios PlanillaSalarios @relation(fields: [planillaSalariosId], references: [id])
  notasAviso       NotaAviso[]
  notasCargo       NotaCargo[]

  @@index([planillaSalariosId, estado])
  @@map("liquidaciones_mora")
}

/// Multa del 1 % mensual por presentación tardía de planilla (DS 25714).
model SancionPlanilla {
  id                      Int      @id @default(autoincrement()) @map("spl_id")
  planillaSalariosId      Int      @unique @map("spl_planilla_salarios_id")
  fechaLimitePresentacion DateTime @map("spl_fecha_limite_presentacion") @db.Date
  fechaPresentacion       DateTime @map("spl_fecha_presentacion") @db.Date
  mesesAtraso             Int      @map("spl_meses_atraso")
  montoBase               Decimal  @map("spl_monto_base") @db.Decimal(14, 2)
  montoMulta              Decimal  @map("spl_monto_multa") @db.Decimal(14, 2)
  estado                  String   @default("PENDIENTE") @map("spl_estado")
  observaciones           String?  @map("spl_observaciones")
  creadoEn                DateTime @default(now()) @map("spl_creado_en")

  planillaSalarios PlanillaSalarios @relation(fields: [planillaSalariosId], references: [id])

  @@map("sanciones_planilla")
}

// ── Flujo Coactivo y Convenios de Pago ────────────────────────────────────────

model NotaAviso {
  id                Int              @id @default(autoincrement()) @map("nav_id")
  empresaId         Int              @map("nav_empresa_id")
  liquidacionMoraId Int?             @map("nav_liquidacion_mora_id")
  numeroNota        String           @unique @map("nav_numero_nota")
  fechaEmision      DateTime         @map("nav_fecha_emision") @db.Date
  fechaVencimiento  DateTime         @map("nav_fecha_vencimiento") @db.Date
  montoNotificado   Decimal          @map("nav_monto_notificado") @db.Decimal(14, 2)
  estado            String           @default("EMITIDA") @map("nav_estado")
  periodosDeudores  String?          @map("nav_periodos_deudores")
  observaciones     String?          @map("nav_observaciones")
  usuarioId         Int?             @map("nav_usuario_id")
  creadoEn          DateTime         @default(now()) @map("nav_creado_en")

  empresa         Empresa          @relation(fields: [empresaId], references: [id])
  liquidacionMora LiquidacionMora? @relation(fields: [liquidacionMoraId], references: [id])
  notaCargo       NotaCargo?

  @@index([empresaId, estado])
  @@map("notas_aviso")
}

model NotaCargo {
  id                Int              @id @default(autoincrement()) @map("nca_id")
  empresaId         Int              @map("nca_empresa_id")
  liquidacionMoraId Int?             @map("nca_liquidacion_mora_id")
  notaAvisoId       Int?             @unique @map("nca_nota_aviso_id")
  numeroNota        String           @unique @map("nca_numero_nota")
  fechaEmision      DateTime         @map("nca_fecha_emision") @db.Date
  montoBase         Decimal          @map("nca_monto_base") @db.Decimal(14, 2)
  recargo3Pct       Decimal          @map("nca_recargo_3pct") @db.Decimal(14, 2)
  totalConRecargo   Decimal          @map("nca_total_con_recargo") @db.Decimal(14, 2)
  estado            String           @default("EMITIDA") @map("nca_estado")
  observaciones     String?          @map("nca_observaciones")
  usuarioId         Int?             @map("nca_usuario_id")
  creadoEn          DateTime         @default(now()) @map("nca_creado_en")

  empresa         Empresa          @relation(fields: [empresaId], references: [id])
  liquidacionMora LiquidacionMora? @relation(fields: [liquidacionMoraId], references: [id])
  notaAviso       NotaAviso?       @relation(fields: [notaAvisoId], references: [id])
  informeCoactivo InformeCoactivo?

  @@index([empresaId, estado])
  @@map("notas_cargo")
}

model InformeCoactivo {
  id              Int        @id @default(autoincrement()) @map("ipc_id")
  empresaId       Int        @map("ipc_empresa_id")
  notaCargoId     Int?       @unique @map("ipc_nota_cargo_id")
  numeroInforme   String     @unique @map("ipc_numero_informe")
  fechaEmision    DateTime   @map("ipc_fecha_emision") @db.Date
  montoCoactivo   Decimal    @map("ipc_monto_coactivo") @db.Decimal(14, 2)
  estadoProceso   String     @default("EN_PROCESO") @map("ipc_estado_proceso")
  detallePeriodos String?    @map("ipc_detalle_periodos")
  observaciones   String?    @map("ipc_observaciones")
  abogadoId       Int?       @map("ipc_abogado_id")
  usuarioId       Int?       @map("ipc_usuario_id")
  creadoEn        DateTime   @default(now()) @map("ipc_creado_en")
  actualizadoEn   DateTime   @updatedAt @map("ipc_actualizado_en")

  empresa   Empresa    @relation(fields: [empresaId], references: [id])
  notaCargo NotaCargo? @relation(fields: [notaCargoId], references: [id])

  @@index([empresaId, estadoProceso])
  @@map("informes_coactivos")
}

model ConvenioPago {
  id                      Int             @id @default(autoincrement()) @map("cvp_id")
  empresaId               Int             @map("cvp_empresa_id")
  numeroConvenio          String          @unique @map("cvp_numero_convenio")
  fechaSuscripcion        DateTime        @map("cvp_fecha_suscripcion") @db.Date
  montoTotal              Decimal         @map("cvp_monto_total") @db.Decimal(14, 2)
  cuotaInicial            Decimal         @map("cvp_cuota_inicial") @db.Decimal(14, 2)
  saldoInsoluto           Decimal         @map("cvp_saldo_insoluto") @db.Decimal(14, 2)
  numeroCuotas            Int             @map("cvp_numero_cuotas")
  tasaInteresMensual      Decimal         @default(1.00) @map("cvp_tasa_interes_mensual") @db.Decimal(5, 2)
  estado                  String          @default("VIGENTE") @map("cvp_estado")
  cuotasIncumplidas       Int             @default(0) @map("cvp_cuotas_incumplidas")
  aportesCorreientesAlDia Boolean         @default(true) @map("cvp_aportes_corrientes_al_dia")
  observaciones           String?         @map("cvp_observaciones")
  usuarioId               Int?            @map("cvp_usuario_id")
  creadoEn                DateTime        @default(now()) @map("cvp_creado_en")
  actualizadoEn           DateTime        @updatedAt @map("cvp_actualizado_en")

  empresa Empresa         @relation(fields: [empresaId], references: [id])
  cuotas  CuotaConvenio[]

  @@index([empresaId, estado])
  @@map("convenios_pago")
}

model CuotaConvenio {
  id                Int       @id @default(autoincrement()) @map("cuc_id")
  convenioId        Int       @map("cuc_convenio_id")
  numeroCuota       Int       @map("cuc_numero_cuota")
  fechaVencimiento  DateTime  @map("cuc_fecha_vencimiento") @db.Date
  saldoInicialCuota Decimal   @map("cuc_saldo_inicial_cuota") @db.Decimal(14, 2)
  interesCuota      Decimal   @map("cuc_interes_cuota") @db.Decimal(14, 2)
  capitalCuota      Decimal   @map("cuc_capital_cuota") @db.Decimal(14, 2)
  totalCuota        Decimal   @map("cuc_total_cuota") @db.Decimal(14, 2)
  estado            String    @default("PENDIENTE") @map("cuc_estado")
  fechaPago         DateTime? @map("cuc_fecha_pago") @db.Date
  montoPagado       Decimal?  @map("cuc_monto_pagado") @db.Decimal(14, 2)
  observaciones     String?   @map("cuc_observaciones")

  convenio ConvenioPago @relation(fields: [convenioId], references: [id], onDelete: Cascade)

  @@unique([convenioId, numeroCuota])
  @@index([convenioId, estado])
  @@map("cuotas_convenio")
}

model BloqueoMora {
  id                  Int       @id @default(autoincrement()) @map("blm_id")
  empresaId           Int       @map("blm_empresa_id")
  fechaInicio         DateTime  @map("blm_fecha_inicio") @db.Date
  fechaFin            DateTime? @map("blm_fecha_fin") @db.Date
  estado              String    @default("ACTIVO") @map("blm_estado")
  soloEmergencias     Boolean   @default(true) @map("blm_solo_emergencias")
  motivoBloqueo       String?   @map("blm_motivo_bloqueo")
  motivoLevantamiento String?   @map("blm_motivo_levantamiento")
  usuarioActivaId     Int?      @map("blm_usuario_activa_id")
  usuarioLevantaId    Int?      @map("blm_usuario_levanta_id")
  creadoEn            DateTime  @default(now()) @map("blm_creado_en")
  actualizadoEn       DateTime  @updatedAt @map("blm_actualizado_en")

  empresa Empresa @relation(fields: [empresaId], references: [id])

  @@index([empresaId, estado])
  @@map("bloqueos_mora")
}

model CotizacionUfv {
  id            Int      @id @default(autoincrement()) @map("ufv_id")
  fecha         DateTime @unique @map("ufv_fecha") @db.Date
  valor         Decimal  @map("ufv_valor") @db.Decimal(14, 6)
  fuente        String   @default("BCB") @map("ufv_fuente")
  creadoEn      DateTime @default(now()) @map("ufv_creado_en")
  actualizadoEn DateTime @updatedAt @map("ufv_actualizado_en")

  @@index([fecha])
  @@map("cotizaciones_ufv")
}

// ── Modelos de Gestión Documental y Expedientes de Ventanilla ─────────────────

model DeclaracionGestion {
  id              String   @id @default(uuid())
  envioId         String   @unique
  codigo          String?  @unique
  empresaId       Int
  planillaId      Int?
  periodo         String
  recibidoEn      DateTime
  diaPresentacion String
  fechaLimite     String
  fueraPlazo      Boolean  @default(false)
  estado          String   @default("PENDIENTE")
  revision        Int      @default(0)
  total           Decimal  @db.Decimal(14, 2)
  datos           Json
  pagoVerificado  Json?

  empresa        Empresa               @relation(fields: [empresaId], references: [id], onDelete: Restrict)
  planilla       PlanillaSalarios?     @relation(fields: [planillaId], references: [id], onDelete: Restrict)
  documentos     DocumentoGestion[]
  verificaciones VerificacionGestion[]
  decision       DecisionGestion?
  eventos        EventoGestion[]

  @@index([estado, recibidoEn])
  @@index([estado, fueraPlazo, recibidoEn])
  @@index([empresaId, periodo, recibidoEn])
  @@index([planillaId])
  @@map("gestion_declaraciones")
}

model DocumentoGestion {
  id            String             @id @default(uuid())
  declaracionId String
  tipo          String
  origen        String
  nombre        String
  mime          String
  sha256        String
  contenido     Bytes
  usuarioId     Int?
  creadoEn      DateTime           @default(now())
  declaracion   DeclaracionGestion @relation(fields: [declaracionId], references: [id], onDelete: Restrict)

  @@unique([declaracionId, tipo, sha256])
  @@map("gestion_documentos")
}

model VerificacionGestion {
  faltante       Boolean            @default(false)
  id             String             @id @default(uuid())
  declaracionId  String
  tipo           String
  verificado     Boolean
  inconsistencia Boolean            @default(false)
  observaciones  String
  usuarioId      Int
  funcionario    String
  fecha          DateTime           @default(now())
  declaracion    DeclaracionGestion @relation(fields: [declaracionId], references: [id], onDelete: Restrict)

  @@index([declaracionId, tipo, fecha])
  @@map("gestion_verificaciones")
}

model DecisionGestion {
  id             String             @id @default(uuid())
  declaracionId  String             @unique
  claveOperacion String             @unique
  tipo           String
  usuarioId      Int
  funcionario    String
  fecha          DateTime           @default(now())
  motivo         String
  checklist      Json
  declaracion    DeclaracionGestion @relation(fields: [declaracionId], references: [id], onDelete: Restrict)
  recibo         ReciboGestion?

  @@map("gestion_decisiones")
}

model ReciboGestion {
  id         String          @id @default(uuid())
  decisionId String          @unique
  numero     String          @unique
  fecha      DateTime        @default(now())
  total      Decimal         @db.Decimal(14, 2)
  contenido  Bytes?
  decision   DecisionGestion @relation(fields: [decisionId], references: [id], onDelete: Restrict)

  @@map("gestion_recibos")
}

model EventoGestion {
  id            String              @id @default(uuid())
  declaracionId String?
  usuarioId     Int?
  operacion     String
  resultado     String
  fecha         DateTime            @default(now())
  declaracion   DeclaracionGestion? @relation(fields: [declaracionId], references: [id], onDelete: Restrict)

  @@index([declaracionId, fecha])
  @@map("gestion_eventos")
}

model AccesoPortal {
  empresaId           Int     @id
  numeroPatronal      String  @unique
  passwordHash        String
  debeCambiarPassword Boolean @default(true)
  activo              Boolean @default(true)
  version             Int     @default(1)
  empresa             Empresa @relation(fields: [empresaId], references: [id], onDelete: Restrict)

  @@map("portal_accesos")
}

model SincronizacionPortal {
  empresaId Int    @id
  version   BigInt @default(0)

  @@map("portal_sincronizacion")
}
```

---

## 3. Endpoints Activos y Métodos del Servicio

### 3.1 Endpoints en `backend/src/modules/cotizaciones/cotizaciones.routes.js`

#### A. Rutas Anidadas por Empresa (`/api/empresas/:empresaId/cotizaciones`)
| Método | Endpoint | Auth | Controlador / Acción |
|---|---|---|---|
| `GET` | `/planillas` | JWT | `listarPlanillas` — Lista planillas salariales de la empresa. |
| `GET` | `/planillas/plantilla-ovt` | JWT | `descargarPlantillaOvt` — Descarga plantilla Excel oficial de 24 columnas. |
| `POST` | `/planillas` | JWT | `crearPlanilla` — Registra una nueva planilla y sus líneas salariales. |
| `POST` | `/planillas/pre-recepcion` | JWT | `preRecepcionarPlanilla` — Pre-recepciona una planilla enviada por el empleador. |
| `POST` | `/planillas/:id/aprobar-ventanilla` | JWT | `aprobarPlanillaVentanilla` — Aprueba la planilla tras el cotejo físico. |
| `POST` | `/planillas/importar` | JWT | `importarPlanillaExcel` — Carga y procesa un archivo Excel MinTrabajo. |
| `GET` | `/planillas/:id` | JWT | `obtenerPlanilla` — Devuelve cabecera y detalle de trabajadores. |
| `GET` | `/matriz` | JWT | `obtenerMatriz` — Devuelve el historial anual y semáforo de aportes. |
| `POST` | `/pagos` | JWT | `registrarPago` — Registra un comprobante o depósito bancario. |
| `GET` | `/bloqueo` | JWT | `consultarBloqueo` — Consulta si la empresa tiene restricción médica activa. |
| `POST` | `/bloqueo/levantar` | JWT | `levantarBloqueo` — Desactiva el bloqueo preventivo tras regularización. |
| `POST` | `/bloqueo/activar` | JWT | `activarBloqueo` — Activa manualmente un bloqueo por mora. |
| `GET` | `/bloqueos` | JWT | `listarBloqueosPorEmpresa` — Historial de bloqueos de la empresa. |
| `GET` | `/convenios` | JWT | `listarConveniosPorEmpresa` — Convenios de pago de la empresa. |

#### B. Rutas Generales de Cotizaciones (`/api/cotizaciones`)
| Método | Endpoint | Auth | Controlador / Acción |
|---|---|---|---|
| `POST` | `/calcular-aporte` | JWT | `calcularAporte` — Simula aportes patronales y nivelación SMN. |
| `GET` | `/planillas/seguimiento` | JWT | Consulta consolidada de seguimiento para ventanilla institucional. |
| `POST` | `/planillas/:planillaId/liquidar-mora` | JWT | `liquidarMora` — Calcula actualización UFV, intereses BCB y multa. |
| `GET` | `/planillas/:id/liquidaciones` | JWT | `listarLiquidacionesPorPlanilla` — Historial de liquidaciones por mora. |
| `GET` | `/planillas/buscar-cut/:codigo` | JWT | `buscarPlanillaPorCut` — Búsqueda por Código Único de Trámite o NTC. |
| `GET` | `/planillas` | JWT | `listarPlanillas` — Lista global con paginación y filtros. |
| `GET` | `/planillas/:id` | JWT | `obtenerPlanilla` — Detalle completo de una planilla. |
| `PUT` | `/planillas/:id` | JWT | `actualizarPlanilla` — Modifica datos de una planilla no aprobada. |
| `PATCH`| `/planillas/:id/estado` | JWT | `cambiarEstadoPlanilla` — Transición de estados (`BORRADOR` $\rightarrow$ `APROBADA`). |
| `DELETE`| `/planillas/:id` | JWT | `eliminarPlanilla` — Elimina una planilla en borrador. |
| `GET` | `/matriz` | JWT | `listarMatriz` — Matriz global de aportes de todas las empresas. |
| `POST` | `/ufv/sync` | Libre | `sincronizarUfvManual` — Sincroniza cotizaciones del BCB bajo demanda. |
| `GET` | `/ufv/hoy` | Libre | `consultarUfv` — Consulta la UFV oficial del día actual. |
| `GET` | `/ufv/:fecha` | Libre | `consultarUfv` — Consulta el valor UFV para una fecha específica. |
| `POST` | `/convenios` | JWT | `crearConvenio` — Suscribe un convenio de pago (mín. 30% cuota inicial). |
| `GET` | `/convenios` | JWT | `listarConvenios` — Lista global de convenios pactados. |
| `GET` | `/convenios/:id` | JWT | `obtenerConvenio` — Detalle del convenio y plan de cuotas. |
| `POST` | `/convenios/cuotas/:cuotaId/pagar` | JWT | `pagarCuota` — Registra el pago individual de una cuota de convenio. |
| `GET` | `/notas-aviso` | JWT | `listarNotasAviso` — Lista de primeras notificaciones coactivas. |
| `POST` | `/notas-aviso` | JWT | `crearNotaAviso` — Emite Nota de Aviso (plazo 10 días). |
| `GET` | `/notas-cargo` | JWT | `listarNotasCargo` — Lista de Notas de Cargo con recargo del 3%. |
| `POST` | `/notas-cargo` | JWT | `crearNotaCargo` — Emite Nota de Cargo pre-coactiva. |
| `GET` | `/informes-coactivos` | JWT | `listarInformesCoactivos` — Informes legales para juicio coactivo. |
| `POST` | `/informes-coactivos` | JWT | `crearInformeCoactivo` — Genera inicio formal del proceso coactivo. |
| `GET` | `/sanciones` | JWT | `listarSanciones` — Multas del 1% por planillas fuera de plazo. |

#### C. Ventanilla de Gestión de Planillas (`/api/cotizaciones/gestion-planillas`)
*Montado desde `gestion.routes.js`:*
- `GET /sesion` — Recupera identidad del funcionario y estado de sincronización.
- `GET /declaraciones` — Lista expedientes entrantes con filtros por fecha, estado y mora.
- `GET /buscar?codigo=NTC-...` — Búsqueda instantánea de trámite por código CUT / NTC.
- `GET /:id` — Expediente detallado con documentos adjuntos y datos de nómina.
- `GET /:id/documentos/:archivoId` — Descarga de PDF/Excel presentado en sandbox seguro.
- `POST /:id/verificaciones` — Registro de verificación técnica o cotejo bancario.
- `POST /:id/decision` — Emisión de decisión institucional (`APROBADA` o `RECHAZADA`).
- `POST /:id/recibo` — Emisión y descarga del Recibo Oficial con sello digital.
- `GET /eventos` — Transmisión SSE de eventos en tiempo real hacia la ventanilla.

#### D. Portal Digital del Empleador (`/api/portal-empleador`)
| Método | Endpoint | Auth | Función |
|---|---|---|---|
| `POST` | `/auth` | Libre (Rate limit) | `autenticarEmpleadorPortal` — Login patronal con N° Patronal o NIT y contraseña. |
| `POST` | `/cambiar-password` | JWT Portal | `cambiarPasswordPortal` — Actualización de clave obligatoria o voluntaria. |
| `GET` | `/empresas/:empresaId/periodos-sugeridos` | JWT Portal | `obtenerPeriodosSugeridosPortal` — Sugerencia correlativa y detección de mora. |
| `GET` | `/empresas/:empresaId/autogenerar-planilla`| JWT Portal | `autogenerarPlanillaPortal` — Clona nómina del mes anterior para declaración digital. |
| `POST` | `/empresas/:empresaId/declarar-en-linea` | JWT Portal | `declararPlanillaEnLineaPortal` — Declara planilla digital, calcula SMN y emite CUT. |
| `GET` | `/empresas/:empresaId/plantilla-ovt` | JWT Portal | `descargarPlantillaOvt` — Descarga formato oficial de 24 columnas. |
| `POST` | `/empresas/:empresaId/pre-declarar-excel` | JWT Portal | `preDeclararPlanillaExcelPortal` — Valida y procesa archivo Excel subido. |
| `POST` | `/liquidacion/previsualizar` | JWT Portal | `previsualizarLiquidacionPortal` — Simula liquidación de aportes y mora en vivo. |
| `GET` | `/empresas/:empresaId/mis-declaraciones` | JWT Portal | `listarMisDeclaracionesPortal` — Historial de declaraciones patronales. |
| `GET` | `/tramites/:codigo` | JWT Portal | Consulta de estado de trámite propio por código NTC. |
| `GET` | `/eventos` | JWT Portal | Eventos SSE en tiempo real para el empleador. |

---

### 3.2 Métodos en `backend/src/modules/cotizaciones/cotizaciones.service.js`

1. **Cálculo y Simulación:**
   - `calcularAporte(datos)`: Calcula el 10% patronal sobre salarios brutos de la nómina, separando la subtabla de nivelación SMN (Bs 3.300) para trabajadores a tiempo parcial.
   - `calcularAporteIndividual(linea)`: Evalúa si un trabajador gana menos del SMN y genera la base de cálculo diferenciada.
   - `calcularFechaLimite(gestion, mes)`: Determina el último día hábil del mes siguiente para presentación sin mora.

2. **Planillas de Salarios:**
   - `listarPlanillas(filtros)`: Consulta planillas en base de datos con paginación, rango de fechas y filtros por empresa y estado.
   - `listarPlanillasPorEmpresa(empresaId, filtros)`: Filtra planillas pertenecientes a una empresa específica.
   - `obtenerPlanilla(id)`: Retorna cabecera y todas las líneas salariales (`DetalleAporte`).
   - `crearPlanilla(datos)`: Transacción que registra cabecera, detalles salariales y vincula la matriz de control.
   - `preRecepcionarPlanilla(empresaId, datos)`: Registra la planilla como pre-recepcionada a la espera de validación presencial.
   - `aprobarPlanillaVentanilla(empresaId, id, datos)`: Aprueba definitivamente la planilla, emite el recibo y actualiza la matriz de aportes a `VIGENTE`.
   - `generarPlantillaOvtExcel(gestion, mes)`: Genera un libro Excel (.xlsx) con fórmulas, validaciones y estilos oficiales de 24 columnas.
   - `importarPlanillaExcel(empresaId, gestion, mes, buffer)`: Parsea el archivo subido, valida tipos de datos y crea la planilla con sus detalles.
   - `actualizarPlanilla(id, datos)`: Modifica importes y datos de una planilla antes de su aprobación.
   - `cambiarEstadoPlanilla(id, nuevoEstado)`: Modifica el ciclo de vida de la planilla (`BORRADOR`, `PRESENTADA`, `APROBADA`).
   - `eliminarPlanilla(id)`: Borra lógicamente o físicamente una planilla en estado no aprobado.

3. **Matriz de Control de Aportes:**
   - `obtenerMatriz(empresaId, gestion)`: Devuelve la grilla de 12 meses con estados de aporte, montos adeudados y fechas de vencimiento.
   - `obtenerMatrizPorEmpresa(empresaId)`: Historial multianual de aportes patronales.
   - `listarMatriz(filtros)`: Reporte consolidado de cumplimiento para analistas institucionales.
   - `registrarPago(empresaId, datos)`: Aplica un pago a un período adeudado, cerrando la mora si el monto es exacto.

4. **Liquidación de Mora:**
   - `liquidarMora(planillaId, fechaLiq)`: Aplica la fórmula legal:
     $$\text{Monto Actualizado} = \text{Monto} \times \left(\frac{\text{UFV}_{\text{hoy}}}{\text{UFV}_{\text{vencimiento}}}\right)$$
     $$\text{Interés} = \text{Monto Actualizado} \times \left(\frac{\text{Tasa BCB}}{365}\right) \times \text{Días}$$
     $$\text{Multa} = 10\% \times \text{Interés}$$
   - `previsualizarLiquidacionPortal(empresaId, gestion, mes, totalGanado)`: Calcula de forma reactiva la liquidación de aportes y mora para el asistente del portal.
   - `listarLiquidacionesPorPlanilla(planillaId)`: Historial de cálculos de mora practicados sobre una planilla.

5. **Bloqueo Preventivo en Salud:**
   - `consultarBloqueo(empresaId)`: Verifica si los asegurados de la empresa tienen bloqueadas las fichas médicas en Admisiones.
   - `activarBloqueo(empresaId, motivo)`: Activa la restricción médica (solo se atienden emergencias).
   - `levantarBloqueo(empresaId, motivo)`: Habilita nuevamente la vigencia de derechos de salud tras la regularización.
   - `listarBloqueosPorEmpresa(empresaId)`: Auditoría de activaciones y suspensiones de bloqueos.

6. **Convenios de Pago:**
   - `crearConvenio(datos)`: Suscribe plan de pagos validando cuota inicial $\ge 30\%$, plazo $\le 60$ meses e interés del 1%.
   - `listarConvenios(filtros)`: Lista general de acuerdos de pago.
   - `obtenerConvenio(id)`: Detalle del plan y cronograma de amortización de cuotas.
   - `pagarCuota(cuotaId, monto)`: Amortiza capital e interés de la cuota seleccionada.

7. **Cobranza Coactiva:**
   - `listarNotasAviso(filtros)` / `crearNotaAviso(datos)`: Emite notificación preventiva con plazo perentorio de 10 días.
   - `listarNotasCargo(filtros)` / `crearNotaCargo(datos)`: Emite Nota de Cargo con recargo del 3% por gastos prejudiciales.
   - `listarInformesCoactivos(filtros)` / `crearInformeCoactivo(datos)`: Emite informe técnico-legal para el juzgado coactivo.

8. **Portal del Empleador:**
   - `autenticarEmpleadorPortal(body)`: Valida credenciales contra `portal_accesos`, tolera claves demo institucionales y emite JWT seguro.
   - `cambiarPasswordPortal(body, token)`: Encripta con bcrypt y actualiza la contraseña del empleador, incrementando la versión de sesión.
   - `autogenerarBorradorPlanilla(empresaId, gestion, mes)`: Clona nómina del mes anterior para permitir declaración digital en 1 clic.
   - `declararPlanillaEnLineaPortal(empresaId, datos)`: Guarda la planilla digital, crea el expediente en `gestion_declaraciones` y genera el Código NTC.
   - `preDeclararPlanillaExcelPortal(empresaId, gestion, mes, buffer)`: Valida el Excel subido por el empleador y genera el borrador digital.
   - `buscarPlanillaPorCut(codigo)`: Localiza declaraciones por CUT o Código NTC tanto para el portal como para ventanilla.
   - `listarMisDeclaracionesPortal(empresaId)`: Retorna el historial de declaraciones del empleador autenticado con su estado documental.

---

## 4. Pantallas Implementadas en Angular/Ionic

### 4.1 Portal Digital del Empleador (`/portal-empleador`)
- **Acceso Patronal:**
  - Formulario con campos de Número Patronal CSC (`730-XX-XXXX`) o NIT y Contraseña.
  - Bloque de **Acceso Rápido Demostración (1 Clic)** con botones pre-configurados para *Empresa Minera Nacional S.A.* e *Industrias Textiles Bolivia S.R.L.*
  - Pantalla de actualización obligatoria de contraseña con botón para regresar al login.
- **Tablero Principal Patronal:**
  - Header con datos institucionales de la empresa (Razón Social, NIT, N° Patronal).
  - Hub con accesos a "Nueva Declaración", "Historial de Declaraciones" y "Estado de Cuenta".
- **Asistente de Declaración en 4 Pasos:**
  - **Paso 1 (Período y Nómina):** Diagnóstico automático de períodos con control de correlatividad. Detección de meses pendientes o en mora. Opciones de "Declaración Digital en Línea" o "Subir Planilla Excel MinTrabajo".
  - **Paso 2 (Grilla Salarial y SMN):** Grilla interactiva editable para ajustar haberes básicos y totales ganados. Subtabla reactiva que aplica la regla CSC/ASUSS: aporta el 10% de la diferencia para sueldos menores a Bs 3.300.
  - **Paso 3 (Liquidación FORM-COT-01):** Desglose financiero completo: Total Ganado, Aporte Patronal 10%, Nivelación SMN, Días de mora, Factor UFV, Intereses bancarios BCB y Multa del 10%.
  - **Paso 4 (Confirmación y Emisión CUT):** Confirmación final que emite el Código Único de Trámite en formato `NTC-REGIONAL-AÑO-CORRELATIVO` y pasa la declaración al estado `PRESENTADA`.
- **Vista Post-Confirmación Documental:**
  - Panel de éxito que presenta los 3 botones de descarga directa en PDF para el archivo físico y presentación en la oficina central de la Av. 6 de Agosto:
    1. **Descargar Planilla de Sueldos (PDF)**
    2. **Descargar Liquidación y Planilla Fuera de Plazo (PDF)** *(si hubo retraso)*
    3. **Descargar Formulario Oficial COT-01 (PDF)**
- **Historial de Declaraciones:**
  - Tabla de 9 columnas con visualización del código NTC, tipo de planilla, total aportado, estado y decisión institucional en tiempo real.

### 4.2 Ventanilla de Gestión de Planillas (`/cotizaciones/planillas`)
- **Buscador Universal de Trámites:**
  - Búsqueda en tiempo real por Código de Trámite NTC o Número Patronal.
- **Bandeja de Entrada de Declaraciones:**
  - Tabla con badges de estado (`BORRADOR`, `PENDIENTE`, `PRESENTADA`, `OBSERVADA`, `APROBADA`, `RECHAZADA`).
- **Visor de Expedientes y Verificación Técnica:**
  - Inspección de los documentos digitales generados o subidos por el empleador.
  - Checklist interactivo de verificación (Nómina, COT-01, Liquidación de Mora, Gestora Pública).
- **Cotejo de Boleta de Depósito Bancario:**
  - Formulario de verificación presencial: Banco, N° de Comprobante, Fecha de Pago y Monto Depositado.
  - Aprobación con emisión de **Recibo Oficial con Sello Digital** o emisión de **Boleta Complementaria** en caso de saldo pendiente.

### 4.3 Matriz de Control de Aportes (`/cotizaciones/matriz`)
- Cronograma anual interactivo de 12 meses por empresa.
- Semáforo visual: `AL DÍA / VIGENTE` (Verde), `PRE-LIQUIDADA` (Azul), `EN MORA` (Rojo), `EN CONVENIO` (Amarillo).
- Indicador de días de mora y recargo acumulado en UFVs.

### 4.4 Convenios y Cobranza Coactiva (`/cotizaciones/convenios`)
- Simulador y administrador de convenios de pago (cálculo de cuota inicial del 30%, saldo en hasta 60 cuotas al 1% mensual).
- Tablero de seguimiento de cuotas pagadas y vencidas.
- Registro de notificaciones legales: Notas de Aviso (10 días) y Notas de Cargo (3% recargo judicial).

---

## 5. Historial de Commits Recientes (`git log -n 10 --oneline`)

```
9b0c1c4 fix(portal-empleador): habilitar credenciales demo, sincronizar sesion patronal y anadir acceso rapido en 1 clic
8372850 merge: unificar portal del empleador con gestion de planillas y codigo NTC
780f50f feat: integrar portal y gestion de planillas con sincronizacion segura
c333565 feat(portal-empleador): vista post-confirmacion con descargas PDF por documento
50c1f7e feat(portal-empleador): sugerencia automatica de periodos, correlatividad y estado PRESENTADA
51edcad merge: integrar Portal del Empleador preservando Gestion de Planillas local
a765b4f respaldo: conservar remodelacion local de Gestion de Planillas antes de integrar GitHub
0b6a805 feat(portal-empleador): mostrar menu inicial de opciones tras iniciar sesion
1a4260c feat(portal-empleador): agregar boton Atras en actualizacion de contrasena para volver al login
0e58c1d refactor(matriz): retirar opcion y modal de pago manual en matriz de mora
```

---

## 6. Comandos Operativos para Ejecución y Pruebas

```bash
# Backend (Puerto 3011)
cd backend
npm install
npx prisma migrate deploy
npm start

# Pruebas unitarias y de integración del Backend (33 suites / 402 tests)
npm test

# Frontend Angular (Puerto 4211)
cd ../integra
npm install
npm start

# Pruebas unitarias de Cotizaciones en Frontend
npx ng test --configuration=ci --browsers=ChromeHeadlessCI --include="src/app/features/cotizaciones/**/*.spec.ts"

# Compilación para producción
npm run build
```
