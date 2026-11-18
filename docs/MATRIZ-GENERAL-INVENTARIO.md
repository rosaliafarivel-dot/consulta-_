# Inventario del modelo de datos — Matriz General

Fecha: 18/11/2026. Fuente confirmada: `backend/prisma/schema.prisma` del árbol de trabajo. Este inventario incluye todos los modelos del sistema, sin datos personales, contraseñas ni contenido de registros. Los tipos y restricciones corresponden al esquema, no prueban despliegue remoto.

Motor: PostgreSQL; ORM: Prisma. Modelos declarados: **112**.

Las columnas sin `@map` conservan el nombre del campo Prisma. `?` indica nullable; `[]` relación múltiple. `@id`/`@@id` son PK, `@unique`/`@@unique` son unicidad. Sólo las relaciones con `fields` declaran una FK; una columna llamada usuarioId sin relación no la declara. Los índices implícitos de PK/UNIQUE se añaden por PostgreSQL.

## Catálogo

| Modelo | Tabla física |
|---|---|
| Rol | roles |
| Usuario | usuarios |
| Modulo | modulos |
| ModuloRol | modulo_rol |
| ItemMenu | menus |
| Establecimiento | establecimientos |
| Especialidad | especialidades |
| Consultorio | consultorios |
| Medico | medicos |
| Enfermera | enfermeras |
| Diagnostico | diagnosticos |
| Medicamento | medicamentos |
| Almacen | almacenes |
| Empresa | empresas |
| PlanillaCotizacion | planillas_cotizacion |
| DetallePlanillaCotizacion | detalles_planilla_cotizacion |
| Persona | personas |
| Afiliacion | afiliaciones |
| RelacionFamiliar | relaciones_familiares |
| DocumentoRespaldo | documentos_respaldo |
| Baja | bajas |
| ValidacionIdentidad | validaciones_identidad |
| AuditoriaAfiliacion | auditoria_afiliacion |
| Reserva | reservas |
| Ausencia | ausencias |
| PlanificacionMedica | planificaciones_medicas |
| Interconsulta | interconsultas |
| Prescripcion | prescripciones |
| ItemPrescripcion | prescripcion_items |
| Inventario | inventarios |
| ReaccionAdversa | reacciones_adversas |
| IngresoCabecera | ingresos_cabecera |
| IngresoDetalle | ingresos_detalle |
| RemisionCabecera | remisiones_cabecera |
| RemisionDetalle | remisiones_detalle |
| Cama | camas |
| Quirofano | quirofanos |
| EquipoImagen | equipos_imagen |
| EquipoLab | equipos_lab |
| EstudioLab | estudios_lab |
| CamaUti | camas_uti |
| EquipoUti | equipos_uti |
| MonitoreoUti | monitoreo_uti |
| Cirugia | programacion_quirurgica |
| ChecklistPreop | checklist_preoperatorio |
| PacientePostop | postoperatorio |
| PacienteInternado | pacientes_internados |
| EvolucionMedica | evoluciones_medicas |
| AsignacionDieta | asignaciones_dieta |
| KardexPaciente | kardex_pacientes |
| SolicitudAlta | solicitudes_alta |
| Triaje | triaje |
| PacienteObservacion | pacientes_observacion |
| RecursoEmergencia | recursos_emergencia |
| SolicitudLab | solicitudes_lab |
| Muestra | muestras_lab |
| ResultadoLab | resultados_lab |
| SolicitudImagen | solicitudes_imagen |
| EstudioDicom | estudios_dicom |
| InstanciaDicom | instancias_dicom |
| EventoDicom | eventos_dicom |
| ProgramacionImagen | programacion_imagen |
| InformeImagen | informes_imagen |
| EventoTrazabilidad | eventos_trazabilidad |
| IndicadorAsuss | indicadores_asuss |
| EventoAuditoria | eventos_auditoria |
| ReporteAsuss | reportes_asuss |
| ArchivoAdjunto | archivos_adjuntos |
| Ambulancia | ambulancias |
| ServicioAmbulancia | servicios_ambulancia |
| PersonalAmbulancia | personal_ambulancia |
| AmbulanciaProgramacion | ambulancia_programacion |
| HL7Mensaje | hl7_mensajes |
| ConfiguracionInteroperabilidad | configuracion_interoperabilidad |
| CasoSocial | casos_sociales |
| CasoSocialSeguimiento | caso_social_seguimientos |
| CasoSocialDerivacion | caso_social_derivaciones |
| ConsentimientoAcceso | consentimientos_acceso |
| NotaConsulta | notas_consulta |
| Vacuna | vacunas |
| AplicacionVacuna | aplicaciones_vacuna |
| ConsultaOdontologica | consultas_odontologicas |
| DonanteSangre | donantes_sangre |
| UnidadSangre | unidades_sangre |
| SolicitudTransfusion | solicitudes_transfusion |
| EnfermedadNotificable | enfermedades_notificables |
| NotificacionEpidemiologica | notificaciones_epidemiologicas |
| ConsentimientoProcedimiento | consentimientos_procedimiento |
| FichaGinecologica | fichas_ginecologicas |
| FichaObstetrica | fichas_obstetricas |
| FichaPediatrica | fichas_pediatricas |
| FichaOftalmologica | fichas_oftalmologicas |
| PlanillaSalarios | planillas_salarios |
| DetalleAporte | detalles_aporte |
| MatrizControlAportes | matriz_control_aportes |
| LiquidacionMora | liquidaciones_mora |
| SancionPlanilla | sanciones_planilla |
| NotaAviso | notas_aviso |
| NotaCargo | notas_cargo |
| InformeCoactivo | informes_coactivos |
| ConvenioPago | convenios_pago |
| CuotaConvenio | cuotas_convenio |
| BloqueoMora | bloqueos_mora |
| CotizacionUfv | cotizaciones_ufv |
| DeclaracionGestion | gestion_declaraciones |
| DocumentoGestion | gestion_documentos |
| VerificacionGestion | gestion_verificaciones |
| DecisionGestion | gestion_decisiones |
| ReciboGestion | gestion_recibos |
| EventoGestion | gestion_eventos |
| AccesoPortal | portal_accesos |
| SincronizacionPortal | portal_sincronizacion |

## Rol → roles

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rls_id | `Int     @id @default(autoincrement()) @map("rls_id")` |
| nombre | rls_nombre | `String  @map("rls_nombre")` |
| codigo | rls_codigo | `String  @unique @map("rls_codigo")` |
| descripcion | rls_descripcion | `String? @map("rls_descripcion")` |
| estado | rls_estado | `String  @default("activo") @map("rls_estado")` |

Relaciones confirmadas:

```prisma
usuarios    Usuario[]
moduloRoles ModuloRol[]
```

## Usuario → usuarios

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | srs_id | `Int      @id @default(autoincrement()) @map("srs_id")` |
| nombre | srs_nombre | `String   @map("srs_nombre")` |
| apellido | srs_apellido | `String   @map("srs_apellido")` |
| email | srs_email | `String   @unique @map("srs_email")` |
| usuario | srs_usuario | `String   @unique @map("srs_usuario")` |
| passwordHash | srs_password_hash | `String   @map("srs_password_hash")` |
| rolId | srs_rol_id | `Int      @map("srs_rol_id")` |
| establecimientoId | srs_establecimiento_id | `Int?     @map("srs_establecimiento_id")` |
| estado | srs_estado | `String   @default("activo") @map("srs_estado")` |
| creadoEn | srs_creado_en | `DateTime @default(now()) @map("srs_creado_en")` |

Relaciones confirmadas:

```prisma
rol Rol @relation(fields: [rolId], references: [id])
```

## Modulo → modulos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | mdl_id | `Int     @id @default(autoincrement()) @map("mdl_id")` |
| nombre | mdl_nombre | `String  @map("mdl_nombre")` |
| descripcion | mdl_descripcion | `String? @map("mdl_descripcion")` |
| icono | mdl_icono | `String? @map("mdl_icono")` |
| ruta | mdl_ruta | `String  @map("mdl_ruta")` |
| orden | mdl_orden | `Int     @default(0) @map("mdl_orden")` |
| color | mdl_color | `String? @map("mdl_color")` |
| grupo | mdl_grupo | `String? @map("mdl_grupo")` |
| activo | mdl_activo | `Boolean @default(true) @map("mdl_activo")` |

Relaciones confirmadas:

```prisma
menus       ItemMenu[]
moduloRoles ModuloRol[]
```

## ModuloRol → modulo_rol

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| moduloId | mdl_id | `Int @map("mdl_id")` |
| rolId | rls_id | `Int @map("rls_id")` |

Relaciones confirmadas:

```prisma
modulo Modulo @relation(fields: [moduloId], references: [id], onDelete: Cascade)
rol    Rol    @relation(fields: [rolId], references: [id], onDelete: Cascade)
```

Claves compuestas e índices explícitos:

```prisma
@@id([moduloId, rolId])
```

## ItemMenu → menus

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | mns_id | `Int     @id @default(autoincrement()) @map("mns_id")` |
| moduloId | mns_modulo_id | `Int     @map("mns_modulo_id")` |
| nombre | mns_nombre | `String  @map("mns_nombre")` |
| icono | mns_icono | `String? @map("mns_icono")` |
| ruta | mns_ruta | `String  @map("mns_ruta")` |
| padreId | mns_padre_id | `Int?    @map("mns_padre_id")` |
| orden | mns_orden | `Int     @default(0) @map("mns_orden")` |
| activo | mns_activo | `Boolean @default(true) @map("mns_activo")` |
| grupo | mns_grupo | `String? @map("mns_grupo")` |

Relaciones confirmadas:

```prisma
modulo Modulo @relation(fields: [moduloId], references: [id], onDelete: Cascade)
```

## Establecimiento → establecimientos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | stb_id | `Int    @id @default(autoincrement()) @map("stb_id")` |
| nombre | stb_nombre | `String @map("stb_nombre")` |
| tipo | stb_tipo | `String @map("stb_tipo")` |
| departamento | stb_departamento | `String @map("stb_departamento")` |
| ciudad | stb_ciudad | `String @map("stb_ciudad")` |
| direccion | stb_direccion | `String @map("stb_direccion")` |
| telefono | stb_telefono | `String @map("stb_telefono")` |
| nivel | stb_nivel | `String @map("stb_nivel")` |
| enteGestor | stb_ente_gestor | `String @map("stb_ente_gestor")` |
| estado | stb_estado | `String @default("activo") @map("stb_estado")` |
| adminUsuarioId | stb_admin_usuario_id | `Int?   @map("stb_admin_usuario_id")` |

Relaciones confirmadas:

```prisma
consultorios       Consultorio[]
medicos            Medico[]
enfermeras         Enfermera[]
reservas           Reserva[]
ambulancias        Ambulancia[]
personalAmbulancia PersonalAmbulancia[]
casosSociales      CasoSocial[]
planificaciones    PlanificacionMedica[]
```

## Especialidad → especialidades

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | spc_id | `Int     @id @default(autoincrement()) @map("spc_id")` |
| nombre | spc_nombre | `String  @map("spc_nombre")` |
| codigo | spc_codigo | `String? @unique @map("spc_codigo")` |
| descripcion | spc_descripcion | `String  @map("spc_descripcion")` |
| duracionConsulta | spc_duracion_consulta | `Int     @map("spc_duracion_consulta")` |
| fichasVirtuales | spc_fichas_virtuales | `Int     @map("spc_fichas_virtuales")` |
| fichasPresenciales | spc_fichas_presenciales | `Int     @map("spc_fichas_presenciales")` |
| activa | spc_activa | `Boolean @default(true) @map("spc_activa")` |

Relaciones confirmadas:

```prisma
consultorios    Consultorio[]
medicos         Medico[]
reservas        Reserva[]
interconsultas  Interconsulta[]
planificaciones PlanificacionMedica[]
```

## Consultorio → consultorios

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cns_id | `Int     @id @default(autoincrement()) @map("cns_id")` |
| nombre | cns_nombre | `String  @map("cns_nombre")` |
| establecimientoId | cns_establecimiento_id | `Int     @map("cns_establecimiento_id")` |
| especialidadId | cns_especialidad_id | `Int     @map("cns_especialidad_id")` |
| piso | cns_piso | `Int     @map("cns_piso")` |
| numero | cns_numero | `String  @map("cns_numero")` |
| activo | cns_activo | `Boolean @default(true) @map("cns_activo")` |

Relaciones confirmadas:

```prisma
establecimiento Establecimiento       @relation(fields: [establecimientoId], references: [id])
especialidad    Especialidad          @relation(fields: [especialidadId], references: [id])
reservas        Reserva[]
planificaciones PlanificacionMedica[]
```

## Medico → medicos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | mdc_id | `Int    @id @default(autoincrement()) @map("mdc_id")` |
| ci | mdc_ci | `String @map("mdc_ci")` |
| nombre | mdc_nombre | `String @map("mdc_nombre")` |
| apellidoPaterno | mdc_apellido_paterno | `String @map("mdc_apellido_paterno")` |
| apellidoMaterno | mdc_apellido_materno | `String @map("mdc_apellido_materno")` |
| registroProfesional | mdc_registro_profesional | `String @map("mdc_registro_profesional")` |
| especialidadId | mdc_especialidad_id | `Int    @map("mdc_especialidad_id")` |
| establecimientoId | mdc_establecimiento_id | `Int    @map("mdc_establecimiento_id")` |
| telefono | mdc_telefono | `String @map("mdc_telefono")` |
| email | mdc_email | `String @map("mdc_email")` |
| usuarioId | mdc_usuario_id | `Int?   @map("mdc_usuario_id")` |
| estado | mdc_estado | `String @default("activo") @map("mdc_estado")` |
| costoHora | mdc_costo_hora | `Float? @map("mdc_costo_hora")` |

Relaciones confirmadas:

```prisma
especialidad                  Especialidad                  @relation(fields: [especialidadId], references: [id])
establecimiento               Establecimiento               @relation(fields: [establecimientoId], references: [id])
reservas                      Reserva[]
ausencias                     Ausencia[]
interconsultas                Interconsulta[]
solicitudesLab                SolicitudLab[]
resultadosLab                 ResultadoLab[]
solicitudesImagen             SolicitudImagen[]
cirugias                      Cirugia[]
pacientesPostop               PacientePostop[]
consultasOdontologicas        ConsultaOdontologica[]
solicitudesTransfusion        SolicitudTransfusion[]
notificacionesEpidemiologicas NotificacionEpidemiologica[]
consentimientosProcedimiento  ConsentimientoProcedimiento[]
planificaciones               PlanificacionMedica[]
```

## Enfermera → enfermeras

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | enf_id | `Int    @id @default(autoincrement()) @map("enf_id")` |
| ci | enf_ci | `String @map("enf_ci")` |
| nombre | enf_nombre | `String @map("enf_nombre")` |
| apellidoPaterno | enf_apellido_paterno | `String @map("enf_apellido_paterno")` |
| apellidoMaterno | enf_apellido_materno | `String @map("enf_apellido_materno")` |
| registroProfesional | enf_registro_profesional | `String @map("enf_registro_profesional")` |
| area | enf_area | `String @map("enf_area")` |
| establecimientoId | enf_establecimiento_id | `Int    @map("enf_establecimiento_id")` |
| telefono | enf_telefono | `String @map("enf_telefono")` |
| email | enf_email | `String @map("enf_email")` |
| usuarioId | enf_usuario_id | `Int?   @map("enf_usuario_id")` |
| estado | enf_estado | `String @default("activo") @map("enf_estado")` |

Relaciones confirmadas:

```prisma
establecimiento Establecimiento @relation(fields: [establecimientoId], references: [id])
```

## Diagnostico → diagnosticos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | dgn_id | `Int     @id @default(autoincrement()) @map("dgn_id")` |
| codigoCie10 | dgn_codigo_cie10 | `String  @map("dgn_codigo_cie10")` |
| nombre | dgn_nombre | `String  @map("dgn_nombre")` |
| categoria | dgn_categoria | `String  @map("dgn_categoria")` |
| activo | dgn_activo | `Boolean @default(true) @map("dgn_activo")` |

Relaciones confirmadas:

```prisma
prescripciones Prescripcion[]
```

## Medicamento → medicamentos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | mdm_id | `Int    @id @default(autoincrement()) @map("mdm_id")` |
| codigo | mdm_codigo | `String @unique @map("mdm_codigo")` |
| nombreComercial | mdm_nombre_comercial | `String @map("mdm_nombre_comercial")` |
| principioActivo | mdm_principio_activo | `String @map("mdm_principio_activo")` |
| concentracion | mdm_concentracion | `String @map("mdm_concentracion")` |
| formaFarmaceutica | mdm_forma_farmaceutica | `String @map("mdm_forma_farmaceutica")` |
| viaAdministracion | mdm_via_administracion | `String @map("mdm_via_administracion")` |
| grupoTerapeutico | mdm_grupo_terapeutico | `String @map("mdm_grupo_terapeutico")` |
| estado | mdm_estado | `String @default("activo") @map("mdm_estado")` |

Relaciones confirmadas:

```prisma
itemsPrescripcion  ItemPrescripcion[]
inventarios        Inventario[]
reaccionesAdversas ReaccionAdversa[]
ingresosDetalle    IngresoDetalle[]
remisionesDetalle  RemisionDetalle[]
```

## Almacen → almacenes

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | alm_id | `Int     @id @default(autoincrement()) @map("alm_id")` |
| codigo | alm_codigo | `String  @unique @map("alm_codigo")` |
| nombre | alm_nombre | `String  @map("alm_nombre")` |
| ubicacion | alm_ubicacion | `String  @map("alm_ubicacion")` |
| tipo | alm_tipo | `String  @map("alm_tipo")` |
| activo | alm_activo | `Boolean @default(true) @map("alm_activo")` |

Relaciones confirmadas:

```prisma
ingresosCabecera    IngresoCabecera[]
remisionesCabecera  RemisionCabecera[] @relation("RemisionAlmacenOrigen")
remisionesRecibidas RemisionCabecera[] @relation("RemisionFarmaciaDestino")
```

## Empresa → empresas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | mpr_id | `Int      @id @default(autoincrement()) @map("mpr_id")` |
| razonSocial | mpr_razon_social | `String   @map("mpr_razon_social")` |
| nit | mpr_nit | `String   @unique @map("mpr_nit")` |
| tipoEmpleador | mpr_tipo_empleador | `String   @default("PRIVADO") @map("mpr_tipo_empleador")` |
| direccion | mpr_direccion | `String   @map("mpr_direccion")` |
| telefono | mpr_telefono | `String   @map("mpr_telefono")` |
| sector | mpr_sector | `String   @map("mpr_sector")` |
| estado | mpr_estado | `String   @default("activo") @map("mpr_estado")` |
| fechaAfiliacion | mpr_fecha_afiliacion | `DateTime @map("mpr_fecha_afiliacion")` |
| nroResolucionAsuss | mpr_nro_resolucion_asuss | `String?   @map("mpr_nro_resolucion_asuss")` |
| fechaEmisionLicencia | mpr_fecha_emision_licencia | `DateTime? @map("mpr_fecha_emision_licencia") @db.Date` |
| representanteLegal | mpr_representante_legal | `String?   @map("mpr_representante_legal")` |

Relaciones confirmadas:

```prisma
afiliaciones         Afiliacion[]
planillas            PlanillaCotizacion[]
bajas                Baja[]
planillasSalarios    PlanillaSalarios[]
matrizAportes        MatrizControlAportes[]
notasAviso           NotaAviso[]
notasCargo           NotaCargo[]
informesCoactivos    InformeCoactivo[]
conveniosPago        ConvenioPago[]
bloqueosMore         BloqueoMora[]
declaracionesGestion DeclaracionGestion[]
accesoPortal AccesoPortal?
```

## PlanillaCotizacion → planillas_cotizacion

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | plc_id | `Int      @id @default(autoincrement()) @map("plc_id")` |
| empresaId | plc_empresa_id | `Int      @map("plc_empresa_id")` |
| periodoGestion | plc_periodo_gestion | `Int      @map("plc_periodo_gestion")` |
| periodoMes | plc_periodo_mes | `Int      @map("plc_periodo_mes")` |
| fechaRegistro | plc_fecha_registro | `DateTime @map("plc_fecha_registro") @db.Date` |
| numeroEmpleados | plc_numero_empleados | `Int      @map("plc_numero_empleados")` |
| creadoEn | plc_creado_en | `DateTime @default(now()) @map("plc_creado_en")` |

Relaciones confirmadas:

```prisma
empresa  Empresa                     @relation(fields: [empresaId], references: [id])
detalles DetallePlanillaCotizacion[]
```

Claves compuestas e índices explícitos:

```prisma
@@unique([empresaId, periodoGestion, periodoMes])
@@index([empresaId])
```

## DetallePlanillaCotizacion → detalles_planilla_cotizacion

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | dpc_id | `Int     @id @default(autoincrement()) @map("dpc_id")` |
| planillaId | dpc_planilla_id | `Int     @map("dpc_planilla_id")` |
| tipoAsegurado | dpc_tipo_asegurado | `String  @map("dpc_tipo_asegurado")` |
| cantidadTitulares | dpc_cantidad_titulares | `Int     @default(0) @map("dpc_cantidad_titulares")` |
| cantidadBeneficiarios | dpc_cantidad_beneficiarios | `Int     @default(0) @map("dpc_cantidad_beneficiarios")` |
| montoTitulares | dpc_monto_titulares | `Decimal @default(0) @map("dpc_monto_titulares") @db.Decimal(14, 2)` |
| montoBeneficiarios | dpc_monto_beneficiarios | `Decimal @default(0) @map("dpc_monto_beneficiarios") @db.Decimal(14, 2)` |

Relaciones confirmadas:

```prisma
planilla PlanillaCotizacion @relation(fields: [planillaId], references: [id], onDelete: Cascade)
```

Claves compuestas e índices explícitos:

```prisma
@@unique([planillaId, tipoAsegurado])
```

## Persona → personas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | per_id | `Int       @id @default(autoincrement()) @map("per_id")` |
| tipoDocumento | per_tipo_documento | `String    @default("CI") @map("per_tipo_documento")` |
| numeroDocumento | per_numero_documento | `String?   @map("per_numero_documento")` |
| complemento | per_complemento | `String?   @map("per_complemento")` |
| lugarExpedicion | per_lugar_expedicion | `String?   @map("per_lugar_expedicion")` |
| nombres | per_nombres | `String    @map("per_nombres")` |
| primerApellido | per_primer_apellido | `String    @map("per_primer_apellido")` |
| segundoApellido | per_segundo_apellido | `String?   @map("per_segundo_apellido")` |
| fechaNacimiento | per_fecha_nacimiento | `DateTime  @map("per_fecha_nacimiento") @db.Date` |
| sexo | per_sexo | `String    @map("per_sexo")` |
| nacionalidad | per_nacionalidad | `String?   @map("per_nacionalidad")` |
| estadoCivil | per_estado_civil | `String?   @map("per_estado_civil")` |
| matricula | per_matricula | `String?   @unique @map("per_matricula")` |
| fechaDefuncion | per_fecha_defuncion | `DateTime? @map("per_fecha_defuncion") @db.Date` |
| telefono | per_telefono | `String? @map("per_telefono")` |
| telefonoMovil | per_telefono_movil | `String? @map("per_telefono_movil")` |
| direccion | per_direccion | `String? @map("per_direccion")` |
| grupoSanguineo | per_grupo_sanguineo | `String? @map("per_grupo_sanguineo")` |
| estadoIdentidad | per_estado_identidad | `String   @default("PENDIENTE") @map("per_estado_identidad")` |
| creadoEn | per_creado_en | `DateTime @default(now()) @map("per_creado_en")` |
| actualizadoEn | per_actualizado_en | `DateTime @updatedAt @map("per_actualizado_en")` |

Relaciones confirmadas:

```prisma
afiliaciones             Afiliacion[]
relacionesComoTitular    RelacionFamiliar[]            @relation("RelacionTitular")
relacionComoBeneficiario RelacionFamiliar[]            @relation("RelacionBeneficiario")
validaciones             ValidacionIdentidad[]
bajas                    Baja[]
documentos               DocumentoRespaldo[]
reservas                 Reserva[]
interconsultas           Interconsulta[]
prescripciones           Prescripcion[]
casosSociales            CasoSocial[]
consentimientos          ConsentimientoAcceso[]
notasConsulta            NotaConsulta[]
evoluciones              EvolucionMedica[]
solicitudesAlta          SolicitudAlta[]
aplicacionesVacuna       AplicacionVacuna[]
consultasOdontologicas   ConsultaOdontologica[]
fichasGinecologicas      FichaGinecologica[]
fichasObstetricas        FichaObstetrica[]
fichasPediatricas        FichaPediatrica[]
fichasOftalmologicas     FichaOftalmologica[]
solicitudesTransfusion   SolicitudTransfusion[]
notificacionesEpi        NotificacionEpidemiologica[]
consentimientosProc      ConsentimientoProcedimiento[]
```

Claves compuestas e índices explícitos:

```prisma
@@unique([tipoDocumento, numeroDocumento, complemento])
@@index([primerApellido, nombres])
```

## Afiliacion → afiliaciones

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | afl_id | `Int       @id @default(autoincrement()) @map("afl_id")` |
| personaId | afl_persona_id | `Int       @map("afl_persona_id")` |
| enteGestor | afl_ente_gestor | `String    @map("afl_ente_gestor")` |
| empleadorId | afl_empleador_id | `Int?      @map("afl_empleador_id")` |
| condicion | afl_condicion | `String    @map("afl_condicion")` |
| condicionDetalle | afl_condicion_detalle | `String? @map("afl_condicion_detalle")` |
| numeroPatronal | afl_numero_patronal | `String?   @map("afl_numero_patronal")` |
| totalGanado | afl_total_ganado | `Decimal?  @map("afl_total_ganado") @db.Decimal(14, 2)` |
| cargo | afl_cargo | `String?   @map("afl_cargo")` |
| regional | afl_regional | `String?   @map("afl_regional")` |
| fechaInicio | afl_fecha_inicio | `DateTime  @map("afl_fecha_inicio") @db.Date` |
| fechaFin | afl_fecha_fin | `DateTime? @map("afl_fecha_fin") @db.Date` |
| estado | afl_estado | `String    @default("PENDIENTE") @map("afl_estado")` |
| cesantiaHasta | afl_cesantia_hasta | `DateTime? @map("afl_cesantia_hasta") @db.Date` |
| motivo | afl_motivo | `String?   @map("afl_motivo")` |
| creadoEn | afl_creado_en | `DateTime  @default(now()) @map("afl_creado_en")` |

Relaciones confirmadas:

```prisma
persona   Persona  @relation(fields: [personaId], references: [id])
empleador Empresa? @relation(fields: [empleadorId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([personaId, fechaFin])
```

## RelacionFamiliar → relaciones_familiares

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rlf_id | `Int       @id @default(autoincrement()) @map("rlf_id")` |
| titularPersonaId | rlf_titular_persona_id | `Int       @map("rlf_titular_persona_id")` |
| beneficiarioPersonaId | rlf_beneficiario_persona_id | `Int       @map("rlf_beneficiario_persona_id")` |
| parentesco | rlf_parentesco | `String    @map("rlf_parentesco")` |
| fechaInicio | rlf_fecha_inicio | `DateTime  @map("rlf_fecha_inicio") @db.Date` |
| fechaFin | rlf_fecha_fin | `DateTime? @map("rlf_fecha_fin") @db.Date` |
| estado | rlf_estado | `String    @default("PENDIENTE") @map("rlf_estado")` |
| documentoRespaldoId | rlf_documento_respaldo_id | `Int?      @map("rlf_documento_respaldo_id")` |
| prorrogaEstudiosHasta | rlf_prorroga_estudios_hasta | `DateTime? @map("rlf_prorroga_estudios_hasta") @db.Date` |
| observacion | rlf_observacion | `String?   @map("rlf_observacion")` |
| creadoEn | rlf_creado_en | `DateTime  @default(now()) @map("rlf_creado_en")` |

Relaciones confirmadas:

```prisma
titular           Persona            @relation("RelacionTitular", fields: [titularPersonaId], references: [id])
beneficiario      Persona            @relation("RelacionBeneficiario", fields: [beneficiarioPersonaId], references: [id])
documentoRespaldo DocumentoRespaldo? @relation(fields: [documentoRespaldoId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([titularPersonaId, fechaFin])
@@index([beneficiarioPersonaId, fechaFin])
```

## DocumentoRespaldo → documentos_respaldo

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | dcr_id | `Int       @id @default(autoincrement()) @map("dcr_id")` |
| personaId | dcr_persona_id | `Int?      @map("dcr_persona_id")` |
| tipoDocumento | dcr_tipo_documento | `String    @map("dcr_tipo_documento")` |
| numeroDocumento | dcr_numero_documento | `String?   @map("dcr_numero_documento")` |
| fechaEmision | dcr_fecha_emision | `DateTime? @map("dcr_fecha_emision") @db.Date` |
| entidadEmisora | dcr_entidad_emisora | `String?   @map("dcr_entidad_emisora")` |
| estadoValidacion | dcr_estado_validacion | `String    @default("PENDIENTE") @map("dcr_estado_validacion")` |
| observacion | dcr_observacion | `String?   @map("dcr_observacion")` |
| usuarioRegistro | dcr_usuario_registro | `Int?      @map("dcr_usuario_registro")` |
| fechaRegistro | dcr_fecha_registro | `DateTime  @default(now()) @map("dcr_fecha_registro")` |
| bajaId | dcr_baja_id | `Int?      @map("dcr_baja_id")` |

Relaciones confirmadas:

```prisma
persona    Persona?           @relation(fields: [personaId], references: [id])
baja       Baja?              @relation(fields: [bajaId], references: [id], onDelete: Cascade)
relaciones RelacionFamiliar[]
```

Claves compuestas e índices explícitos:

```prisma
@@index([bajaId])
```

## Baja → bajas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | baj_id | `Int      @id @default(autoincrement()) @map("baj_id")` |
| personaId | baj_persona_id | `Int      @map("baj_persona_id")` |
| tipo | baj_tipo | `String   @map("baj_tipo")` |
| causal | baj_causal | `String   @map("baj_causal")` |
| causalDetalle | baj_causal_detalle | `String?  @map("baj_causal_detalle")` |
| fechaHechoGenerador | baj_fecha_hecho_generador | `DateTime @map("baj_fecha_hecho_generador") @db.Date` |
| fechaPresentacion | baj_fecha_presentacion | `DateTime @map("baj_fecha_presentacion") @db.Date` |
| empresaId | baj_empresa_id | `Int?     @map("baj_empresa_id")` |
| afiliacionId | baj_afiliacion_id | `Int?     @map("baj_afiliacion_id")` |
| relacionId | baj_relacion_id | `Int?     @map("baj_relacion_id")` |
| mesesCotizados | baj_meses_cotizados | `Int?     @map("baj_meses_cotizados")` |
| cesantiaHasta | baj_cesantia_hasta | `DateTime? @map("baj_cesantia_hasta") @db.Date` |
| bajaOrigenId | baj_baja_origen_id | `Int?     @map("baj_baja_origen_id")` |
| estado | baj_estado | `String   @default("REGISTRADA") @map("baj_estado")` |
| observacion | baj_observacion | `String?  @map("baj_observacion")` |
| usuarioId | baj_usuario_id | `Int?     @map("baj_usuario_id")` |
| creadoEn | baj_creado_en | `DateTime @default(now()) @map("baj_creado_en")` |

Relaciones confirmadas:

```prisma
persona     Persona             @relation(fields: [personaId], references: [id])
empresa     Empresa?            @relation(fields: [empresaId], references: [id])
bajaOrigen  Baja?               @relation("BajaArrastre", fields: [bajaOrigenId], references: [id])
arrastradas Baja[]              @relation("BajaArrastre")
documentos  DocumentoRespaldo[]
```

Claves compuestas e índices explícitos:

```prisma
@@index([personaId])
@@index([estado, fechaPresentacion])
```

## ValidacionIdentidad → validaciones_identidad

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | vld_id | `Int      @id @default(autoincrement()) @map("vld_id")` |
| personaId | vld_persona_id | `Int      @map("vld_persona_id")` |
| fuente | vld_fuente | `String   @map("vld_fuente")` |
| resultado | vld_resultado | `String   @map("vld_resultado")` |
| estadoResultante | vld_estado_resultante | `String   @map("vld_estado_resultante")` |
| camposObservados | vld_campos_observados | `Json?    @map("vld_campos_observados")` |
| respuestaCruda | vld_respuesta_cruda | `Json?    @map("vld_respuesta_cruda")` |
| mensaje | vld_mensaje | `String?  @map("vld_mensaje")` |
| usuarioId | vld_usuario_id | `Int?     @map("vld_usuario_id")` |
| fechaConsulta | vld_fecha_consulta | `DateTime @default(now()) @map("vld_fecha_consulta")` |

Relaciones confirmadas:

```prisma
persona Persona @relation(fields: [personaId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([personaId, fechaConsulta])
```

## AuditoriaAfiliacion → auditoria_afiliacion

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | ada_id | `Int      @id @default(autoincrement()) @map("ada_id")` |
| fechaHora | ada_fecha_hora | `DateTime @default(now()) @map("ada_fecha_hora")` |
| usuarioId | ada_usuario_id | `Int?     @map("ada_usuario_id")` |
| usuario | ada_usuario | `String   @map("ada_usuario")` |
| operacion | ada_operacion | `String   @map("ada_operacion")` |
| entidad | ada_entidad | `String   @map("ada_entidad")` |
| entidadId | ada_entidad_id | `Int      @map("ada_entidad_id")` |
| campo | ada_campo | `String?  @map("ada_campo")` |
| valorAnterior | ada_valor_anterior | `String?  @map("ada_valor_anterior")` |
| valorNuevo | ada_valor_nuevo | `String?  @map("ada_valor_nuevo")` |
| motivo | ada_motivo | `String?  @map("ada_motivo")` |
| documentoRespaldoId | ada_documento_respaldo_id | `Int?     @map("ada_documento_respaldo_id")` |

Claves compuestas e índices explícitos:

```prisma
@@index([entidad, entidadId])
```

## Reserva → reservas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rsr_id | `Int      @id @default(autoincrement()) @map("rsr_id")` |
| personaId | rsr_persona_id | `Int      @map("rsr_persona_id")` |
| medicoId | rsr_medico_id | `Int      @map("rsr_medico_id")` |
| consultorioId | rsr_consultorio_id | `Int      @map("rsr_consultorio_id")` |
| especialidadId | rsr_especialidad_id | `Int      @map("rsr_especialidad_id")` |
| establecimientoId | rsr_establecimiento_id | `Int      @map("rsr_establecimiento_id")` |
| planificacionId | rsr_planificacion_id | `Int?     @map("rsr_planificacion_id")` |
| modalidad | rsr_modalidad | `String   @default("presencial") @map("rsr_modalidad")` |
| fecha | rsr_fecha | `DateTime @map("rsr_fecha") @db.Date` |
| hora | rsr_hora | `String   @map("rsr_hora")` |
| turno | rsr_turno | `String   @map("rsr_turno")` |
| estado | rsr_estado | `String   @default("pendiente") @map("rsr_estado")` |
| canal | rsr_canal | `String   @map("rsr_canal")` |
| observaciones | rsr_observaciones | `String   @default("") @map("rsr_observaciones")` |
| creadoEn | rsr_creado_en | `DateTime @default(now()) @map("rsr_creado_en")` |
| motivoInasistencia | rsr_motivo_inasistencia | `String?  @map("rsr_motivo_inasistencia")` |
| motivoNoAsignada | rsr_motivo_no_asignada | `String?  @map("rsr_motivo_no_asignada")` |

Relaciones confirmadas:

```prisma
persona                Persona                @relation(fields: [personaId], references: [id])
medico                 Medico                 @relation(fields: [medicoId], references: [id])
consultasOdontologicas ConsultaOdontologica[]
fichasGinecologicas    FichaGinecologica[]
fichasObstetricas      FichaObstetrica[]
fichasPediatricas      FichaPediatrica[]
fichasOftalmologicas   FichaOftalmologica[]
consultorio            Consultorio            @relation(fields: [consultorioId], references: [id])
especialidad           Especialidad           @relation(fields: [especialidadId], references: [id])
establecimiento        Establecimiento        @relation(fields: [establecimientoId], references: [id])
planificacion          PlanificacionMedica?   @relation(fields: [planificacionId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@unique([medicoId, fecha, hora])
```

## Ausencia → ausencias

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | aus_id | `Int      @id @default(autoincrement()) @map("aus_id")` |
| medicoId | aus_medico_id | `Int      @map("aus_medico_id")` |
| fechaDesde | aus_fecha_desde | `DateTime @map("aus_fecha_desde") @db.Date` |
| fechaHasta | aus_fecha_hasta | `DateTime @map("aus_fecha_hasta") @db.Date` |
| tipo | aus_tipo | `String   @map("aus_tipo")` |
| motivo | aus_motivo | `String   @map("aus_motivo")` |

Relaciones confirmadas:

```prisma
medico Medico @relation(fields: [medicoId], references: [id])
```

## PlanificacionMedica → planificaciones_medicas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | pln_id | `Int      @id @default(autoincrement()) @map("pln_id")` |
| establecimientoId | pln_establecimiento_id | `Int      @map("pln_establecimiento_id")` |
| especialidadId | pln_especialidad_id | `Int      @map("pln_especialidad_id")` |
| consultorioId | pln_consultorio_id | `Int      @map("pln_consultorio_id")` |
| medicoId | pln_medico_id | `Int      @map("pln_medico_id")` |
| fecha | pln_fecha | `DateTime @map("pln_fecha") @db.Date` |
| horaInicio | pln_hora_inicio | `String   @map("pln_hora_inicio")` |
| horaFin | pln_hora_fin | `String   @map("pln_hora_fin")` |
| duracionCitaMinutos | pln_duracion_cita_minutos | `Int      @map("pln_duracion_cita_minutos")` |
| cuposPresenciales | pln_cupos_presenciales | `Int      @map("pln_cupos_presenciales")` |
| cuposPresencialesOcupados | pln_cupos_presenciales_ocupados | `Int      @default(0) @map("pln_cupos_presenciales_ocupados")` |
| cuposVirtuales | pln_cupos_virtuales | `Int      @map("pln_cupos_virtuales")` |
| cuposVirtualesOcupados | pln_cupos_virtuales_ocupados | `Int      @default(0) @map("pln_cupos_virtuales_ocupados")` |
| estado | pln_estado | `String   @default("activo") @map("pln_estado")` |
| creadoEn | pln_creado_en | `DateTime @default(now()) @map("pln_creado_en")` |

Relaciones confirmadas:

```prisma
establecimiento Establecimiento @relation(fields: [establecimientoId], references: [id])
especialidad    Especialidad    @relation(fields: [especialidadId], references: [id])
consultorio     Consultorio     @relation(fields: [consultorioId], references: [id])
medico          Medico          @relation(fields: [medicoId], references: [id])
reservas        Reserva[]
```

## Interconsulta → interconsultas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | itc_id | `Int       @id @default(autoincrement()) @map("itc_id")` |
| pacienteId | itc_paciente_id | `Int?      @map("itc_paciente_id")` |
| reservaId | itc_reserva_id | `Int?      @map("itc_reserva_id")` |
| pacienteNombre | itc_paciente_nombre | `String    @map("itc_paciente_nombre")` |
| medicoSolicitante | itc_medico_solicitante | `String    @map("itc_medico_solicitante")` |
| medicoId | itc_medico_id | `Int?      @map("itc_medico_id")` |
| especialidadId | itc_especialidad_id | `Int       @map("itc_especialidad_id")` |
| motivo | itc_motivo | `String    @map("itc_motivo")` |
| urgente | itc_urgente | `Boolean   @default(false) @map("itc_urgente")` |
| estado | itc_estado | `String    @default("pendiente") @map("itc_estado")` |
| fechaSolicitud | itc_fecha_solicitud | `DateTime  @default(now()) @map("itc_fecha_solicitud") @db.Date` |
| fechaRespuesta | itc_fecha_respuesta | `DateTime? @map("itc_fecha_respuesta") @db.Date` |
| respuesta | itc_respuesta | `String?   @map("itc_respuesta")` |

Relaciones confirmadas:

```prisma
paciente     Persona?     @relation(fields: [pacienteId], references: [id])
especialidad Especialidad @relation(fields: [especialidadId], references: [id])
medico       Medico?      @relation(fields: [medicoId], references: [id])
```

## Prescripcion → prescripciones

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | prs_id | `Int      @id @default(autoincrement()) @map("prs_id")` |
| codigo | prs_codigo | `String   @unique @map("prs_codigo")` |
| pacienteId | prs_paciente_id | `Int?     @map("prs_paciente_id")` |
| pacienteNombre | prs_paciente_nombre | `String   @map("prs_paciente_nombre")` |
| medicoNombre | prs_medico_nombre | `String   @map("prs_medico_nombre")` |
| diagnosticoId | prs_diagnostico_id | `Int?     @map("prs_diagnostico_id")` |
| fecha | prs_fecha | `DateTime @default(now()) @map("prs_fecha") @db.Date` |
| estado | prs_estado | `String   @default("emitida") @map("prs_estado")` |

Relaciones confirmadas:

```prisma
paciente    Persona?           @relation(fields: [pacienteId], references: [id])
diagnostico Diagnostico?       @relation(fields: [diagnosticoId], references: [id])
items       ItemPrescripcion[]
```

## ItemPrescripcion → prescripcion_items

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | id | `Int    @id @default(autoincrement())` |
| prescripcionId | prs_id | `Int    @map("prs_id")` |
| medicamentoId | itp_medicamento_id | `Int?   @map("itp_medicamento_id")` |
| medicamentoNombre | itp_medicamento_nombre | `String @map("itp_medicamento_nombre")` |
| dosis | itp_dosis | `String @map("itp_dosis")` |
| frecuencia | itp_frecuencia | `String @map("itp_frecuencia")` |
| duracion | itp_duracion | `String @map("itp_duracion")` |
| via | itp_via | `String @map("itp_via")` |

Relaciones confirmadas:

```prisma
prescripcion Prescripcion @relation(fields: [prescripcionId], references: [id], onDelete: Cascade)
medicamento  Medicamento? @relation(fields: [medicamentoId], references: [id])
```

## Inventario → inventarios

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | nvn_id | `Int      @id @default(autoincrement()) @map("nvn_id")` |
| medicamentoId | nvn_medicamento_id | `Int      @map("nvn_medicamento_id")` |
| farmaciaId | nvn_farmacia_id | `Int      @map("nvn_farmacia_id")` |
| existencia | nvn_existencia | `Int      @map("nvn_existencia")` |
| stockMinimo | nvn_stock_minimo | `Int      @map("nvn_stock_minimo")` |
| stockMaximo | nvn_stock_maximo | `Int      @map("nvn_stock_maximo")` |
| lote | nvn_lote | `String   @map("nvn_lote")` |
| fechaVencimiento | nvn_fecha_vencimiento | `DateTime @map("nvn_fecha_vencimiento") @db.Date` |
| proveedor | nvn_proveedor | `String   @map("nvn_proveedor")` |
| actualizadoEn | nvn_actualizado_en | `DateTime @default(now()) @map("nvn_actualizado_en")` |

Relaciones confirmadas:

```prisma
medicamento Medicamento @relation(fields: [medicamentoId], references: [id])
```

## ReaccionAdversa → reacciones_adversas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rva_id | `Int      @id @default(autoincrement()) @map("rva_id")` |
| paciente | rva_paciente | `String   @map("rva_paciente")` |
| medicamentoId | rva_medicamento_id | `Int      @map("rva_medicamento_id")` |
| prescripcionId | rva_prescripcion_id | `Int?     @map("rva_prescripcion_id")` |
| reaccion | rva_reaccion | `String   @map("rva_reaccion")` |
| gravedad | rva_gravedad | `String   @map("rva_gravedad")` |
| descripcion | rva_descripcion | `String   @map("rva_descripcion")` |
| fecha | rva_fecha | `DateTime @default(now()) @map("rva_fecha") @db.Date` |
| estado | rva_estado | `String   @default("reportado") @map("rva_estado")` |
| notasSeguimiento | rva_notas_seguimiento | `String   @default("") @map("rva_notas_seguimiento")` |

Relaciones confirmadas:

```prisma
medicamento Medicamento @relation(fields: [medicamentoId], references: [id])
```

## IngresoCabecera → ingresos_cabecera

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | igc_id | `Int      @id @default(autoincrement()) @map("igc_id")` |
| codigo | igc_codigo | `String   @unique @map("igc_codigo")` |
| almacenId | igc_almacen_id | `Int      @map("igc_almacen_id")` |
| tipo | igc_tipo | `String   @map("igc_tipo")` |
| fecha | igc_fecha | `DateTime @default(now()) @map("igc_fecha") @db.Date` |
| proveedor | igc_proveedor | `String   @map("igc_proveedor")` |
| observaciones | igc_observaciones | `String   @default("") @map("igc_observaciones")` |
| estado | igc_estado | `String   @default("pendiente") @map("igc_estado")` |

Relaciones confirmadas:

```prisma
almacen  Almacen          @relation(fields: [almacenId], references: [id])
detalles IngresoDetalle[]
```

## IngresoDetalle → ingresos_detalle

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | igd_id | `Int      @id @default(autoincrement()) @map("igd_id")` |
| cabeceraId | igd_cabecera_id | `Int      @map("igd_cabecera_id")` |
| medicamentoId | igd_medicamento_id | `Int      @map("igd_medicamento_id")` |
| cantidad | igd_cantidad | `Int      @map("igd_cantidad")` |
| lote | igd_lote | `String   @map("igd_lote")` |
| fechaVencimiento | igd_fecha_vencimiento | `DateTime @map("igd_fecha_vencimiento") @db.Date` |

Relaciones confirmadas:

```prisma
cabecera    IngresoCabecera @relation(fields: [cabeceraId], references: [id], onDelete: Cascade)
medicamento Medicamento     @relation(fields: [medicamentoId], references: [id])
```

## RemisionCabecera → remisiones_cabecera

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rmc_id | `Int      @id @default(autoincrement()) @map("rmc_id")` |
| codigo | rmc_codigo | `String   @unique @map("rmc_codigo")` |
| almacenId | rmc_almacen_id | `Int      @map("rmc_almacen_id")` |
| tipo | rmc_tipo | `String   @map("rmc_tipo")` |
| fecha | rmc_fecha | `DateTime @default(now()) @map("rmc_fecha") @db.Date` |
| destino | rmc_destino | `String   @map("rmc_destino")` |
| farmaciaDestinoId | rmc_farmacia_destino_id | `Int?     @map("rmc_farmacia_destino_id")` |
| observaciones | rmc_observaciones | `String   @default("") @map("rmc_observaciones")` |
| estado | rmc_estado | `String   @default("pendiente") @map("rmc_estado")` |

Relaciones confirmadas:

```prisma
almacen         Almacen           @relation("RemisionAlmacenOrigen", fields: [almacenId], references: [id])
farmaciaDestino Almacen?          @relation("RemisionFarmaciaDestino", fields: [farmaciaDestinoId], references: [id])
detalles        RemisionDetalle[]
```

## RemisionDetalle → remisiones_detalle

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rmd_id | `Int    @id @default(autoincrement()) @map("rmd_id")` |
| cabeceraId | rmd_cabecera_id | `Int    @map("rmd_cabecera_id")` |
| medicamentoId | rmd_medicamento_id | `Int    @map("rmd_medicamento_id")` |
| cantidad | rmd_cantidad | `Int    @map("rmd_cantidad")` |
| lote | rmd_lote | `String @map("rmd_lote")` |

Relaciones confirmadas:

```prisma
cabecera    RemisionCabecera @relation(fields: [cabeceraId], references: [id], onDelete: Cascade)
medicamento Medicamento      @relation(fields: [medicamentoId], references: [id])
```

## Cama → camas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cms_id | `Int    @id @default(autoincrement()) @map("cms_id")` |
| numero | cms_numero | `String @map("cms_numero")` |
| servicio | cms_servicio | `String @map("cms_servicio")` |
| tipo | cms_tipo | `String @map("cms_tipo")` |
| establecimientoId | cms_establecimiento_id | `Int    @map("cms_establecimiento_id")` |
| piso | cms_piso | `Int    @map("cms_piso")` |
| sala | cms_sala | `String @map("cms_sala")` |
| estado | cms_estado | `String @default("disponible") @map("cms_estado")` |

## Quirofano → quirofanos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | qrf_id | `Int     @id @default(autoincrement()) @map("qrf_id")` |
| nombre | qrf_nombre | `String  @map("qrf_nombre")` |
| establecimientoId | qrf_establecimiento_id | `Int     @map("qrf_establecimiento_id")` |
| tipoCirugia | qrf_tipo_cirugia | `String  @map("qrf_tipo_cirugia")` |
| estado | qrf_estado | `String  @default("disponible") @map("qrf_estado")` |
| activo | qrf_activo | `Boolean @default(true) @map("qrf_activo")` |
| eliminado | eliminado | `Boolean @default(false) @map("eliminado")` |

## EquipoImagen → equipos_imagen

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | eqp_id | `Int    @id @default(autoincrement()) @map("eqp_id")` |
| nombre | eqp_nombre | `String @map("eqp_nombre")` |
| tipo | eqp_tipo | `String @map("eqp_tipo")` |
| marca | eqp_marca | `String @map("eqp_marca")` |
| modelo | eqp_modelo | `String @map("eqp_modelo")` |
| sala | eqp_sala | `String @map("eqp_sala")` |
| estado | eqp_estado | `String @default("operativo") @map("eqp_estado")` |

## EquipoLab → equipos_lab

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | eql_id | `Int      @id @default(autoincrement()) @map("eql_id")` |
| codigo | eql_codigo | `String   @unique @map("eql_codigo")` |
| nombre | eql_nombre | `String   @map("eql_nombre")` |
| marca | eql_marca | `String   @map("eql_marca")` |
| modelo | eql_modelo | `String   @map("eql_modelo")` |
| serie | eql_serie | `String   @map("eql_serie")` |
| categoria | eql_categoria | `String   @map("eql_categoria")` |
| ubicacion | eql_ubicacion | `String   @map("eql_ubicacion")` |
| fechaAdquisicion | eql_fecha_adquisicion | `DateTime @map("eql_fecha_adquisicion") @db.Date` |
| fechaUltimoMantenimiento | eql_fecha_ultimo_mantenimiento | `DateTime @map("eql_fecha_ultimo_mantenimiento") @db.Date` |
| fechaProximoMantenimiento | eql_fecha_proximo_mantenimiento | `DateTime @map("eql_fecha_proximo_mantenimiento") @db.Date` |
| estado | eql_estado | `String   @default("operativo") @map("eql_estado")` |

## EstudioLab → estudios_lab

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | est_id | `Int     @id @default(autoincrement()) @map("est_id")` |
| codigo | est_codigo | `String  @unique @map("est_codigo")` |
| nombre | est_nombre | `String  @map("est_nombre")` |
| categoria | est_categoria | `String  @map("est_categoria")` |
| muestra | est_muestra | `String  @map("est_muestra")` |
| tiempoHoras | est_tiempo_horas | `Int     @map("est_tiempo_horas")` |
| activo | est_activo | `Boolean @default(true) @map("est_activo")` |

## CamaUti → camas_uti

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cut_id | `Int     @id @default(autoincrement()) @map("cut_id")` |
| numero | cut_numero | `String  @map("cut_numero")` |
| sector | cut_sector | `String  @map("cut_sector")` |
| paciente | cut_paciente | `String? @map("cut_paciente")` |
| ci | cut_ci | `String? @map("cut_ci")` |
| diagnostico | cut_diagnostico | `String? @map("cut_diagnostico")` |
| medico | cut_medico | `String? @map("cut_medico")` |
| diasInternado | cut_dias_internado | `Int     @default(0) @map("cut_dias_internado")` |
| estado | cut_estado | `String  @default("disponible") @map("cut_estado")` |
| pa | cut_pa | `String  @default("-") @map("cut_pa")` |
| spo2 | cut_spo2 | `Int     @default(0) @map("cut_spo2")` |
| fc | cut_fc | `Int     @default(0) @map("cut_fc")` |
| temp | cut_temp | `Float   @default(0) @map("cut_temp")` |
| fr | cut_fr | `Int     @default(0) @map("cut_fr")` |
| eliminado | cut_eliminado | `Boolean @default(false) @map("cut_eliminado")` |

## EquipoUti → equipos_uti

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | equ_id | `Int     @id @default(autoincrement()) @map("equ_id")` |
| nombre | equ_nombre | `String  @map("equ_nombre")` |
| tipo | equ_tipo | `String  @map("equ_tipo")` |
| marca | equ_marca | `String  @map("equ_marca")` |
| cama | equ_cama | `String? @map("equ_cama")` |
| estado | equ_estado | `String  @default("operativo") @map("equ_estado")` |
| cantidad | equ_cantidad | `Int     @default(1) @map("equ_cantidad")` |
| numeroSerie | equ_numero_serie | `String  @map("equ_numero_serie")` |
| eliminado | equ_eliminado | `Boolean @default(false) @map("equ_eliminado")` |

## MonitoreoUti → monitoreo_uti

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | mtu_id | `Int      @id @default(autoincrement()) @map("mtu_id")` |
| paciente | mtu_paciente | `String   @map("mtu_paciente")` |
| cama | mtu_cama | `String   @map("mtu_cama")` |
| ci | mtu_ci | `String   @map("mtu_ci")` |
| pa | mtu_pa | `String   @map("mtu_pa")` |
| spo2 | mtu_spo2 | `Int      @map("mtu_spo2")` |
| fc | mtu_fc | `Int      @map("mtu_fc")` |
| temp | mtu_temp | `Float    @map("mtu_temp")` |
| fr | mtu_fr | `Int      @map("mtu_fr")` |
| vm | mtu_vm | `Boolean  @default(false) @map("mtu_vm")` |
| glasgow | mtu_glasgow | `Int      @map("mtu_glasgow")` |
| diuresis | mtu_diuresis | `String   @map("mtu_diuresis")` |
| ultimaActualizacion | mtu_ultima_actualizacion | `String   @map("mtu_ultima_actualizacion")` |
| alertas | mtu_alertas | `String[] @map("mtu_alertas")` |

## Cirugia → programacion_quirurgica

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | crg_id | `Int      @id @default(autoincrement()) @map("crg_id")` |
| paciente | crg_paciente | `String   @map("crg_paciente")` |
| ci | crg_ci | `String   @map("crg_ci")` |
| quirofano | crg_quirofano | `String   @map("crg_quirofano")` |
| cirujano | crg_cirujano | `String   @map("crg_cirujano")` |
| cirujanoId | crg_cirujano_id | `Int?     @map("crg_cirujano_id")` |
| procedimiento | crg_procedimiento | `String   @map("crg_procedimiento")` |
| diagnostico | crg_diagnostico | `String   @map("crg_diagnostico")` |
| fecha | crg_fecha | `DateTime @map("crg_fecha") @db.Date` |
| hora | crg_hora | `String   @map("crg_hora")` |
| tipo | crg_tipo | `String   @map("crg_tipo")` |
| estado | crg_estado | `String   @default("programada") @map("crg_estado")` |
| eliminado | crg_eliminado | `Boolean  @default(false) @map("crg_eliminado")` |
| notaHallazgos | crg_nota_hallazgos | `String? @map("crg_nota_hallazgos")` |
| notaTecnica | crg_nota_tecnica | `String? @map("crg_nota_tecnica")` |
| notaIncidentes | crg_nota_incidentes | `String? @map("crg_nota_incidentes")` |
| notaAnestesia | crg_nota_anestesia | `String? @map("crg_nota_anestesia")` |
| notaDuracionMin | crg_nota_duracion_min | `Int?    @map("crg_nota_duracion_min")` |
| notaRegistrada | crg_nota_registrada | `Boolean @default(false) @map("crg_nota_registrada")` |

Relaciones confirmadas:

```prisma
cirujanoMedico Medico? @relation(fields: [cirujanoId], references: [id])
```

## ChecklistPreop → checklist_preoperatorio

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | pre_id | `Int      @id @default(autoincrement()) @map("pre_id")` |
| paciente | pre_paciente | `String   @map("pre_paciente")` |
| ci | pre_ci | `String   @map("pre_ci")` |
| cirugia | pre_cirugia | `String   @map("pre_cirugia")` |
| fecha | pre_fecha | `DateTime @map("pre_fecha") @db.Date` |
| items | pre_items | `Json     @map("pre_items")` |

## PacientePostop → postoperatorio

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | pop_id | `Int    @id @default(autoincrement()) @map("pop_id")` |
| paciente | pop_paciente | `String @map("pop_paciente")` |
| ci | pop_ci | `String @map("pop_ci")` |
| procedimiento | pop_procedimiento | `String @map("pop_procedimiento")` |
| cirujano | pop_cirujano | `String @map("pop_cirujano")` |
| cirujanoId | pop_cirujano_id | `Int?   @map("pop_cirujano_id")` |
| horaFin | pop_hora_fin | `String @map("pop_hora_fin")` |
| sala | pop_sala | `String @map("pop_sala")` |
| estado | pop_estado | `String @default("recuperacion") @map("pop_estado")` |
| horasPostop | pop_horas_postop | `Int    @default(0) @map("pop_horas_postop")` |
| pa | pop_pa | `String @map("pop_pa")` |
| spo2 | pop_spo2 | `Int    @map("pop_spo2")` |
| fc | pop_fc | `Int    @map("pop_fc")` |

Relaciones confirmadas:

```prisma
cirujanoMedico Medico? @relation(fields: [cirujanoId], references: [id])
```

## PacienteInternado → pacientes_internados

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | ntr_id | `Int       @id @default(autoincrement()) @map("ntr_id")` |
| nombre | ntr_nombre | `String    @map("ntr_nombre")` |
| ci | ntr_ci | `String    @map("ntr_ci")` |
| edad | ntr_edad | `Int       @map("ntr_edad")` |
| cama | ntr_cama | `String    @map("ntr_cama")` |
| servicio | ntr_servicio | `String    @map("ntr_servicio")` |
| medico | ntr_medico | `String    @map("ntr_medico")` |
| diagnostico | ntr_diagnostico | `String    @map("ntr_diagnostico")` |
| fechaIngreso | ntr_fecha_ingreso | `DateTime  @map("ntr_fecha_ingreso") @db.Date` |
| diasInternado | ntr_dias_internado | `Int       @default(0) @map("ntr_dias_internado")` |
| estado | ntr_estado | `String    @default("activa") @map("ntr_estado")` |
| camaId | ntr_cama_id | `Int?      @map("ntr_cama_id")` |
| observacionId | ntr_observacion_id | `Int?      @map("ntr_observacion_id")` |
| triajeId | ntr_triaje_id | `Int?      @map("ntr_triaje_id")` |
| fechaAlta | ntr_fecha_alta | `DateTime? @map("ntr_fecha_alta")` |

## EvolucionMedica → evoluciones_medicas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | vlc_id | `Int      @id @default(autoincrement()) @map("vlc_id")` |
| pacienteId | vlc_paciente_id | `Int      @map("vlc_paciente_id")` |
| fecha | vlc_fecha | `DateTime @map("vlc_fecha") @db.Date` |
| hora | vlc_hora | `String   @map("vlc_hora")` |
| medico | vlc_medico | `String   @map("vlc_medico")` |
| subjetivo | vlc_subjetivo | `String   @map("vlc_subjetivo")` |
| objetivo | vlc_objetivo | `String   @map("vlc_objetivo")` |
| plan | vlc_plan | `String   @map("vlc_plan")` |

Relaciones confirmadas:

```prisma
paciente   Persona  @relation(fields: [pacienteId], references: [id])
```

## AsignacionDieta → asignaciones_dieta

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | dta_id | `Int      @id @default(autoincrement()) @map("dta_id")` |
| nombre | dta_nombre | `String   @map("dta_nombre")` |
| cama | dta_cama | `String   @map("dta_cama")` |
| dieta | dta_dieta | `String   @map("dta_dieta")` |
| restricciones | dta_restricciones | `String   @map("dta_restricciones")` |
| desde | dta_desde | `DateTime @map("dta_desde") @db.Date` |
| historial | dta_historial | `Json     @default("[]") @map("dta_historial")` |

## KardexPaciente → kardex_pacientes

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | kdx_id | `Int    @id @default(autoincrement()) @map("kdx_id")` |
| nombre | kdx_nombre | `String @map("kdx_nombre")` |
| cama | kdx_cama | `String @map("kdx_cama")` |
| diagnostico | kdx_diagnostico | `String @map("kdx_diagnostico")` |
| medicamentos | kdx_medicamentos | `Json   @map("kdx_medicamentos")` |

## SolicitudAlta → solicitudes_alta

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | alt_id | `Int       @id @default(autoincrement()) @map("alt_id")` |
| nombre | alt_nombre | `String    @map("alt_nombre")` |
| ci | alt_ci | `String    @map("alt_ci")` |
| cama | alt_cama | `String    @map("alt_cama")` |
| medico | alt_medico | `String    @map("alt_medico")` |
| diagnostico | alt_diagnostico | `String    @map("alt_diagnostico")` |
| fechaIngreso | alt_fecha_ingreso | `DateTime  @map("alt_fecha_ingreso") @db.Date` |
| diasInternado | alt_dias_internado | `Int       @map("alt_dias_internado")` |
| estadoAlta | alt_estado_alta | `String    @default("pendiente") @map("alt_estado_alta")` |
| pacienteId | alt_paciente_id | `Int?      @map("alt_paciente_id")` |
| epicrisis | alt_epicrisis | `String?   @map("alt_epicrisis")` |
| tipoAlta | alt_tipo_alta | `String?   @map("alt_tipo_alta")` |
| condicionEgreso | alt_condicion_egreso | `String?   @map("alt_condicion_egreso")` |
| indicaciones | alt_indicaciones | `String?   @map("alt_indicaciones")` |
| fechaProcesada | alt_fecha_procesada | `DateTime? @map("alt_fecha_procesada")` |

Relaciones confirmadas:

```prisma
paciente        Persona?  @relation(fields: [pacienteId], references: [id])
```

## Triaje → triaje

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | trj_id | `Int     @id @default(autoincrement()) @map("trj_id")` |
| nombre | trj_nombre | `String  @map("trj_nombre")` |
| ci | trj_ci | `String  @map("trj_ci")` |
| edad | trj_edad | `Int     @map("trj_edad")` |
| genero | trj_genero | `String  @map("trj_genero")` |
| nivel | trj_nivel | `String  @map("trj_nivel")` |
| color | trj_color | `String  @map("trj_color")` |
| motivo | trj_motivo | `String  @map("trj_motivo")` |
| horaIngreso | trj_hora_ingreso | `String  @map("trj_hora_ingreso")` |
| estado | trj_estado | `String  @default("espera") @map("trj_estado")` |
| urgente | trj_urgente | `Boolean @default(false) @map("trj_urgente")` |
| procedimientos | trj_procedimientos | `String? @map("trj_procedimientos")` |
| diagnosticoId | trj_diagnostico_id | `Int?    @map("trj_diagnostico_id")` |
| observaciones | trj_observaciones | `String? @map("trj_observaciones")` |
| estadoEgreso | trj_estado_egreso | `String? @map("trj_estado_egreso")` |

## PacienteObservacion → pacientes_observacion

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | obs_id | `Int       @id @default(autoincrement()) @map("obs_id")` |
| triajeId | obs_triaje_id | `Int?      @map("obs_triaje_id")` |
| nombre | obs_nombre | `String    @map("obs_nombre")` |
| ci | obs_ci | `String    @map("obs_ci")` |
| cama | obs_cama | `String    @map("obs_cama")` |
| diagnostico | obs_diagnostico | `String    @map("obs_diagnostico")` |
| horaIngreso | obs_hora_ingreso | `String    @map("obs_hora_ingreso")` |
| medico | obs_medico | `String    @map("obs_medico")` |
| estado | obs_estado | `String    @default("estable") @map("obs_estado")` |
| horasEnObservacion | obs_horas_en_observacion | `Int       @default(0) @map("obs_horas_en_observacion")` |
| historial | obs_historial | `Json      @default("[]") @map("obs_historial")` |
| dadoDeAlta | obs_dado_de_alta | `Boolean   @default(false) @map("obs_dado_de_alta")` |
| fechaAlta | obs_fecha_alta | `DateTime? @map("obs_fecha_alta")` |

## RecursoEmergencia → recursos_emergencia

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rec_id | `Int    @id @default(autoincrement()) @map("rec_id")` |
| nombre | rec_nombre | `String @map("rec_nombre")` |
| categoria | rec_categoria | `String @map("rec_categoria")` |
| disponible | rec_disponible | `Int    @map("rec_disponible")` |
| total | rec_total | `Int    @map("rec_total")` |
| unidad | rec_unidad | `String @map("rec_unidad")` |

## SolicitudLab → solicitudes_lab

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | sol_id | `Int      @id @default(autoincrement()) @map("sol_id")` |
| paciente | sol_paciente | `String   @map("sol_paciente")` |
| ci | sol_ci | `String   @map("sol_ci")` |
| estudios | sol_estudios | `String[] @map("sol_estudios")` |
| medicoSolicitante | sol_medico_solicitante | `String   @map("sol_medico_solicitante")` |
| medicoId | sol_medico_id | `Int?     @map("sol_medico_id")` |
| fecha | sol_fecha | `DateTime @map("sol_fecha") @db.Date` |
| hora | sol_hora | `String   @map("sol_hora")` |
| estado | sol_estado | `String   @default("pendiente") @map("sol_estado")` |
| urgente | sol_urgente | `Boolean  @default(false) @map("sol_urgente")` |

Relaciones confirmadas:

```prisma
medico Medico? @relation(fields: [medicoId], references: [id])
```

## Muestra → muestras_lab

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | mst_id | `Int    @id @default(autoincrement()) @map("mst_id")` |
| solicitudId | mst_solicitud_id | `Int    @map("mst_solicitud_id")` |
| paciente | mst_paciente | `String @map("mst_paciente")` |
| ci | mst_ci | `String @map("mst_ci")` |
| tipo | mst_tipo | `String @map("mst_tipo")` |
| estudio | mst_estudio | `String @map("mst_estudio")` |
| hora | mst_hora | `String @map("mst_hora")` |
| estado | mst_estado | `String @default("pendiente") @map("mst_estado")` |

## ResultadoLab → resultados_lab

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rsl_id | `Int      @id @default(autoincrement()) @map("rsl_id")` |
| solicitudId | rsl_solicitud_id | `Int?     @map("rsl_solicitud_id")` |
| paciente | rsl_paciente | `String   @map("rsl_paciente")` |
| ci | rsl_ci | `String   @map("rsl_ci")` |
| estudio | rsl_estudio | `String   @map("rsl_estudio")` |
| fecha | rsl_fecha | `DateTime @map("rsl_fecha") @db.Date` |
| valores | rsl_valores | `Json     @map("rsl_valores")` |
| estado | rsl_estado | `String   @default("pendiente") @map("rsl_estado")` |
| medicoSolicitante | rsl_medico_solicitante | `String   @map("rsl_medico_solicitante")` |
| medicoId | rsl_medico_id | `Int?     @map("rsl_medico_id")` |

Relaciones confirmadas:

```prisma
medico Medico? @relation(fields: [medicoId], references: [id])
```

## SolicitudImagen → solicitudes_imagen

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | sim_id | `Int      @id @default(autoincrement()) @map("sim_id")` |
| paciente | sim_paciente | `String   @map("sim_paciente")` |
| ci | sim_ci | `String   @map("sim_ci")` |
| estudio | sim_estudio | `String   @map("sim_estudio")` |
| tipo | sim_tipo | `String   @map("sim_tipo")` |
| medicoSolicitante | sim_medico_solicitante | `String   @map("sim_medico_solicitante")` |
| medicoId | sim_medico_id | `Int?     @map("sim_medico_id")` |
| fecha | sim_fecha | `DateTime @map("sim_fecha") @db.Date` |
| estado | sim_estado | `String   @default("pendiente") @map("sim_estado")` |
| urgente | sim_urgente | `Boolean  @default(false) @map("sim_urgente")` |

Relaciones confirmadas:

```prisma
estudioDicom EstudioDicom?
medico       Medico?       @relation(fields: [medicoId], references: [id])
```

## EstudioDicom → estudios_dicom

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | edc_id | `Int      @id @default(autoincrement()) @map("edc_id")` |
| solicitudImagenId | edc_solicitud_imagen_id | `Int?     @unique @map("edc_solicitud_imagen_id")` |
| studyInstanceUid | edc_study_instance_uid | `String   @unique @map("edc_study_instance_uid")` |
| accessionNumber | edc_accession_number | `String   @unique @map("edc_accession_number")` |
| modality | edc_modality | `String   @map("edc_modality")` |
| patientId | edc_patient_id | `String   @map("edc_patient_id")` |
| studyDate | edc_study_date | `DateTime @map("edc_study_date") @db.Date` |
| studyDescription | edc_study_description | `String   @map("edc_study_description")` |
| creadoEn | edc_creado_en | `DateTime @default(now()) @map("edc_creado_en")` |

Relaciones confirmadas:

```prisma
solicitud  SolicitudImagen? @relation(fields: [solicitudImagenId], references: [id])
instancias InstanciaDicom[]
```

## InstanciaDicom → instancias_dicom

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | ind_id | `Int      @id @default(autoincrement()) @map("ind_id")` |
| estudioDicomId | ind_estudio_dicom_id | `Int      @map("ind_estudio_dicom_id")` |
| seriesInstanceUid | ind_series_instance_uid | `String   @map("ind_series_instance_uid")` |
| sopInstanceUid | ind_sop_instance_uid | `String   @unique @map("ind_sop_instance_uid")` |
| rutaArchivo | ind_ruta_archivo | `String   @map("ind_ruta_archivo")` |
| tamanioBytes | ind_tamanio_bytes | `Int      @map("ind_tamanio_bytes")` |
| creadoEn | ind_creado_en | `DateTime @default(now()) @map("ind_creado_en")` |

Relaciones confirmadas:

```prisma
estudio EstudioDicom @relation(fields: [estudioDicomId], references: [id])
```

## EventoDicom → eventos_dicom

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | evd_id | `Int      @id @default(autoincrement()) @map("evd_id")` |
| studyInstanceUid | evd_study_instance_uid | `String?  @map("evd_study_instance_uid")` |
| sopInstanceUid | evd_sop_instance_uid | `String?  @map("evd_sop_instance_uid")` |
| estado | evd_estado | `String   @map("evd_estado") // recibido | rechazado` |
| emparejado | evd_emparejado | `Boolean  @default(false) @map("evd_emparejado")` |
| motivo | evd_motivo | `String?  @map("evd_motivo")` |
| creadoEn | evd_creado_en | `DateTime @default(now()) @map("evd_creado_en")` |

## ProgramacionImagen → programacion_imagen

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | pim_id | `Int      @id @default(autoincrement()) @map("pim_id")` |
| solicitudId | pim_solicitud_id | `Int?     @map("pim_solicitud_id")` |
| paciente | pim_paciente | `String   @map("pim_paciente")` |
| ci | pim_ci | `String   @map("pim_ci")` |
| estudio | pim_estudio | `String   @map("pim_estudio")` |
| equipo | pim_equipo | `String   @map("pim_equipo")` |
| fecha | pim_fecha | `DateTime @map("pim_fecha") @db.Date` |
| hora | pim_hora | `String   @map("pim_hora")` |
| estado | pim_estado | `String   @default("programada") @map("pim_estado")` |

## InformeImagen → informes_imagen

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | inf_id | `Int      @id @default(autoincrement()) @map("inf_id")` |
| solicitudId | inf_solicitud_id | `Int?     @map("inf_solicitud_id")` |
| paciente | inf_paciente | `String   @map("inf_paciente")` |
| ci | inf_ci | `String   @map("inf_ci")` |
| estudio | inf_estudio | `String   @map("inf_estudio")` |
| fecha | inf_fecha | `DateTime @map("inf_fecha") @db.Date` |
| radiologo | inf_radiologo | `String   @map("inf_radiologo")` |
| hallazgos | inf_hallazgos | `String   @map("inf_hallazgos")` |
| conclusion | inf_conclusion | `String   @map("inf_conclusion")` |
| estado | inf_estado | `String   @default("borrador") @map("inf_estado")` |

## EventoTrazabilidad → eventos_trazabilidad

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | trz_id | `Int      @id @default(autoincrement()) @map("trz_id")` |
| fecha | trz_fecha | `DateTime @map("trz_fecha") @db.Date` |
| hora | trz_hora | `String   @map("trz_hora")` |
| usuario | trz_usuario | `String   @map("trz_usuario")` |
| tipo | trz_tipo | `String   @map("trz_tipo")` |
| accion | trz_accion | `String   @map("trz_accion")` |
| modulo | trz_modulo | `String   @map("trz_modulo")` |
| detalle | trz_detalle | `String   @map("trz_detalle")` |
| ip | trz_ip | `String   @map("trz_ip")` |

## IndicadorAsuss → indicadores_asuss

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | ind_id | `Int     @id @default(autoincrement()) @map("ind_id")` |
| nombre | ind_nombre | `String  @map("ind_nombre")` |
| valor | ind_valor | `Float   @map("ind_valor")` |
| meta | ind_meta | `Float   @map("ind_meta")` |
| unidad | ind_unidad | `String  @map("ind_unidad")` |
| tendencia | ind_tendencia | `String  @map("ind_tendencia")` |
| categoria | ind_categoria | `String  @map("ind_categoria")` |
| descripcion | ind_descripcion | `String  @map("ind_descripcion")` |
| cumple | ind_cumple | `Boolean @map("ind_cumple")` |

## EventoAuditoria → eventos_auditoria

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | aud_id | `Int      @id @default(autoincrement()) @map("aud_id")` |
| fecha | aud_fecha | `DateTime @map("aud_fecha") @db.Date` |
| hora | aud_hora | `String   @map("aud_hora")` |
| usuario | aud_usuario | `String   @map("aud_usuario")` |
| tipo | aud_tipo | `String   @map("aud_tipo")` |
| modulo | aud_modulo | `String   @map("aud_modulo")` |
| descripcion | aud_descripcion | `String   @map("aud_descripcion")` |
| resultado | aud_resultado | `String   @map("aud_resultado")` |

## ReporteAsuss → reportes_asuss

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | rpt_id | `Int      @id @default(autoincrement()) @map("rpt_id")` |
| nombre | rpt_nombre | `String   @map("rpt_nombre")` |
| descripcion | rpt_descripcion | `String   @map("rpt_descripcion")` |
| categoria | rpt_categoria | `String   @map("rpt_categoria")` |
| formato | rpt_formato | `String   @map("rpt_formato")` |
| periodicidad | rpt_periodicidad | `String   @map("rpt_periodicidad")` |
| ultimaGeneracion | rpt_ultima_generacion | `DateTime @map("rpt_ultima_generacion") @db.Date` |

## ArchivoAdjunto → archivos_adjuntos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | adj_id | `Int      @id @default(autoincrement()) @map("adj_id")` |
| entidadTipo | adj_entidad_tipo | `String   @map("adj_entidad_tipo")` |
| entidadId | adj_entidad_id | `Int      @map("adj_entidad_id")` |
| nombre | adj_nombre | `String   @map("adj_nombre")` |
| ruta | adj_ruta | `String   @map("adj_ruta")` |
| mime | adj_mime | `String   @map("adj_mime")` |
| tamano | adj_tamano | `Int      @map("adj_tamano")` |
| subidoPor | adj_subido_por | `Int?     @map("adj_subido_por")` |
| subidoEn | adj_subido_en | `DateTime @default(now()) @map("adj_subido_en")` |

## Ambulancia → ambulancias

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | amb_id | `Int       @id @default(autoincrement()) @map("amb_id")` |
| placa | amb_placa | `String    @unique @map("amb_placa")` |
| marca | amb_marca | `String    @map("amb_marca")` |
| modelo | amb_modelo | `String    @map("amb_modelo")` |
| anio | amb_anio | `Int       @map("amb_anio")` |
| tipo | amb_tipo | `String    @map("amb_tipo") // basica | avanzada` |
| establecimientoId | amb_establecimiento_id | `Int       @map("amb_establecimiento_id")` |
| estado | amb_estado | `String    @default("disponible") @map("amb_estado") // disponible | en_servicio | mantenimiento | fuera_servicio` |
| numeroChasis | amb_numero_chasis | `String?   @map("amb_numero_chasis")` |
| numeroMotor | amb_numero_motor | `String?   @map("amb_numero_motor")` |
| capacidadPacientes | amb_capacidad_pacientes | `Int       @default(1) @map("amb_capacidad_pacientes")` |
| equipamiento | amb_equipamiento | `String[]  @default([]) @map("amb_equipamiento")` |
| kilometraje | amb_kilometraje | `Int?      @map("amb_kilometraje")` |
| fechaAdquisicion | amb_fecha_adquisicion | `DateTime? @map("amb_fecha_adquisicion") @db.Date` |
| fechaUltimoMantenimiento | amb_fecha_ultimo_mantenimiento | `DateTime? @map("amb_fecha_ultimo_mantenimiento") @db.Date` |
| fechaProximoMantenimiento | amb_fecha_proximo_mantenimiento | `DateTime? @map("amb_fecha_proximo_mantenimiento") @db.Date` |
| ubicacionLat | amb_ubicacion_lat | `Float?    @map("amb_ubicacion_lat")` |
| ubicacionLng | amb_ubicacion_lng | `Float?    @map("amb_ubicacion_lng")` |
| ubicacionActualizadaEn | amb_ubicacion_actualizada_en | `DateTime? @map("amb_ubicacion_actualizada_en")` |

Relaciones confirmadas:

```prisma
establecimiento Establecimiento          @relation(fields: [establecimientoId], references: [id])
programacion    AmbulanciaProgramacion[]
servicios       ServicioAmbulancia[]
```

## ServicioAmbulancia → servicios_ambulancia

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | sva_id | `Int       @id @default(autoincrement()) @map("sva_id")` |
| ambulanciaId | sva_ambulancia_id | `Int       @map("sva_ambulancia_id")` |
| personalId | sva_personal_id | `Int?      @map("sva_personal_id")` |
| tipoServicio | sva_tipo_servicio | `String    @map("sva_tipo_servicio") // emergencia | traslado_interhospitalario | traslado_programado | otro` |
| paciente | sva_paciente | `String    @map("sva_paciente")` |
| ci | sva_ci | `String?   @map("sva_ci")` |
| triajeId | sva_triaje_id | `Int?      @map("sva_triaje_id")` |
| origen | sva_origen | `String    @map("sva_origen")` |
| destino | sva_destino | `String    @map("sva_destino")` |
| fechaSalida | sva_fecha_salida | `DateTime  @default(now()) @map("sva_fecha_salida")` |
| fechaLlegada | sva_fecha_llegada | `DateTime? @map("sva_fecha_llegada")` |
| estado | sva_estado | `String    @default("en_curso") @map("sva_estado") // en_curso | completado | cancelado` |
| observaciones | sva_observaciones | `String?   @map("sva_observaciones")` |
| creadoEn | sva_creado_en | `DateTime  @default(now()) @map("sva_creado_en")` |

Relaciones confirmadas:

```prisma
ambulancia Ambulancia          @relation(fields: [ambulanciaId], references: [id])
personal   PersonalAmbulancia? @relation(fields: [personalId], references: [id])
```

## PersonalAmbulancia → personal_ambulancia

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | pam_id | `Int     @id @default(autoincrement()) @map("pam_id")` |
| ci | pam_ci | `String  @unique @map("pam_ci")` |
| nombre | pam_nombre | `String  @map("pam_nombre")` |
| apellidoPaterno | pam_apellido_paterno | `String  @map("pam_apellido_paterno")` |
| apellidoMaterno | pam_apellido_materno | `String  @map("pam_apellido_materno")` |
| tipo | pam_tipo | `String  @map("pam_tipo") // chofer | chofer_paramedico | paramedico | otro` |
| especialidad | pam_especialidad | `String? @map("pam_especialidad")` |
| licenciaConducir | pam_licencia_conducir | `String? @map("pam_licencia_conducir")` |
| telefono | pam_telefono | `String? @map("pam_telefono")` |
| establecimientoId | pam_establecimiento_id | `Int     @map("pam_establecimiento_id")` |
| estado | pam_estado | `String  @default("activo") @map("pam_estado")` |

Relaciones confirmadas:

```prisma
establecimiento Establecimiento      @relation(fields: [establecimientoId], references: [id])
servicios       ServicioAmbulancia[]
```

## AmbulanciaProgramacion → ambulancia_programacion

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | apg_id | `Int     @id @default(autoincrement()) @map("apg_id")` |
| ambulanciaId | apg_ambulancia_id | `Int     @map("apg_ambulancia_id")` |
| diaSemana | apg_dia_semana | `String  @map("apg_dia_semana") // lunes..domingo` |
| horaInicio | apg_hora_inicio | `String  @map("apg_hora_inicio")` |
| horaFin | apg_hora_fin | `String  @map("apg_hora_fin")` |
| personalIds | apg_personal_ids | `Int[]   @default([]) @map("apg_personal_ids")` |
| activo | apg_activo | `Boolean @default(true) @map("apg_activo")` |

Relaciones confirmadas:

```prisma
ambulancia Ambulancia @relation(fields: [ambulanciaId], references: [id], onDelete: Cascade)
```

## HL7Mensaje → hl7_mensajes

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | hl7_id | `Int       @id @default(autoincrement()) @map("hl7_id")` |
| tipo | hl7_tipo | `String    @map("hl7_tipo") // ej. "ADT^A01"` |
| entidadTipo | hl7_entidad_tipo | `String    @map("hl7_entidad_tipo")` |
| entidadId | hl7_entidad_id | `Int       @map("hl7_entidad_id")` |
| contenido | hl7_contenido | `String    @map("hl7_contenido")` |
| estado | hl7_estado | `String    @default("pendiente") @map("hl7_estado") // pendiente | enviado | fallido` |
| intentos | hl7_intentos | `Int       @default(0) @map("hl7_intentos")` |
| ultimoError | hl7_ultimo_error | `String?   @map("hl7_ultimo_error")` |
| enviadoEn | hl7_enviado_en | `DateTime? @map("hl7_enviado_en")` |
| creadoEn | hl7_creado_en | `DateTime  @default(now()) @map("hl7_creado_en")` |

## ConfiguracionInteroperabilidad → configuracion_interoperabilidad

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cfi_id | `Int      @id @default(autoincrement()) @map("cfi_id")` |
| hl7Habilitado | cfi_hl7_habilitado | `Boolean  @default(false) @map("cfi_hl7_habilitado")` |
| hl7Host | cfi_hl7_host | `String?  @map("cfi_hl7_host")` |
| hl7Puerto | cfi_hl7_puerto | `Int?     @map("cfi_hl7_puerto")` |
| hl7TimeoutMs | cfi_hl7_timeout_ms | `Int      @default(5000) @map("cfi_hl7_timeout_ms")` |
| dicomHabilitado | cfi_dicom_habilitado | `Boolean  @default(false) @map("cfi_dicom_habilitado")` |
| dicomAeTitleLocal | cfi_dicom_ae_title_local | `String?  @map("cfi_dicom_ae_title_local")` |
| actualizadoEn | cfi_actualizado_en | `DateTime @updatedAt @map("cfi_actualizado_en")` |
| actualizadoPor | cfi_actualizado_por | `Int?     @map("cfi_actualizado_por")` |

## CasoSocial → casos_sociales

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cst_id | `Int       @id @default(autoincrement()) @map("cst_id")` |
| personaId | cst_persona_id | `Int       @map("cst_persona_id")` |
| establecimientoId | cst_establecimiento_id | `Int       @map("cst_establecimiento_id")` |
| fechaApertura | cst_fecha_apertura | `DateTime  @default(now()) @map("cst_fecha_apertura") @db.Date` |
| motivo | cst_motivo | `String    @map("cst_motivo")` |
| tipoVulnerabilidad | cst_tipo_vulnerabilidad | `String    @map("cst_tipo_vulnerabilidad") // abandono | violencia_intrafamiliar | discapacidad | pobreza_extrema | adulto_mayor | otro` |
| valoracionSocioeconomica | cst_valoracion_socioeconomica | `String?   @map("cst_valoracion_socioeconomica")` |
| valoracionFamiliar | cst_valoracion_familiar | `String?   @map("cst_valoracion_familiar")` |
| trabajadorSocial | cst_trabajador_social | `String    @map("cst_trabajador_social")` |
| estado | cst_estado | `String    @default("abierto") @map("cst_estado") // abierto | en_seguimiento | cerrado` |
| fechaCierre | cst_fecha_cierre | `DateTime? @map("cst_fecha_cierre") @db.Date` |

Relaciones confirmadas:

```prisma
persona         Persona                 @relation(fields: [personaId], references: [id])
establecimiento Establecimiento         @relation(fields: [establecimientoId], references: [id])
seguimientos    CasoSocialSeguimiento[]
derivaciones    CasoSocialDerivacion[]
```

## CasoSocialSeguimiento → caso_social_seguimientos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | css_id | `Int      @id @default(autoincrement()) @map("css_id")` |
| casoId | css_caso_id | `Int      @map("css_caso_id")` |
| fecha | css_fecha | `DateTime @default(now()) @map("css_fecha") @db.Date` |
| nota | css_nota | `String   @map("css_nota")` |
| trabajadorSocial | css_trabajador_social | `String   @map("css_trabajador_social")` |

Relaciones confirmadas:

```prisma
caso CasoSocial @relation(fields: [casoId], references: [id], onDelete: Cascade)
```

## CasoSocialDerivacion → caso_social_derivaciones

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | csd_id | `Int      @id @default(autoincrement()) @map("csd_id")` |
| casoId | csd_caso_id | `Int      @map("csd_caso_id")` |
| institucion | csd_institucion | `String   @map("csd_institucion")` |
| motivo | csd_motivo | `String   @map("csd_motivo")` |
| fecha | csd_fecha | `DateTime @default(now()) @map("csd_fecha") @db.Date` |
| estado | csd_estado | `String   @default("pendiente") @map("csd_estado") // pendiente | atendida` |

Relaciones confirmadas:

```prisma
caso CasoSocial @relation(fields: [casoId], references: [id], onDelete: Cascade)
```

## ConsentimientoAcceso → consentimientos_acceso

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cac_id | `Int      @id @default(autoincrement()) @map("cac_id")` |
| personaId | cac_persona_id | `Int      @map("cac_persona_id")` |
| otorgadoPor | cac_otorgado_por | `String   @map("cac_otorgado_por") // médico/usuario que solicita el acceso` |
| alcance | cac_alcance | `String   @map("cac_alcance") // ej. "consulta_externa"` |
| expiracion | cac_expiracion | `DateTime @map("cac_expiracion")` |
| estado | cac_estado | `String   @default("pendiente") @map("cac_estado") // pendiente | otorgado | rechazado | expirado` |
| creadoEn | cac_creado_en | `DateTime @default(now()) @map("cac_creado_en")` |

Relaciones confirmadas:

```prisma
persona Persona @relation(fields: [personaId], references: [id])
```

## NotaConsulta → notas_consulta

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | ntc_id | `Int                   @id @default(autoincrement()) @map("ntc_id")` |
| pacienteId | ntc_paciente_id | `Int?                  @map("ntc_paciente_id")` |
| reservaId | ntc_reserva_id | `Int?                  @map("ntc_reserva_id")` |
| fecha | ntc_fecha | `DateTime              @default(now()) @map("ntc_fecha")` |
| subjetivo | ntc_subjetivo | `String? @map("ntc_subjetivo")` |
| objetivo | ntc_objetivo | `String? @map("ntc_objetivo")` |
| analisis | ntc_analisis | `String? @map("ntc_analisis")` |
| plan | ntc_plan | `String? @map("ntc_plan")` |
| diagnosticoId | ntc_diagnostico_id | `Int?    @map("ntc_diagnostico_id")` |
| diagnosticoTipo | ntc_diagnostico_tipo | `String? @map("ntc_diagnostico_tipo") // definitivo | presuntivo` |
| indicaciones | ntc_indicaciones | `String? @map("ntc_indicaciones")` |
| peso | ntc_peso | `Float?  @map("ntc_peso")` |
| talla | ntc_talla | `Float?  @map("ntc_talla")` |
| perimetroCefalico | ntc_perimetro_cefalico | `Float?  @map("ntc_perimetro_cefalico")` |
| temperatura | ntc_temperatura | `Float?  @map("ntc_temperatura")` |
| presionArterial | ntc_presion_arterial | `String? @map("ntc_presion_arterial")` |
| saturacion | ntc_saturacion | `Float?  @map("ntc_saturacion")` |
| frecuenciaCardiaca | ntc_frecuencia_cardiaca | `Float?  @map("ntc_frecuencia_cardiaca")` |
| frecuenciaRespiratoria | ntc_frecuencia_respiratoria | `Float?  @map("ntc_frecuencia_respiratoria")` |

Relaciones confirmadas:

```prisma
paciente             Persona?              @relation(fields: [pacienteId], references: [id])
consultaOdontologica ConsultaOdontologica?
fichaGinecologica    FichaGinecologica?
fichaObstetrica      FichaObstetrica?
fichaPediatrica      FichaPediatrica?
fichaOftalmologica   FichaOftalmologica?
```

## Vacuna → vacunas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | vac_id | `Int    @id @default(autoincrement()) @map("vac_id")` |
| nombre | vac_nombre | `String @map("vac_nombre")` |
| fabricante | vac_fabricante | `String @map("vac_fabricante")` |
| enfermedadPrevenida | vac_enfermedad_prevenida | `String @map("vac_enfermedad_prevenida")` |
| dosisRequeridas | vac_dosis_requeridas | `Int    @map("vac_dosis_requeridas")` |
| estado | vac_estado | `String @default("activo") @map("vac_estado")` |

Relaciones confirmadas:

```prisma
aplicaciones AplicacionVacuna[]
```

## AplicacionVacuna → aplicaciones_vacuna

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | apv_id | `Int      @id @default(autoincrement()) @map("apv_id")` |
| personaId | apv_persona_id | `Int?     @map("apv_persona_id")` |
| ci | apv_ci | `String   @map("apv_ci")` |
| paciente | apv_paciente | `String   @map("apv_paciente")` |
| vacunaId | apv_vacuna_id | `Int      @map("apv_vacuna_id")` |
| dosisNumero | apv_dosis_numero | `Int      @map("apv_dosis_numero")` |
| fechaAplicacion | apv_fecha_aplicacion | `DateTime @map("apv_fecha_aplicacion") @db.Date` |
| lote | apv_lote | `String   @map("apv_lote")` |
| sitioAplicacion | apv_sitio_aplicacion | `String?  @map("apv_sitio_aplicacion")` |
| establecimientoId | apv_establecimiento_id | `Int?     @map("apv_establecimiento_id")` |
| aplicadoPor | apv_aplicado_por | `String   @map("apv_aplicado_por")` |
| reaccionAdversa | apv_reaccion_adversa | `String?  @map("apv_reaccion_adversa")` |
| estado | apv_estado | `String   @default("aplicada") @map("apv_estado") // aplicada | anulada` |

Relaciones confirmadas:

```prisma
persona           Persona? @relation(fields: [personaId], references: [id])
vacuna Vacuna @relation(fields: [vacunaId], references: [id])
```

## ConsultaOdontologica → consultas_odontologicas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cod_id | `Int           @id @default(autoincrement()) @map("cod_id")` |
| personaId | cod_persona_id | `Int?          @map("cod_persona_id")` |
| reservaId | cod_reserva_id | `Int?          @map("cod_reserva_id")` |
| notaConsultaId | cod_nota_consulta_id | `Int?          @unique @map("cod_nota_consulta_id")` |
| ci | cod_ci | `String        @map("cod_ci")` |
| paciente | cod_paciente | `String        @map("cod_paciente")` |
| odontologoId | cod_odontologo_id | `Int?          @map("cod_odontologo_id")` |
| fecha | cod_fecha | `DateTime      @default(now()) @map("cod_fecha") @db.Date` |
| motivo | cod_motivo | `String        @map("cod_motivo")` |
| diagnostico | cod_diagnostico | `String        @map("cod_diagnostico")` |
| procedimientosRealizados | cod_procedimientos_realizados | `String?       @map("cod_procedimientos_realizados")` |
| odontograma | cod_odontograma | `Json          @default("[]") @map("cod_odontograma") // [{ pieza: number, estado: string }]` |
| estado | cod_estado | `String        @default("atendida") @map("cod_estado")` |

Relaciones confirmadas:

```prisma
persona                  Persona?      @relation(fields: [personaId], references: [id])
reserva                  Reserva?      @relation(fields: [reservaId], references: [id])
notaConsulta             NotaConsulta? @relation(fields: [notaConsultaId], references: [id])
odontologo Medico? @relation(fields: [odontologoId], references: [id])
```

## DonanteSangre → donantes_sangre

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | dsg_id | `Int       @id @default(autoincrement()) @map("dsg_id")` |
| ci | dsg_ci | `String    @unique @map("dsg_ci")` |
| nombre | dsg_nombre | `String    @map("dsg_nombre")` |
| tipoSangre | dsg_tipo_sangre | `String    @map("dsg_tipo_sangre")` |
| telefono | dsg_telefono | `String?   @map("dsg_telefono")` |
| fechaUltimaDonacion | dsg_fecha_ultima_donacion | `DateTime? @map("dsg_fecha_ultima_donacion") @db.Date` |
| apto | dsg_apto | `Boolean   @default(true) @map("dsg_apto")` |

Relaciones confirmadas:

```prisma
unidades UnidadSangre[]
```

## UnidadSangre → unidades_sangre

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | uds_id | `Int      @id @default(autoincrement()) @map("uds_id")` |
| codigo | uds_codigo | `String   @unique @map("uds_codigo")` |
| tipoSangre | uds_tipo_sangre | `String   @map("uds_tipo_sangre")` |
| componente | uds_componente | `String   @map("uds_componente") // sangre_total | plasma | plaquetas | globulos_rojos` |
| donanteId | uds_donante_id | `Int?     @map("uds_donante_id")` |
| fechaExtraccion | uds_fecha_extraccion | `DateTime @map("uds_fecha_extraccion") @db.Date` |
| fechaVencimiento | uds_fecha_vencimiento | `DateTime @map("uds_fecha_vencimiento") @db.Date` |
| estado | uds_estado | `String   @default("disponible") @map("uds_estado") // disponible | reservada | transfundida | descartada` |

Relaciones confirmadas:

```prisma
donante     DonanteSangre?         @relation(fields: [donanteId], references: [id])
solicitudes SolicitudTransfusion[]
```

## SolicitudTransfusion → solicitudes_transfusion

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | sot_id | `Int      @id @default(autoincrement()) @map("sot_id")` |
| personaId | sot_persona_id | `Int?     @map("sot_persona_id")` |
| ci | sot_ci | `String   @map("sot_ci")` |
| paciente | sot_paciente | `String   @map("sot_paciente")` |
| medicoId | sot_medico_id | `Int?     @map("sot_medico_id")` |
| tipoSangreRequerido | sot_tipo_sangre_requerido | `String   @map("sot_tipo_sangre_requerido")` |
| componenteRequerido | sot_componente_requerido | `String   @map("sot_componente_requerido")` |
| cantidadUnidades | sot_cantidad_unidades | `Int      @map("sot_cantidad_unidades")` |
| urgente | sot_urgente | `Boolean  @default(false) @map("sot_urgente")` |
| estado | sot_estado | `String   @default("pendiente") @map("sot_estado") // pendiente | autorizada | transfundida | cancelada` |
| unidadAsignadaId | sot_unidad_asignada_id | `Int?     @map("sot_unidad_asignada_id")` |
| creadoEn | sot_creado_en | `DateTime @default(now()) @map("sot_creado_en")` |

Relaciones confirmadas:

```prisma
persona             Persona? @relation(fields: [personaId], references: [id])
medico         Medico?       @relation(fields: [medicoId], references: [id])
unidadAsignada UnidadSangre? @relation(fields: [unidadAsignadaId], references: [id])
```

## EnfermedadNotificable → enfermedades_notificables

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | enn_id | `Int     @id @default(autoincrement()) @map("enn_id")` |
| codigoCie10 | enn_codigo_cie10 | `String  @map("enn_codigo_cie10")` |
| nombre | enn_nombre | `String  @map("enn_nombre")` |
| tipoNotificacion | enn_tipo_notificacion | `String  @map("enn_tipo_notificacion") // inmediata | semanal` |
| activo | enn_activo | `Boolean @default(true) @map("enn_activo")` |

Relaciones confirmadas:

```prisma
notificaciones NotificacionEpidemiologica[]
```

## NotificacionEpidemiologica → notificaciones_epidemiologicas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | noe_id | `Int      @id @default(autoincrement()) @map("noe_id")` |
| personaId | noe_persona_id | `Int?     @map("noe_persona_id")` |
| ci | noe_ci | `String   @map("noe_ci")` |
| paciente | noe_paciente | `String   @map("noe_paciente")` |
| enfermedadId | noe_enfermedad_id | `Int      @map("noe_enfermedad_id")` |
| fechaDiagnostico | noe_fecha_diagnostico | `DateTime @map("noe_fecha_diagnostico") @db.Date` |
| establecimientoId | noe_establecimiento_id | `Int?     @map("noe_establecimiento_id")` |
| medicoId | noe_medico_id | `Int?     @map("noe_medico_id")` |
| origenTipo | noe_origen_tipo | `String?  @map("noe_origen_tipo") // triaje | consulta | internacion | ...` |
| origenId | noe_origen_id | `Int?     @map("noe_origen_id")` |
| estado | noe_estado | `String   @default("notificada") @map("noe_estado") // notificada | confirmada | descartada` |
| observaciones | noe_observaciones | `String?  @map("noe_observaciones")` |
| creadoEn | noe_creado_en | `DateTime @default(now()) @map("noe_creado_en")` |

Relaciones confirmadas:

```prisma
persona           Persona? @relation(fields: [personaId], references: [id])
enfermedad EnfermedadNotificable @relation(fields: [enfermedadId], references: [id])
medico     Medico?               @relation(fields: [medicoId], references: [id])
```

## ConsentimientoProcedimiento → consentimientos_procedimiento

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cop_id | `Int       @id @default(autoincrement()) @map("cop_id")` |
| personaId | cop_persona_id | `Int?      @map("cop_persona_id")` |
| ci | cop_ci | `String    @map("cop_ci")` |
| paciente | cop_paciente | `String    @map("cop_paciente")` |
| origenTipo | cop_origen_tipo | `String    @map("cop_origen_tipo") // cirugia | procedimiento_invasivo` |
| origenId | cop_origen_id | `Int       @map("cop_origen_id")` |
| procedimientoDescripcion | cop_procedimiento_descripcion | `String    @map("cop_procedimiento_descripcion")` |
| riesgosExplicados | cop_riesgos_explicados | `String?   @map("cop_riesgos_explicados")` |
| medicoId | cop_medico_id | `Int?      @map("cop_medico_id")` |
| ciConfirmacion | cop_ci_confirmacion | `String?   @map("cop_ci_confirmacion")` |
| estado | cop_estado | `String    @default("pendiente") @map("cop_estado") // pendiente | otorgado | rechazado` |
| fechaOtorgado | cop_fecha_otorgado | `DateTime? @map("cop_fecha_otorgado")` |
| creadoEn | cop_creado_en | `DateTime  @default(now()) @map("cop_creado_en")` |

Relaciones confirmadas:

```prisma
persona                  Persona?  @relation(fields: [personaId], references: [id])
medico Medico? @relation(fields: [medicoId], references: [id])
```

## FichaGinecologica → fichas_ginecologicas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | fgi_id | `Int      @id @default(autoincrement()) @map("fgi_id")` |
| personaId | fgi_persona_id | `Int?     @map("fgi_persona_id")` |
| reservaId | fgi_reserva_id | `Int?     @map("fgi_reserva_id")` |
| notaConsultaId | fgi_nota_consulta_id | `Int?     @unique @map("fgi_nota_consulta_id")` |
| ci | fgi_ci | `String   @map("fgi_ci")` |
| paciente | fgi_paciente | `String   @map("fgi_paciente")` |
| fecha | fgi_fecha | `DateTime @default(now()) @map("fgi_fecha") @db.Date` |
| menarquiaEdad | fgi_menarquia_edad | `Int?      @map("fgi_menarquia_edad")` |
| fum | fgi_fum | `DateTime? @map("fgi_fum") @db.Date` |
| cicloDuracionDias | fgi_ciclo_duracion_dias | `Int?      @map("fgi_ciclo_duracion_dias")` |
| cicloFrecuenciaDias | fgi_ciclo_frecuencia_dias | `Int?      @map("fgi_ciclo_frecuencia_dias")` |
| cicloRegular | fgi_ciclo_regular | `Boolean?  @map("fgi_ciclo_regular")` |
| caracteristicasSangrado | fgi_caracteristicas_sangrado | `String?   @map("fgi_caracteristicas_sangrado")` |
| dismenorrea | fgi_dismenorrea | `String?   @map("fgi_dismenorrea")` |
| menopausia | fgi_menopausia | `Boolean?  @map("fgi_menopausia")` |
| edadMenopausia | fgi_edad_menopausia | `Int?      @map("fgi_edad_menopausia")` |
| metodoAnticonceptivo | fgi_metodo_anticonceptivo | `String?   @map("fgi_metodo_anticonceptivo")` |
| antecedentesGinecologicos | fgi_antecedentes_ginecologicos | `String?   @map("fgi_antecedentes_ginecologicos")` |
| antecedentesIts | fgi_antecedentes_its | `String?   @map("fgi_antecedentes_its")` |
| inspeccionGenital | fgi_inspeccion_genital | `String? @map("fgi_inspeccion_genital")` |
| especuloscopia | fgi_especuloscopia | `String? @map("fgi_especuloscopia")` |
| cuelloUterino | fgi_cuello_uterino | `String? @map("fgi_cuello_uterino")` |
| flujoVaginal | fgi_flujo_vaginal | `String? @map("fgi_flujo_vaginal")` |
| tactoVaginal | fgi_tacto_vaginal | `String? @map("fgi_tacto_vaginal")` |
| uteroAnexos | fgi_utero_anexos | `String? @map("fgi_utero_anexos")` |
| hallazgos | fgi_hallazgos | `String? @map("fgi_hallazgos")` |
| papFecha | fgi_pap_fecha | `DateTime? @map("fgi_pap_fecha") @db.Date` |
| papResultado | fgi_pap_resultado | `String?   @map("fgi_pap_resultado")` |
| hpvFecha | fgi_hpv_fecha | `DateTime? @map("fgi_hpv_fecha") @db.Date` |
| hpvResultado | fgi_hpv_resultado | `String?   @map("fgi_hpv_resultado")` |
| mamografiaFecha | fgi_mamografia_fecha | `DateTime? @map("fgi_mamografia_fecha") @db.Date` |
| mamografiaResultado | fgi_mamografia_resultado | `String?   @map("fgi_mamografia_resultado")` |
| procedimientos | fgi_procedimientos | `String?   @map("fgi_procedimientos")` |

Relaciones confirmadas:

```prisma
persona      Persona?      @relation(fields: [personaId], references: [id])
reserva      Reserva?      @relation(fields: [reservaId], references: [id])
notaConsulta NotaConsulta? @relation(fields: [notaConsultaId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([personaId, fecha])
```

## FichaObstetrica → fichas_obstetricas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | fob_id | `Int      @id @default(autoincrement()) @map("fob_id")` |
| personaId | fob_persona_id | `Int?     @map("fob_persona_id")` |
| reservaId | fob_reserva_id | `Int?     @map("fob_reserva_id")` |
| notaConsultaId | fob_nota_consulta_id | `Int?     @unique @map("fob_nota_consulta_id")` |
| ci | fob_ci | `String   @map("fob_ci")` |
| paciente | fob_paciente | `String   @map("fob_paciente")` |
| fecha | fob_fecha | `DateTime @default(now()) @map("fob_fecha") @db.Date` |
| gestaciones | fob_gestaciones | `Int?    @map("fob_gestaciones")` |
| partos | fob_partos | `Int?    @map("fob_partos")` |
| cesareas | fob_cesareas | `Int?    @map("fob_cesareas")` |
| abortos | fob_abortos | `Int?    @map("fob_abortos")` |
| hijosVivos | fob_hijos_vivos | `Int?    @map("fob_hijos_vivos")` |
| complicacionesPrevias | fob_complicaciones_previas | `String? @map("fob_complicaciones_previas")` |
| fum | fob_fum | `DateTime? @map("fob_fum") @db.Date` |
| edadGestacionalSemanas | fob_eg_semanas | `Int?      @map("fob_eg_semanas")` |
| edadGestacionalDias | fob_eg_dias | `Int?      @map("fob_eg_dias")` |
| fpp | fob_fpp | `DateTime? @map("fob_fpp") @db.Date` |
| tipoEmbarazo | fob_tipo_embarazo | `String?   @map("fob_tipo_embarazo")` |
| embarazoRiesgo | fob_embarazo_riesgo | `Boolean?  @map("fob_embarazo_riesgo")` |
| motivoRiesgo | fob_motivo_riesgo | `String?   @map("fob_motivo_riesgo")` |
| numeroControles | fob_numero_controles | `Int?      @map("fob_numero_controles")` |
| peso | fob_peso | `Float?   @map("fob_peso")` |
| presionArterial | fob_presion_arterial | `String?  @map("fob_presion_arterial")` |
| alturaUterina | fob_altura_uterina | `Float?   @map("fob_altura_uterina")` |
| frecuenciaCardiacaFetal | fob_fcf | `Int?     @map("fob_fcf")` |
| movimientosFetales | fob_movimientos_fetales | `Boolean? @map("fob_movimientos_fetales")` |
| presentacionFetal | fob_presentacion_fetal | `String?  @map("fob_presentacion_fetal")` |
| edema | fob_edema | `String?  @map("fob_edema")` |
| sangrado | fob_sangrado | `Boolean? @map("fob_sangrado")` |
| contracciones | fob_contracciones | `Boolean? @map("fob_contracciones")` |
| signosAlarma | fob_signos_alarma | `String?  @map("fob_signos_alarma")` |
| grupoRh | fob_grupo_rh | `String? @map("fob_grupo_rh")` |
| laboratorios | fob_laboratorios | `String? @map("fob_laboratorios")` |
| ecografia | fob_ecografia | `String? @map("fob_ecografia")` |
| tamizajes | fob_tamizajes | `String? @map("fob_tamizajes")` |

Relaciones confirmadas:

```prisma
persona      Persona?      @relation(fields: [personaId], references: [id])
reserva      Reserva?      @relation(fields: [reservaId], references: [id])
notaConsulta NotaConsulta? @relation(fields: [notaConsultaId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([personaId, fecha])
```

## FichaPediatrica → fichas_pediatricas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | fpe_id | `Int      @id @default(autoincrement()) @map("fpe_id")` |
| personaId | fpe_persona_id | `Int?     @map("fpe_persona_id")` |
| reservaId | fpe_reserva_id | `Int?     @map("fpe_reserva_id")` |
| notaConsultaId | fpe_nota_consulta_id | `Int?     @unique @map("fpe_nota_consulta_id")` |
| ci | fpe_ci | `String   @map("fpe_ci")` |
| paciente | fpe_paciente | `String   @map("fpe_paciente")` |
| fecha | fpe_fecha | `DateTime @default(now()) @map("fpe_fecha") @db.Date` |
| desarrolloMotor | fpe_desarrollo_motor | `String? @map("fpe_desarrollo_motor")` |
| desarrolloLenguaje | fpe_desarrollo_lenguaje | `String? @map("fpe_desarrollo_lenguaje")` |
| desarrolloSocial | fpe_desarrollo_social | `String? @map("fpe_desarrollo_social")` |
| desarrolloCognitivo | fpe_desarrollo_cognitivo | `String? @map("fpe_desarrollo_cognitivo")` |
| hitosAlcanzados | fpe_hitos_alcanzados | `String? @map("fpe_hitos_alcanzados")` |
| lactancia | fpe_lactancia | `String? @map("fpe_lactancia")` |
| alimentacionComplementaria | fpe_alimentacion_complementaria | `String? @map("fpe_alimentacion_complementaria")` |
| alimentacionActual | fpe_alimentacion_actual | `String? @map("fpe_alimentacion_actual")` |
| evaluacionNutricional | fpe_evaluacion_nutricional | `String? @map("fpe_evaluacion_nutricional")` |
| prematuridad | fpe_prematuridad | `Boolean? @map("fpe_prematuridad")` |
| semanasGestacionNacer | fpe_semanas_gestacion_nacer | `Int?     @map("fpe_semanas_gestacion_nacer")` |
| pesoNacer | fpe_peso_nacer | `Float?   @map("fpe_peso_nacer")` |
| complicacionesNeonatales | fpe_complicaciones_neonatales | `String?  @map("fpe_complicaciones_neonatales")` |
| hospitalizaciones | fpe_hospitalizaciones | `String?  @map("fpe_hospitalizaciones")` |
| responsableNombre | fpe_responsable_nombre | `String? @map("fpe_responsable_nombre")` |
| responsableParentesco | fpe_responsable_parentesco | `String? @map("fpe_responsable_parentesco")` |

Relaciones confirmadas:

```prisma
persona      Persona?      @relation(fields: [personaId], references: [id])
reserva      Reserva?      @relation(fields: [reservaId], references: [id])
notaConsulta NotaConsulta? @relation(fields: [notaConsultaId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([personaId, fecha])
```

## FichaOftalmologica → fichas_oftalmologicas

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | fof_id | `Int      @id @default(autoincrement()) @map("fof_id")` |
| personaId | fof_persona_id | `Int?     @map("fof_persona_id")` |
| reservaId | fof_reserva_id | `Int?     @map("fof_reserva_id")` |
| notaConsultaId | fof_nota_consulta_id | `Int?     @unique @map("fof_nota_consulta_id")` |
| ci | fof_ci | `String   @map("fof_ci")` |
| paciente | fof_paciente | `String   @map("fof_paciente")` |
| fecha | fof_fecha | `DateTime @default(now()) @map("fof_fecha") @db.Date` |
| avScOd | fof_av_sc_od | `String? @map("fof_av_sc_od")` |
| avScOi | fof_av_sc_oi | `String? @map("fof_av_sc_oi")` |
| avCcOd | fof_av_cc_od | `String? @map("fof_av_cc_od")` |
| avCcOi | fof_av_cc_oi | `String? @map("fof_av_cc_oi")` |
| esferaOd | fof_esfera_od | `Float? @map("fof_esfera_od")` |
| cilindroOd | fof_cilindro_od | `Float? @map("fof_cilindro_od")` |
| ejeOd | fof_eje_od | `Int?   @map("fof_eje_od")` |
| adicionOd | fof_adicion_od | `Float? @map("fof_adicion_od")` |
| esferaOi | fof_esfera_oi | `Float? @map("fof_esfera_oi")` |
| cilindroOi | fof_cilindro_oi | `Float? @map("fof_cilindro_oi")` |
| ejeOi | fof_eje_oi | `Int?   @map("fof_eje_oi")` |
| adicionOi | fof_adicion_oi | `Float? @map("fof_adicion_oi")` |
| distanciaPupilar | fof_distancia_pupilar | `Float? @map("fof_distancia_pupilar")` |
| examenOd | fof_examen_od | `Json @default("{}") @map("fof_examen_od")` |
| examenOi | fof_examen_oi | `Json @default("{}") @map("fof_examen_oi")` |
| pioOd | fof_pio_od | `Float?  @map("fof_pio_od")` |
| pioOi | fof_pio_oi | `Float?  @map("fof_pio_oi")` |
| pioMetodo | fof_pio_metodo | `String? @map("fof_pio_metodo")` |
| movimientosOculares | fof_movimientos_oculares | `String?  @map("fof_movimientos_oculares")` |
| alineacion | fof_alineacion | `String?  @map("fof_alineacion")` |
| diplopia | fof_diplopia | `Boolean? @map("fof_diplopia")` |
| camposVisuales | fof_campos_visuales | `String?  @map("fof_campos_visuales")` |
| diagnosticoLateralidad | fof_diagnostico_lateralidad | `String? @map("fof_diagnostico_lateralidad")` |
| diagnosticoDetalle | fof_diagnostico_detalle | `String? @map("fof_diagnostico_detalle")` |

Relaciones confirmadas:

```prisma
persona      Persona?      @relation(fields: [personaId], references: [id])
reserva      Reserva?      @relation(fields: [reservaId], references: [id])
notaConsulta NotaConsulta? @relation(fields: [notaConsultaId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([personaId, fecha])
```

## PlanillaSalarios → planillas_salarios

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| codigoTramite | codigoTramite | `String? @unique` |
| portalDatos | portalDatos | `Json?` |
| presentadaEn | presentadaEn | `DateTime?` |
| clavePresentacion | clavePresentacion | `String? @unique` |
| versionPortal | versionPortal | `Int @default(0)` |
| id | pls_id | `Int      @id @default(autoincrement()) @map("pls_id")` |
| empresaId | pls_empresa_id | `Int      @map("pls_empresa_id")` |
| periodoGestion | pls_periodo_gestion | `Int      @map("pls_periodo_gestion")` |
| periodoMes | pls_periodo_mes | `Int      @map("pls_periodo_mes")` |
| fechaPresentacion | pls_fecha_presentacion | `DateTime @map("pls_fecha_presentacion") @db.Date` |
| numeroEmpleados | pls_numero_empleados | `Int      @map("pls_numero_empleados")` |
| tipoPlanilla | pls_tipo_planilla | `String   @map("pls_tipo_planilla")` |
| estado | pls_estado | `String   @default("BORRADOR") @map("pls_estado")` |
| totalAporte | pls_total_aporte | `Decimal  @default(0) @map("pls_total_aporte") @db.Decimal(14, 2)` |
| observaciones | pls_observaciones | `String?  @map("pls_observaciones")` |
| usuarioRegistroId | pls_usuario_registro_id | `Int?    @map("pls_usuario_registro_id")` |
| creadoEn | pls_creado_en | `DateTime @default(now()) @map("pls_creado_en")` |
| actualizadoEn | pls_actualizado_en | `DateTime @updatedAt @map("pls_actualizado_en")` |

Relaciones confirmadas:

```prisma
empresa         Empresa            @relation(fields: [empresaId], references: [id])
detalles        DetalleAporte[]
matrizControl   MatrizControlAportes?
liquidaciones   LiquidacionMora[]
sancion         SancionPlanilla?
declaracionesGestion DeclaracionGestion[]
```

Claves compuestas e índices explícitos:

```prisma
@@unique([empresaId, periodoGestion, periodoMes])
@@index([empresaId, estado])
```

## DetalleAporte → detalles_aporte

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | dap_id | `Int     @id @default(autoincrement()) @map("dap_id")` |
| planillaId | dap_planilla_id | `Int     @map("dap_planilla_id")` |
| ciTrabajador | dap_ci_trabajador | `String? @map("dap_ci_trabajador")` |
| nombreTrabajador | dap_nombre_trabajador | `String? @map("dap_nombre_trabajador")` |
| totalGanado | dap_total_ganado | `Decimal @map("dap_total_ganado") @db.Decimal(14, 2)` |
| haberBasico | dap_haber_basico | `Decimal @map("dap_haber_basico") @db.Decimal(14, 2)` |
| smnVigente | dap_smn_vigente | `Decimal @default(3300.00) @map("dap_smn_vigente") @db.Decimal(14, 2)` |
| esPlanillaDiferencia | dap_es_planilla_diferencia | `Boolean @default(false) @map("dap_es_planilla_diferencia")` |
| baseCalculo | dap_base_calculo | `Decimal @map("dap_base_calculo") @db.Decimal(14, 2)` |
| porcentajeAporte | dap_porcentaje_aporte | `Decimal @map("dap_porcentaje_aporte") @db.Decimal(5, 2)` |
| montoAporte | dap_monto_aporte | `Decimal @map("dap_monto_aporte") @db.Decimal(14, 2)` |
| cargo | dap_cargo | `String? @map("dap_cargo")` |
| observacion | dap_observacion | `String? @map("dap_observacion")` |

Relaciones confirmadas:

```prisma
planilla PlanillaSalarios @relation(fields: [planillaId], references: [id], onDelete: Cascade)
```

Claves compuestas e índices explícitos:

```prisma
@@index([planillaId])
```

## MatrizControlAportes → matriz_control_aportes

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | mca_id | `Int      @id @default(autoincrement()) @map("mca_id")` |
| empresaId | mca_empresa_id | `Int      @map("mca_empresa_id")` |
| periodoGestion | mca_periodo_gestion | `Int      @map("mca_periodo_gestion")` |
| periodoMes | mca_periodo_mes | `Int      @map("mca_periodo_mes")` |
| estadoAporte | mca_estado_aporte | `String   @default("PENDIENTE") @map("mca_estado_aporte")` |
| fechaVencimiento | mca_fecha_vencimiento | `DateTime @map("mca_fecha_vencimiento") @db.Date` |
| fechaPago | mca_fecha_pago | `DateTime? @map("mca_fecha_pago") @db.Date` |
| planillaSalariosId | mca_planilla_salarios_id | `Int?    @unique @map("mca_planilla_salarios_id")` |
| montoAdeudado | mca_monto_adeudado | `Decimal  @default(0) @map("mca_monto_adeudado") @db.Decimal(14, 2)` |
| observaciones | mca_observaciones | `String?  @map("mca_observaciones")` |
| creadoEn | mca_creado_en | `DateTime @default(now()) @map("mca_creado_en")` |
| actualizadoEn | mca_actualizado_en | `DateTime @updatedAt @map("mca_actualizado_en")` |

Relaciones confirmadas:

```prisma
empresa         Empresa           @relation(fields: [empresaId], references: [id])
planillaSalarios PlanillaSalarios? @relation(fields: [planillaSalariosId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@unique([empresaId, periodoGestion, periodoMes])
@@index([empresaId, estadoAporte])
```

## LiquidacionMora → liquidaciones_mora

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | lqm_id | `Int      @id @default(autoincrement()) @map("lqm_id")` |
| planillaSalariosId | lqm_planilla_salarios_id | `Int      @map("lqm_planilla_salarios_id")` |
| fechaLiquidacion | lqm_fecha_liquidacion | `DateTime @default(now()) @map("lqm_fecha_liquidacion") @db.Date` |
| ufvVencimiento | lqm_ufv_vencimiento | `Decimal  @map("lqm_ufv_vencimiento") @db.Decimal(14, 6)` |
| ufvLiquidacion | lqm_ufv_liquidacion | `Decimal  @map("lqm_ufv_liquidacion") @db.Decimal(14, 6)` |
| factorUfv | lqm_factor_ufv | `Decimal  @map("lqm_factor_ufv") @db.Decimal(14, 8)` |
| montoOriginal | lqm_monto_original | `Decimal  @map("lqm_monto_original") @db.Decimal(14, 2)` |
| montoActualizadoUfv | lqm_monto_actualizado_ufv | `Decimal  @map("lqm_monto_actualizado_ufv") @db.Decimal(14, 2)` |
| diasMora | lqm_dias_mora | `Int      @map("lqm_dias_mora")` |
| tasaInteresBcb | lqm_tasa_interes_bcb | `Decimal  @map("lqm_tasa_interes_bcb") @db.Decimal(7, 4)` |
| interesesMora | lqm_intereses_mora | `Decimal  @map("lqm_intereses_mora") @db.Decimal(14, 2)` |
| multaSobreIntereses | lqm_multa_sobre_intereses | `Decimal  @map("lqm_multa_sobre_intereses") @db.Decimal(14, 2)` |
| totalLiquidado | lqm_total_liquidado | `Decimal  @map("lqm_total_liquidado") @db.Decimal(14, 2)` |
| estado | lqm_estado | `String   @default("CALCULADA") @map("lqm_estado")` |
| observaciones | lqm_observaciones | `String?  @map("lqm_observaciones")` |
| usuarioId | lqm_usuario_id | `Int?     @map("lqm_usuario_id")` |
| creadoEn | lqm_creado_en | `DateTime @default(now()) @map("lqm_creado_en")` |

Relaciones confirmadas:

```prisma
planillaSalarios PlanillaSalarios @relation(fields: [planillaSalariosId], references: [id])
notasAviso       NotaAviso[]
notasCargo       NotaCargo[]
```

Claves compuestas e índices explícitos:

```prisma
@@index([planillaSalariosId, estado])
```

## SancionPlanilla → sanciones_planilla

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | spl_id | `Int      @id @default(autoincrement()) @map("spl_id")` |
| planillaSalariosId | spl_planilla_salarios_id | `Int      @unique @map("spl_planilla_salarios_id")` |
| fechaLimitePresentacion | spl_fecha_limite_presentacion | `DateTime @map("spl_fecha_limite_presentacion") @db.Date` |
| fechaPresentacion | spl_fecha_presentacion | `DateTime @map("spl_fecha_presentacion") @db.Date` |
| mesesAtraso | spl_meses_atraso | `Int      @map("spl_meses_atraso")` |
| montoBase | spl_monto_base | `Decimal  @map("spl_monto_base") @db.Decimal(14, 2)` |
| montoMulta | spl_monto_multa | `Decimal  @map("spl_monto_multa") @db.Decimal(14, 2)` |
| estado | spl_estado | `String   @default("PENDIENTE") @map("spl_estado")` |
| observaciones | spl_observaciones | `String?  @map("spl_observaciones")` |
| creadoEn | spl_creado_en | `DateTime @default(now()) @map("spl_creado_en")` |

Relaciones confirmadas:

```prisma
planillaSalarios PlanillaSalarios @relation(fields: [planillaSalariosId], references: [id])
```

## NotaAviso → notas_aviso

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | nav_id | `Int      @id @default(autoincrement()) @map("nav_id")` |
| empresaId | nav_empresa_id | `Int      @map("nav_empresa_id")` |
| liquidacionMoraId | nav_liquidacion_mora_id | `Int?     @map("nav_liquidacion_mora_id")` |
| numeroNota | nav_numero_nota | `String   @unique @map("nav_numero_nota")` |
| fechaEmision | nav_fecha_emision | `DateTime @map("nav_fecha_emision") @db.Date` |
| fechaVencimiento | nav_fecha_vencimiento | `DateTime @map("nav_fecha_vencimiento") @db.Date` |
| montoNotificado | nav_monto_notificado | `Decimal  @map("nav_monto_notificado") @db.Decimal(14, 2)` |
| estado | nav_estado | `String   @default("EMITIDA") @map("nav_estado")` |
| periodosDeudores | nav_periodos_deudores | `String?  @map("nav_periodos_deudores")` |
| observaciones | nav_observaciones | `String?  @map("nav_observaciones")` |
| usuarioId | nav_usuario_id | `Int?     @map("nav_usuario_id")` |
| creadoEn | nav_creado_en | `DateTime @default(now()) @map("nav_creado_en")` |

Relaciones confirmadas:

```prisma
empresa         Empresa          @relation(fields: [empresaId], references: [id])
liquidacionMora LiquidacionMora? @relation(fields: [liquidacionMoraId], references: [id])
notaCargo       NotaCargo?
```

Claves compuestas e índices explícitos:

```prisma
@@index([empresaId, estado])
```

## NotaCargo → notas_cargo

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | nca_id | `Int      @id @default(autoincrement()) @map("nca_id")` |
| empresaId | nca_empresa_id | `Int      @map("nca_empresa_id")` |
| liquidacionMoraId | nca_liquidacion_mora_id | `Int?     @map("nca_liquidacion_mora_id")` |
| notaAvisoId | nca_nota_aviso_id | `Int?     @unique @map("nca_nota_aviso_id")` |
| numeroNota | nca_numero_nota | `String   @unique @map("nca_numero_nota")` |
| fechaEmision | nca_fecha_emision | `DateTime @map("nca_fecha_emision") @db.Date` |
| montoBase | nca_monto_base | `Decimal  @map("nca_monto_base") @db.Decimal(14, 2)` |
| recargo3Pct | nca_recargo_3pct | `Decimal  @map("nca_recargo_3pct") @db.Decimal(14, 2)` |
| totalConRecargo | nca_total_con_recargo | `Decimal  @map("nca_total_con_recargo") @db.Decimal(14, 2)` |
| estado | nca_estado | `String   @default("EMITIDA") @map("nca_estado")` |
| observaciones | nca_observaciones | `String?  @map("nca_observaciones")` |
| usuarioId | nca_usuario_id | `Int?     @map("nca_usuario_id")` |
| creadoEn | nca_creado_en | `DateTime @default(now()) @map("nca_creado_en")` |

Relaciones confirmadas:

```prisma
empresa          Empresa          @relation(fields: [empresaId], references: [id])
liquidacionMora  LiquidacionMora? @relation(fields: [liquidacionMoraId], references: [id])
notaAviso        NotaAviso?       @relation(fields: [notaAvisoId], references: [id])
informeCoactivo  InformeCoactivo?
```

Claves compuestas e índices explícitos:

```prisma
@@index([empresaId, estado])
```

## InformeCoactivo → informes_coactivos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | ipc_id | `Int      @id @default(autoincrement()) @map("ipc_id")` |
| empresaId | ipc_empresa_id | `Int      @map("ipc_empresa_id")` |
| notaCargoId | ipc_nota_cargo_id | `Int?     @unique @map("ipc_nota_cargo_id")` |
| numeroInforme | ipc_numero_informe | `String   @unique @map("ipc_numero_informe")` |
| fechaEmision | ipc_fecha_emision | `DateTime @map("ipc_fecha_emision") @db.Date` |
| montoCoactivo | ipc_monto_coactivo | `Decimal  @map("ipc_monto_coactivo") @db.Decimal(14, 2)` |
| estadoProceso | ipc_estado_proceso | `String   @default("EN_PROCESO") @map("ipc_estado_proceso")` |
| detallePeriodos | ipc_detalle_periodos | `String?  @map("ipc_detalle_periodos")` |
| observaciones | ipc_observaciones | `String?  @map("ipc_observaciones")` |
| abogadoId | ipc_abogado_id | `Int?     @map("ipc_abogado_id")` |
| usuarioId | ipc_usuario_id | `Int?     @map("ipc_usuario_id")` |
| creadoEn | ipc_creado_en | `DateTime @default(now()) @map("ipc_creado_en")` |
| actualizadoEn | ipc_actualizado_en | `DateTime @updatedAt @map("ipc_actualizado_en")` |

Relaciones confirmadas:

```prisma
empresa    Empresa    @relation(fields: [empresaId], references: [id])
notaCargo  NotaCargo? @relation(fields: [notaCargoId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([empresaId, estadoProceso])
```

## ConvenioPago → convenios_pago

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cvp_id | `Int      @id @default(autoincrement()) @map("cvp_id")` |
| empresaId | cvp_empresa_id | `Int      @map("cvp_empresa_id")` |
| numeroConvenio | cvp_numero_convenio | `String   @unique @map("cvp_numero_convenio")` |
| fechaSuscripcion | cvp_fecha_suscripcion | `DateTime @map("cvp_fecha_suscripcion") @db.Date` |
| montoTotal | cvp_monto_total | `Decimal  @map("cvp_monto_total") @db.Decimal(14, 2)` |
| cuotaInicial | cvp_cuota_inicial | `Decimal  @map("cvp_cuota_inicial") @db.Decimal(14, 2)` |
| saldoInsoluto | cvp_saldo_insoluto | `Decimal  @map("cvp_saldo_insoluto") @db.Decimal(14, 2)` |
| numeroCuotas | cvp_numero_cuotas | `Int      @map("cvp_numero_cuotas")` |
| tasaInteresMensual | cvp_tasa_interes_mensual | `Decimal  @default(1.00) @map("cvp_tasa_interes_mensual") @db.Decimal(5, 2)` |
| estado | cvp_estado | `String   @default("VIGENTE") @map("cvp_estado")` |
| cuotasIncumplidas | cvp_cuotas_incumplidas | `Int      @default(0) @map("cvp_cuotas_incumplidas")` |
| aportesCorreientesAlDia | cvp_aportes_corrientes_al_dia | `Boolean @default(true) @map("cvp_aportes_corrientes_al_dia")` |
| observaciones | cvp_observaciones | `String?  @map("cvp_observaciones")` |
| usuarioId | cvp_usuario_id | `Int?     @map("cvp_usuario_id")` |
| creadoEn | cvp_creado_en | `DateTime @default(now()) @map("cvp_creado_en")` |
| actualizadoEn | cvp_actualizado_en | `DateTime @updatedAt @map("cvp_actualizado_en")` |

Relaciones confirmadas:

```prisma
empresa Empresa        @relation(fields: [empresaId], references: [id])
cuotas  CuotaConvenio[]
```

Claves compuestas e índices explícitos:

```prisma
@@index([empresaId, estado])
```

## CuotaConvenio → cuotas_convenio

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | cuc_id | `Int      @id @default(autoincrement()) @map("cuc_id")` |
| convenioId | cuc_convenio_id | `Int      @map("cuc_convenio_id")` |
| numeroCuota | cuc_numero_cuota | `Int      @map("cuc_numero_cuota")` |
| fechaVencimiento | cuc_fecha_vencimiento | `DateTime @map("cuc_fecha_vencimiento") @db.Date` |
| saldoInicialCuota | cuc_saldo_inicial_cuota | `Decimal @map("cuc_saldo_inicial_cuota") @db.Decimal(14, 2)` |
| interesCuota | cuc_interes_cuota | `Decimal  @map("cuc_interes_cuota") @db.Decimal(14, 2)` |
| capitalCuota | cuc_capital_cuota | `Decimal  @map("cuc_capital_cuota") @db.Decimal(14, 2)` |
| totalCuota | cuc_total_cuota | `Decimal  @map("cuc_total_cuota") @db.Decimal(14, 2)` |
| estado | cuc_estado | `String   @default("PENDIENTE") @map("cuc_estado")` |
| fechaPago | cuc_fecha_pago | `DateTime? @map("cuc_fecha_pago") @db.Date` |
| montoPagado | cuc_monto_pagado | `Decimal?  @map("cuc_monto_pagado") @db.Decimal(14, 2)` |
| observaciones | cuc_observaciones | `String?   @map("cuc_observaciones")` |

Relaciones confirmadas:

```prisma
convenio ConvenioPago @relation(fields: [convenioId], references: [id], onDelete: Cascade)
```

Claves compuestas e índices explícitos:

```prisma
@@unique([convenioId, numeroCuota])
@@index([convenioId, estado])
```

## BloqueoMora → bloqueos_mora

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | blm_id | `Int      @id @default(autoincrement()) @map("blm_id")` |
| empresaId | blm_empresa_id | `Int      @map("blm_empresa_id")` |
| fechaInicio | blm_fecha_inicio | `DateTime @map("blm_fecha_inicio") @db.Date` |
| fechaFin | blm_fecha_fin | `DateTime? @map("blm_fecha_fin") @db.Date` |
| estado | blm_estado | `String   @default("ACTIVO") @map("blm_estado")` |
| soloEmergencias | blm_solo_emergencias | `Boolean  @default(true) @map("blm_solo_emergencias")` |
| motivoBloqueo | blm_motivo_bloqueo | `String?  @map("blm_motivo_bloqueo")` |
| motivoLevantamiento | blm_motivo_levantamiento | `String? @map("blm_motivo_levantamiento")` |
| usuarioActivaId | blm_usuario_activa_id | `Int?     @map("blm_usuario_activa_id")` |
| usuarioLevantaId | blm_usuario_levanta_id | `Int?     @map("blm_usuario_levanta_id")` |
| creadoEn | blm_creado_en | `DateTime @default(now()) @map("blm_creado_en")` |
| actualizadoEn | blm_actualizado_en | `DateTime @updatedAt @map("blm_actualizado_en")` |

Relaciones confirmadas:

```prisma
empresa Empresa @relation(fields: [empresaId], references: [id])
```

Claves compuestas e índices explícitos:

```prisma
@@index([empresaId, estado])
```

## CotizacionUfv → cotizaciones_ufv

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | ufv_id | `Int      @id @default(autoincrement()) @map("ufv_id")` |
| fecha | ufv_fecha | `DateTime @unique @map("ufv_fecha") @db.Date` |
| valor | ufv_valor | `Decimal  @map("ufv_valor") @db.Decimal(14, 6)` |
| fuente | ufv_fuente | `String   @default("BCB") @map("ufv_fuente")` |
| creadoEn | ufv_creado_en | `DateTime @default(now()) @map("ufv_creado_en")` |
| actualizadoEn | ufv_actualizado_en | `DateTime @updatedAt @map("ufv_actualizado_en")` |

Claves compuestas e índices explícitos:

```prisma
@@index([fecha])
```

## DeclaracionGestion → gestion_declaraciones

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | id | `String @id @default(uuid())` |
| envioId | envioId | `String @unique` |
| codigo | codigo | `String? @unique` |
| empresaId | empresaId | `Int` |
| planillaId | planillaId | `Int?` |
| periodo | periodo | `String` |
| recibidoEn | recibidoEn | `DateTime` |
| diaPresentacion | diaPresentacion | `String` |
| fechaLimite | fechaLimite | `String` |
| fueraPlazo | fueraPlazo | `Boolean @default(false)` |
| estado | estado | `String @default("PENDIENTE")` |
| revision | revision | `Int @default(0)` |
| total | total | `Decimal @db.Decimal(14, 2)` |
| datos | datos | `Json` |
| pagoVerificado | pagoVerificado | `Json?` |

Relaciones confirmadas:

```prisma
empresa Empresa @relation(fields: [empresaId], references: [id], onDelete: Restrict)
planilla PlanillaSalarios? @relation(fields: [planillaId], references: [id], onDelete: Restrict)
documentos DocumentoGestion[]
verificaciones VerificacionGestion[]
decision DecisionGestion?
eventos EventoGestion[]
```

Claves compuestas e índices explícitos:

```prisma
@@index([estado, recibidoEn])
@@index([estado, fueraPlazo, recibidoEn])
@@index([empresaId, periodo, recibidoEn])
@@index([planillaId])
```

## DocumentoGestion → gestion_documentos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | id | `String @id @default(uuid())` |
| declaracionId | declaracionId | `String` |
| tipo | tipo | `String` |
| origen | origen | `String` |
| nombre | nombre | `String` |
| mime | mime | `String` |
| sha256 | sha256 | `String` |
| contenido | contenido | `Bytes` |
| usuarioId | usuarioId | `Int?` |
| creadoEn | creadoEn | `DateTime @default(now())` |

Relaciones confirmadas:

```prisma
declaracion DeclaracionGestion @relation(fields: [declaracionId], references: [id], onDelete: Restrict)
```

Claves compuestas e índices explícitos:

```prisma
@@unique([declaracionId, tipo, sha256])
```

## VerificacionGestion → gestion_verificaciones

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| faltante | faltante | `Boolean @default(false)` |
| id | id | `String @id @default(uuid())` |
| declaracionId | declaracionId | `String` |
| tipo | tipo | `String` |
| verificado | verificado | `Boolean` |
| inconsistencia | inconsistencia | `Boolean @default(false)` |
| observaciones | observaciones | `String` |
| usuarioId | usuarioId | `Int` |
| funcionario | funcionario | `String` |
| fecha | fecha | `DateTime @default(now())` |

Relaciones confirmadas:

```prisma
declaracion DeclaracionGestion @relation(fields: [declaracionId], references: [id], onDelete: Restrict)
```

Claves compuestas e índices explícitos:

```prisma
@@index([declaracionId, tipo, fecha])
```

## DecisionGestion → gestion_decisiones

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | id | `String @id @default(uuid())` |
| declaracionId | declaracionId | `String @unique` |
| claveOperacion | claveOperacion | `String @unique` |
| tipo | tipo | `String` |
| usuarioId | usuarioId | `Int` |
| funcionario | funcionario | `String` |
| fecha | fecha | `DateTime @default(now())` |
| motivo | motivo | `String` |
| checklist | checklist | `Json` |

Relaciones confirmadas:

```prisma
declaracion DeclaracionGestion @relation(fields: [declaracionId], references: [id], onDelete: Restrict)
recibo ReciboGestion?
```

## ReciboGestion → gestion_recibos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | id | `String @id @default(uuid())` |
| decisionId | decisionId | `String @unique` |
| numero | numero | `String @unique` |
| fecha | fecha | `DateTime @default(now())` |
| total | total | `Decimal @db.Decimal(14, 2)` |
| contenido | contenido | `Bytes?` |
| datos | datos | `Json?` |
| sello | sello | `String?` |
| complementaria | complementaria | `Bytes?` |
| numeroComplementaria | numeroComplementaria | `String? @unique` |

Relaciones confirmadas:

```prisma
decision DecisionGestion @relation(fields: [decisionId], references: [id], onDelete: Restrict)
```

## EventoGestion → gestion_eventos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| id | id | `String @id @default(uuid())` |
| declaracionId | declaracionId | `String?` |
| usuarioId | usuarioId | `Int?` |
| operacion | operacion | `String` |
| resultado | resultado | `String` |
| fecha | fecha | `DateTime @default(now())` |

Relaciones confirmadas:

```prisma
declaracion DeclaracionGestion? @relation(fields: [declaracionId], references: [id], onDelete: Restrict)
```

Claves compuestas e índices explícitos:

```prisma
@@index([declaracionId, fecha])
```

## AccesoPortal → portal_accesos

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| empresaId | empresaId | `Int @id` |
| numeroPatronal | numeroPatronal | `String @unique` |
| passwordHash | passwordHash | `String` |
| debeCambiarPassword | debeCambiarPassword | `Boolean @default(true)` |
| activo | activo | `Boolean @default(true)` |
| version | version | `Int @default(1)` |

Relaciones confirmadas:

```prisma
empresa Empresa @relation(fields: [empresaId], references: [id], onDelete: Restrict)
```

## SincronizacionPortal → portal_sincronizacion

| Campo Prisma | Columna física | Tipo y restricciones declaradas |
|---|---|---|
| empresaId | empresaId | `Int @id` |
| version | version | `BigInt @default(0)` |

## Migraciones versionadas

Existencia de archivos; no implica que estén aplicados al entorno destino.

- `20260911180053_fase0_fundaciones`
- `20260911180921_fase1_catalogos_base`
- `20260911181802_fase2_reservas_farmacia_almacenes`
- `20260911184716_fase3_internacion_emergencias_quirurgico_lab_imagen_uti`
- `20260911185830_fase4_asuss_seguridad_adjuntos`
- `20260911194953_fase5_grupo_modulo_split_imagenologia`
- `20260911202422_fase6_ambulancias_hl7`
- `20260911231333_ambulancias_gps`
- `20260911232907_coherencia_fixes`
- `20260911234138_trabajo_social`
- `20260912000303_dicom_hie`
- `20260912001730_pipelines_lab_imagen_farmacia`
- `20260912003328_remision_farmacia_destino`
- `20260912033628_medico_linkage`
- `20260912041426_quirurgico_nota_operatoria`
- `20260912100000_atencion_emergencia_fields`
- `20260912123443_relaciones_medico_almacen_fks`
- `20260912123500_notas_consulta`
- `20260912125810_reserva_unique_medico_fecha_hora`
- `20260912133423_hl7_mllp_config`
- `20260912140506_dicom_stow_wado`
- `20260912140511_dicom_stow_wado`
- `20260912142823_eventos_dicom`
- `20260912150410_otros_modulos_emr`
- `20260912180931_servicios_ambulancia`
- `20260913131829_ci_complemento`
- `20260913141637_planificacion_medica`
- `20260922160043_afiliacion_normativa_asuss`
- `20260922214233_especialidad_codigo`
- `20260922214537_odontologia_vinculo_atencion`
- `20260922231304_fichas_especialidad`
- `20260924195029_matricula_asegurado`
- `20260925163342_empresa_licencia_representante`
- `20260925170002_planillas_cotizacion`
- `20260925200811_persona_telefono_movil`
- `20260925202112_afiliacion_condicion_detalle`
- `20260925204818_afiliacion_total_ganado`
- `20260928155136_bajas`
- `20261019164200_add_cotizaciones_mora_csc`
- `20261111120000_gestion_planillas_documental`
- `20261112090000_integracion_portal`
- `20261112100000_proteger_presentacion`
- `20261113090000_confiabilidad_portal`

## Comprobación local de catálogo

No se pudo completar la conexión local de sólo lectura (código: CONEXION_NO_DISPONIBLE). El inventario confirma el esquema y las migraciones versionadas; el despliegue y los datos reales quedan pendientes de comprobación. No se inició ningún servicio ni se ejecutaron migraciones.
