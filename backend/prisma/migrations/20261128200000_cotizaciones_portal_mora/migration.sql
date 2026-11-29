-- DropForeignKey
ALTER TABLE "accesos_api" DROP CONSTRAINT "sede_accesos_api_fk";

-- DropForeignKey
ALTER TABLE "activos_areas" DROP CONSTRAINT "sede_activos_areas_fk";

-- DropForeignKey
ALTER TABLE "activos_asignaciones" DROP CONSTRAINT "sede_activos_asignaciones_fk";

-- DropForeignKey
ALTER TABLE "activos_custodios" DROP CONSTRAINT "sede_activos_custodios_fk";

-- DropForeignKey
ALTER TABLE "activos_fijos" DROP CONSTRAINT "sede_activos_fijos_fk";

-- DropForeignKey
ALTER TABLE "activos_salidas" DROP CONSTRAINT "sede_activos_salidas_fk";

-- DropForeignKey
ALTER TABLE "activos_zonas" DROP CONSTRAINT "sede_activos_zonas_fk";

-- DropForeignKey
ALTER TABLE "afiliaciones" DROP CONSTRAINT "sede_afiliaciones_fk";

-- DropForeignKey
ALTER TABLE "alergias_paciente" DROP CONSTRAINT "sede_alergias_paciente_fk";

-- DropForeignKey
ALTER TABLE "almacenes" DROP CONSTRAINT "sede_almacenes_fk";

-- DropForeignKey
ALTER TABLE "altas_medicas" DROP CONSTRAINT "sede_altas_medicas_fk";

-- DropForeignKey
ALTER TABLE "ambulancia_programacion" DROP CONSTRAINT "sede_ambulancia_programacion_fk";

-- DropForeignKey
ALTER TABLE "ambulancias" DROP CONSTRAINT "sede_ambulancias_fk";

-- DropForeignKey
ALTER TABLE "antecedentes_paciente" DROP CONSTRAINT "sede_antecedentes_paciente_fk";

-- DropForeignKey
ALTER TABLE "api_tokens" DROP CONSTRAINT "sede_api_tokens_fk";

-- DropForeignKey
ALTER TABLE "aplicaciones_vacuna" DROP CONSTRAINT "sede_aplicaciones_vacuna_fk";

-- DropForeignKey
ALTER TABLE "archivos_adjuntos" DROP CONSTRAINT "sede_archivos_adjuntos_fk";

-- DropForeignKey
ALTER TABLE "asignaciones_dieta" DROP CONSTRAINT "sede_asignaciones_dieta_fk";

-- DropForeignKey
ALTER TABLE "asignaciones_vehiculo" DROP CONSTRAINT "sede_asignaciones_vehiculo_fk";

-- DropForeignKey
ALTER TABLE "auditoria_afiliacion" DROP CONSTRAINT "sede_auditoria_afiliacion_fk";

-- DropForeignKey
ALTER TABLE "ausencias" DROP CONSTRAINT "sede_ausencias_fk";

-- DropForeignKey
ALTER TABLE "ausencias_laborales" DROP CONSTRAINT "sede_ausencias_laborales_fk";

-- DropForeignKey
ALTER TABLE "bajas" DROP CONSTRAINT "sede_bajas_fk";

-- DropForeignKey
ALTER TABLE "bajas_cabecera" DROP CONSTRAINT "sede_bajas_cabecera_fk";

-- DropForeignKey
ALTER TABLE "bajas_detalle" DROP CONSTRAINT "sede_bajas_detalle_fk";

-- DropForeignKey
ALTER TABLE "bitacora_almacen" DROP CONSTRAINT "sede_bitacora_almacen_fk";

-- DropForeignKey
ALTER TABLE "caf_articulos" DROP CONSTRAINT "sede_caf_articulos_fk";

-- DropForeignKey
ALTER TABLE "caf_cajas" DROP CONSTRAINT "sede_caf_cajas_fk";

-- DropForeignKey
ALTER TABLE "caf_clientes" DROP CONSTRAINT "sede_caf_clientes_fk";

-- DropForeignKey
ALTER TABLE "caf_detalle_ventas" DROP CONSTRAINT "sede_caf_detalle_ventas_fk";

-- DropForeignKey
ALTER TABLE "caf_movimientos_inventario" DROP CONSTRAINT "sede_caf_movimientos_inventario_fk";

-- DropForeignKey
ALTER TABLE "caf_notificaciones" DROP CONSTRAINT "sede_caf_notificaciones_fk";

-- DropForeignKey
ALTER TABLE "caf_promociones" DROP CONSTRAINT "sede_caf_promociones_fk";

-- DropForeignKey
ALTER TABLE "caf_ventas" DROP CONSTRAINT "sede_caf_ventas_fk";

-- DropForeignKey
ALTER TABLE "calculos_subsidio" DROP CONSTRAINT "sede_calculos_subsidio_fk";

-- DropForeignKey
ALTER TABLE "camas" DROP CONSTRAINT "sede_camas_fk";

-- DropForeignKey
ALTER TABLE "camas_uti" DROP CONSTRAINT "sede_camas_uti_fk";

-- DropForeignKey
ALTER TABLE "caso_social_derivaciones" DROP CONSTRAINT "sede_caso_social_derivaciones_fk";

-- DropForeignKey
ALTER TABLE "caso_social_seguimientos" DROP CONSTRAINT "sede_caso_social_seguimientos_fk";

-- DropForeignKey
ALTER TABLE "casos_sociales" DROP CONSTRAINT "sede_casos_sociales_fk";

-- DropForeignKey
ALTER TABLE "certificados_incapacidad" DROP CONSTRAINT "sede_certificados_incapacidad_fk";

-- DropForeignKey
ALTER TABLE "checklist_preoperatorio" DROP CONSTRAINT "sede_checklist_preoperatorio_fk";

-- DropForeignKey
ALTER TABLE "cierres_censo_enfermeria" DROP CONSTRAINT "sede_cierres_censo_enfermeria_fk";

-- DropForeignKey
ALTER TABLE "compensaciones" DROP CONSTRAINT "sede_compensaciones_fk";

-- DropForeignKey
ALTER TABLE "conductores" DROP CONSTRAINT "sede_conductores_fk";

-- DropForeignKey
ALTER TABLE "consentimientos_acceso" DROP CONSTRAINT "sede_consentimientos_acceso_fk";

-- DropForeignKey
ALTER TABLE "consentimientos_procedimiento" DROP CONSTRAINT "sede_consentimientos_procedimiento_fk";

-- DropForeignKey
ALTER TABLE "consultas_odontologicas" DROP CONSTRAINT "sede_consultas_odontologicas_fk";

-- DropForeignKey
ALTER TABLE "consultorios" DROP CONSTRAINT "sede_consultorios_fk";

-- DropForeignKey
ALTER TABLE "detalles_lote_desvinculacion" DROP CONSTRAINT "sede_detalles_lote_desvinculacion_fk";

-- DropForeignKey
ALTER TABLE "detalles_planilla_cotizacion" DROP CONSTRAINT "sede_detalles_planilla_cotizacion_fk";

-- DropForeignKey
ALTER TABLE "documentos_respaldo" DROP CONSTRAINT "sede_documentos_respaldo_fk";

-- DropForeignKey
ALTER TABLE "donantes_sangre" DROP CONSTRAINT "sede_donantes_sangre_fk";

-- DropForeignKey
ALTER TABLE "enfermeras" DROP CONSTRAINT "sede_enfermeras_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_administraciones" DROP CONSTRAINT "sede_enfermeria_administraciones_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_asignaciones_turno" DROP CONSTRAINT "sede_enfermeria_asignaciones_turno_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_balance_hidrico" DROP CONSTRAINT "sede_enfermeria_balance_hidrico_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_cuaderno_emergencia" DROP CONSTRAINT "sede_enfermeria_cuaderno_emergencia_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_cuaderno_internacion" DROP CONSTRAINT "enfermeria_cuaderno_internacion_eci_servicio_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_cuaderno_internacion" DROP CONSTRAINT "sede_enfermeria_cuaderno_internacion_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_grupos" DROP CONSTRAINT "sede_enfermeria_grupos_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_informe_reportes" DROP CONSTRAINT "enfermeria_informe_reportes_eir_servicio_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_informe_reportes" DROP CONSTRAINT "sede_enfermeria_informe_reportes_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_informe_valores" DROP CONSTRAINT "enfermeria_informe_valores_eiv_columna_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_informe_valores" DROP CONSTRAINT "enfermeria_informe_valores_eiv_servicio_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_informe_valores" DROP CONSTRAINT "sede_enfermeria_informe_valores_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_informes_diarios" DROP CONSTRAINT "sede_enfermeria_informes_diarios_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_notas" DROP CONSTRAINT "sede_enfermeria_notas_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_novedades" DROP CONSTRAINT "enfermeria_novedades_eno_usuario_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_novedades" DROP CONSTRAINT "sede_enfermeria_novedades_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_pedidos" DROP CONSTRAINT "sede_enfermeria_pedidos_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_pedidos_detalle" DROP CONSTRAINT "sede_enfermeria_pedidos_detalle_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_permutas" DROP CONSTRAINT "enfermeria_permutas_ept_resuelto_por_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_permutas" DROP CONSTRAINT "enfermeria_permutas_ept_solicitado_por_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_permutas" DROP CONSTRAINT "sede_enfermeria_permutas_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_planes_cuidado" DROP CONSTRAINT "sede_enfermeria_planes_cuidado_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_produccion_diaria" DROP CONSTRAINT "sede_enfermeria_produccion_diaria_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_puestos" DROP CONSTRAINT "enfermeria_puestos_eps_servicio_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_puestos" DROP CONSTRAINT "enfermeria_puestos_eps_tipo_turno_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_puestos" DROP CONSTRAINT "sede_enfermeria_puestos_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_rol_turnos" DROP CONSTRAINT "enfermeria_rol_turnos_ert_servicio_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_rol_turnos" DROP CONSTRAINT "enfermeria_rol_turnos_ert_tipo_turno_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_rol_turnos" DROP CONSTRAINT "sede_enfermeria_rol_turnos_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_roles_mensuales" DROP CONSTRAINT "enfermeria_roles_mensuales_erm_elaborado_por_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_roles_mensuales" DROP CONSTRAINT "sede_enfermeria_roles_mensuales_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_rotaciones" DROP CONSTRAINT "enfermeria_rotaciones_erot_usuario_id_fkey";

-- DropForeignKey
ALTER TABLE "enfermeria_rotaciones" DROP CONSTRAINT "sede_enfermeria_rotaciones_fk";

-- DropForeignKey
ALTER TABLE "enfermeria_valoraciones" DROP CONSTRAINT "sede_enfermeria_valoraciones_fk";

-- DropForeignKey
ALTER TABLE "entradas_vehiculo" DROP CONSTRAINT "sede_entradas_vehiculo_fk";

-- DropForeignKey
ALTER TABLE "equipos_imagen" DROP CONSTRAINT "sede_equipos_imagen_fk";

-- DropForeignKey
ALTER TABLE "equipos_lab" DROP CONSTRAINT "sede_equipos_lab_fk";

-- DropForeignKey
ALTER TABLE "equipos_uti" DROP CONSTRAINT "sede_equipos_uti_fk";

-- DropForeignKey
ALTER TABLE "estudios_dicom" DROP CONSTRAINT "sede_estudios_dicom_fk";

-- DropForeignKey
ALTER TABLE "eventos_auditoria" DROP CONSTRAINT "sede_eventos_auditoria_fk";

-- DropForeignKey
ALTER TABLE "eventos_dicom" DROP CONSTRAINT "sede_eventos_dicom_fk";

-- DropForeignKey
ALTER TABLE "eventos_trazabilidad" DROP CONSTRAINT "sede_eventos_trazabilidad_fk";

-- DropForeignKey
ALTER TABLE "evoluciones_medicas" DROP CONSTRAINT "sede_evoluciones_medicas_fk";

-- DropForeignKey
ALTER TABLE "farmadoc_movimiento_lineas" DROP CONSTRAINT "sede_farmadoc_movimiento_lineas_fk";

-- DropForeignKey
ALTER TABLE "farmadoc_movimientos" DROP CONSTRAINT "sede_farmadoc_movimientos_fk";

-- DropForeignKey
ALTER TABLE "farmadoc_notificaciones" DROP CONSTRAINT "sede_farmadoc_notificaciones_fk";

-- DropForeignKey
ALTER TABLE "farmadoc_sucursales" DROP CONSTRAINT "sede_farmadoc_sucursales_fk";

-- DropForeignKey
ALTER TABLE "fichas_ginecologicas" DROP CONSTRAINT "sede_fichas_ginecologicas_fk";

-- DropForeignKey
ALTER TABLE "fichas_obstetricas" DROP CONSTRAINT "sede_fichas_obstetricas_fk";

-- DropForeignKey
ALTER TABLE "fichas_oftalmologicas" DROP CONSTRAINT "sede_fichas_oftalmologicas_fk";

-- DropForeignKey
ALTER TABLE "fichas_pediatricas" DROP CONSTRAINT "sede_fichas_pediatricas_fk";

-- DropForeignKey
ALTER TABLE "formularios" DROP CONSTRAINT "sede_formularios_fk";

-- DropForeignKey
ALTER TABLE "hl7_mensajes" DROP CONSTRAINT "sede_hl7_mensajes_fk";

-- DropForeignKey
ALTER TABLE "iin_ajustes" DROP CONSTRAINT "sede_iin_ajustes_fk";

-- DropForeignKey
ALTER TABLE "iin_almacenes" DROP CONSTRAINT "sede_iin_almacenes_fk";

-- DropForeignKey
ALTER TABLE "iin_cierre_detalles" DROP CONSTRAINT "sede_iin_cierre_detalles_fk";

-- DropForeignKey
ALTER TABLE "iin_cierres" DROP CONSTRAINT "sede_iin_cierres_fk";

-- DropForeignKey
ALTER TABLE "iin_ingresos" DROP CONSTRAINT "sede_iin_ingresos_fk";

-- DropForeignKey
ALTER TABLE "iin_lotes" DROP CONSTRAINT "sede_iin_lotes_fk";

-- DropForeignKey
ALTER TABLE "iin_reembolso_detalles" DROP CONSTRAINT "sede_iin_reembolso_detalles_fk";

-- DropForeignKey
ALTER TABLE "iin_reembolsos" DROP CONSTRAINT "sede_iin_reembolsos_fk";

-- DropForeignKey
ALTER TABLE "iin_salida_detalles" DROP CONSTRAINT "sede_iin_salida_detalles_fk";

-- DropForeignKey
ALTER TABLE "iin_salidas" DROP CONSTRAINT "sede_iin_salidas_fk";

-- DropForeignKey
ALTER TABLE "iin_stock_minimos" DROP CONSTRAINT "sede_iin_stock_minimos_fk";

-- DropForeignKey
ALTER TABLE "iin_transferencia_detalles" DROP CONSTRAINT "sede_iin_transferencia_detalles_fk";

-- DropForeignKey
ALTER TABLE "iin_transferencias" DROP CONSTRAINT "sede_iin_transferencias_fk";

-- DropForeignKey
ALTER TABLE "iin_usuario_almacenes" DROP CONSTRAINT "sede_iin_usuario_almacenes_fk";

-- DropForeignKey
ALTER TABLE "indicadores_asuss" DROP CONSTRAINT "sede_indicadores_asuss_fk";

-- DropForeignKey
ALTER TABLE "informes_imagen" DROP CONSTRAINT "sede_informes_imagen_fk";

-- DropForeignKey
ALTER TABLE "ingresos_cabecera" DROP CONSTRAINT "sede_ingresos_cabecera_fk";

-- DropForeignKey
ALTER TABLE "ingresos_detalle" DROP CONSTRAINT "sede_ingresos_detalle_fk";

-- DropForeignKey
ALTER TABLE "instancias_dicom" DROP CONSTRAINT "sede_instancias_dicom_fk";

-- DropForeignKey
ALTER TABLE "interconsultas" DROP CONSTRAINT "sede_interconsultas_fk";

-- DropForeignKey
ALTER TABLE "inventarios" DROP CONSTRAINT "sede_inventarios_fk";

-- DropForeignKey
ALTER TABLE "inventarios_fisicos_cabecera" DROP CONSTRAINT "sede_inventarios_fisicos_cabecera_fk";

-- DropForeignKey
ALTER TABLE "inventarios_fisicos_detalle" DROP CONSTRAINT "sede_inventarios_fisicos_detalle_fk";

-- DropForeignKey
ALTER TABLE "kardex_pacientes" DROP CONSTRAINT "sede_kardex_pacientes_fk";

-- DropForeignKey
ALTER TABLE "lotes_almacen" DROP CONSTRAINT "sede_lotes_almacen_fk";

-- DropForeignKey
ALTER TABLE "lotes_desvinculacion" DROP CONSTRAINT "sede_lotes_desvinculacion_fk";

-- DropForeignKey
ALTER TABLE "mantenimiento_repuestos" DROP CONSTRAINT "sede_mantenimiento_repuestos_fk";

-- DropForeignKey
ALTER TABLE "mantenimientos" DROP CONSTRAINT "sede_mantenimientos_fk";

-- DropForeignKey
ALTER TABLE "medicos" DROP CONSTRAINT "sede_medicos_fk";

-- DropForeignKey
ALTER TABLE "monitoreo_uti" DROP CONSTRAINT "sede_monitoreo_uti_fk";

-- DropForeignKey
ALTER TABLE "movimientos_almacen" DROP CONSTRAINT "sede_movimientos_almacen_fk";

-- DropForeignKey
ALTER TABLE "movimientos_censo_enfermeria" DROP CONSTRAINT "sede_movimientos_censo_enfermeria_fk";

-- DropForeignKey
ALTER TABLE "movimientos_formulario" DROP CONSTRAINT "sede_movimientos_formulario_fk";

-- DropForeignKey
ALTER TABLE "muestras_lab" DROP CONSTRAINT "sede_muestras_lab_fk";

-- DropForeignKey
ALTER TABLE "notas_consulta" DROP CONSTRAINT "sede_notas_consulta_fk";

-- DropForeignKey
ALTER TABLE "notificaciones_epidemiologicas" DROP CONSTRAINT "sede_notificaciones_epidemiologicas_fk";

-- DropForeignKey
ALTER TABLE "observaciones_incapacidad" DROP CONSTRAINT "sede_observaciones_incapacidad_fk";

-- DropForeignKey
ALTER TABLE "observaciones_reconocimiento" DROP CONSTRAINT "sede_observaciones_reconocimiento_fk";

-- DropForeignKey
ALTER TABLE "pacientes_internados" DROP CONSTRAINT "sede_pacientes_internados_fk";

-- DropForeignKey
ALTER TABLE "pacientes_observacion" DROP CONSTRAINT "sede_pacientes_observacion_fk";

-- DropForeignKey
ALTER TABLE "pagos_subsidio" DROP CONSTRAINT "sede_pagos_subsidio_fk";

-- DropForeignKey
ALTER TABLE "personal_ambulancia" DROP CONSTRAINT "sede_personal_ambulancia_fk";

-- DropForeignKey
ALTER TABLE "personas_fotos" DROP CONSTRAINT "sede_personas_fotos_fk";

-- DropForeignKey
ALTER TABLE "planificaciones_medicas" DROP CONSTRAINT "sede_planificaciones_medicas_fk";

-- DropForeignKey
ALTER TABLE "planillas_cotizacion" DROP CONSTRAINT "sede_planillas_cotizacion_fk";

-- DropForeignKey
ALTER TABLE "postoperatorio" DROP CONSTRAINT "sede_postoperatorio_fk";

-- DropForeignKey
ALTER TABLE "prescripcion_items" DROP CONSTRAINT "sede_prescripcion_items_fk";

-- DropForeignKey
ALTER TABLE "prescripciones" DROP CONSTRAINT "sede_prescripciones_fk";

-- DropForeignKey
ALTER TABLE "programacion_imagen" DROP CONSTRAINT "sede_programacion_imagen_fk";

-- DropForeignKey
ALTER TABLE "programacion_quirurgica" DROP CONSTRAINT "sede_programacion_quirurgica_fk";

-- DropForeignKey
ALTER TABLE "quirofanos" DROP CONSTRAINT "sede_quirofanos_fk";

-- DropForeignKey
ALTER TABLE "reacciones_adversas" DROP CONSTRAINT "sede_reacciones_adversas_fk";

-- DropForeignKey
ALTER TABLE "recursos_emergencia" DROP CONSTRAINT "sede_recursos_emergencia_fk";

-- DropForeignKey
ALTER TABLE "relaciones_familiares" DROP CONSTRAINT "sede_relaciones_familiares_fk";

-- DropForeignKey
ALTER TABLE "remisiones_cabecera" DROP CONSTRAINT "sede_remisiones_cabecera_fk";

-- DropForeignKey
ALTER TABLE "remisiones_detalle" DROP CONSTRAINT "sede_remisiones_detalle_fk";

-- DropForeignKey
ALTER TABLE "reportes_asuss" DROP CONSTRAINT "sede_reportes_asuss_fk";

-- DropForeignKey
ALTER TABLE "repuestos" DROP CONSTRAINT "sede_repuestos_fk";

-- DropForeignKey
ALTER TABLE "reservas" DROP CONSTRAINT "sede_reservas_fk";

-- DropForeignKey
ALTER TABLE "resultados_lab" DROP CONSTRAINT "sede_resultados_lab_fk";

-- DropForeignKey
ALTER TABLE "rrhh_adendas_consultoria" DROP CONSTRAINT "rrhh_adendas_contrato_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_adendas_consultoria" DROP CONSTRAINT "rrhh_adendas_empleado_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_adendas_consultoria" DROP CONSTRAINT "sede_rrhh_adendas_consultoria_fk";

-- DropForeignKey
ALTER TABLE "rrhh_asistencias" DROP CONSTRAINT "rrhh_asistencias_asp_empleado_id_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_asistencias" DROP CONSTRAINT "sede_rrhh_asistencias_fk";

-- DropForeignKey
ALTER TABLE "rrhh_auditoria" DROP CONSTRAINT "sede_rrhh_auditoria_fk";

-- DropForeignKey
ALTER TABLE "rrhh_certificados_cit" DROP CONSTRAINT "rrhh_cit_empleado_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_certificados_cit" DROP CONSTRAINT "sede_rrhh_certificados_cit_fk";

-- DropForeignKey
ALTER TABLE "rrhh_contratos" DROP CONSTRAINT "rrhh_contratos_cpe_empleado_id_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_contratos" DROP CONSTRAINT "sede_rrhh_contratos_fk";

-- DropForeignKey
ALTER TABLE "rrhh_declaraciones_juradas" DROP CONSTRAINT "rrhh_declaraciones_empleado_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_declaraciones_juradas" DROP CONSTRAINT "sede_rrhh_declaraciones_juradas_fk";

-- DropForeignKey
ALTER TABLE "rrhh_empleado_documentos" DROP CONSTRAINT "rrhh_empleado_documentos_edo_empleado_id_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_empleado_documentos" DROP CONSTRAINT "rrhh_empleado_documentos_edo_subido_por_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_empleado_documentos" DROP CONSTRAINT "rrhh_empleado_documentos_edo_tipo_documento_id_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_empleado_documentos" DROP CONSTRAINT "sede_rrhh_empleado_documentos_fk";

-- DropForeignKey
ALTER TABLE "rrhh_empleado_supervisores" DROP CONSTRAINT "rrhh_empleado_supervisores_res_empleado_id_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_empleado_supervisores" DROP CONSTRAINT "rrhh_empleado_supervisores_res_supervisor_id_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_empleado_supervisores" DROP CONSTRAINT "sede_rrhh_empleado_supervisores_fk";

-- DropForeignKey
ALTER TABLE "rrhh_empleados" DROP CONSTRAINT "sede_rrhh_empleados_fk";

-- DropForeignKey
ALTER TABLE "rrhh_expedientes" DROP CONSTRAINT "rrhh_expedientes_empleado_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_expedientes" DROP CONSTRAINT "sede_rrhh_expedientes_fk";

-- DropForeignKey
ALTER TABLE "rrhh_informes_consultoria" DROP CONSTRAINT "rrhh_informes_empleado_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_informes_consultoria" DROP CONSTRAINT "sede_rrhh_informes_consultoria_fk";

-- DropForeignKey
ALTER TABLE "rrhh_permisos" DROP CONSTRAINT "rrhh_permisos_empleado_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_permisos" DROP CONSTRAINT "rrhh_permisos_tipo_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_permisos" DROP CONSTRAINT "sede_rrhh_permisos_fk";

-- DropForeignKey
ALTER TABLE "rrhh_saldos_vacacion" DROP CONSTRAINT "rrhh_saldos_vacacion_svp_empleado_id_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_saldos_vacacion" DROP CONSTRAINT "sede_rrhh_saldos_vacacion_fk";

-- DropForeignKey
ALTER TABLE "rrhh_solicitudes_vacacion" DROP CONSTRAINT "rrhh_solicitudes_vacacion_svp_empleado_id_fkey";

-- DropForeignKey
ALTER TABLE "rrhh_solicitudes_vacacion" DROP CONSTRAINT "sede_rrhh_solicitudes_vacacion_fk";

-- DropForeignKey
ALTER TABLE "salidas_vehiculo" DROP CONSTRAINT "sede_salidas_vehiculo_fk";

-- DropForeignKey
ALTER TABLE "servicios_ambulancia" DROP CONSTRAINT "sede_servicios_ambulancia_fk";

-- DropForeignKey
ALTER TABLE "solicitudes_alta" DROP CONSTRAINT "sede_solicitudes_alta_fk";

-- DropForeignKey
ALTER TABLE "solicitudes_imagen" DROP CONSTRAINT "sede_solicitudes_imagen_fk";

-- DropForeignKey
ALTER TABLE "solicitudes_lab" DROP CONSTRAINT "sede_solicitudes_lab_fk";

-- DropForeignKey
ALTER TABLE "solicitudes_reconocimiento" DROP CONSTRAINT "sede_solicitudes_reconocimiento_fk";

-- DropForeignKey
ALTER TABLE "solicitudes_transfusion" DROP CONSTRAINT "sede_solicitudes_transfusion_fk";

-- DropForeignKey
ALTER TABLE "stock_minimo_almacen" DROP CONSTRAINT "sede_stock_minimo_almacen_fk";

-- DropForeignKey
ALTER TABLE "talleres" DROP CONSTRAINT "sede_talleres_fk";

-- DropForeignKey
ALTER TABLE "transferencias_cabecera" DROP CONSTRAINT "sede_transferencias_cabecera_fk";

-- DropForeignKey
ALTER TABLE "transferencias_detalle" DROP CONSTRAINT "sede_transferencias_detalle_fk";

-- DropForeignKey
ALTER TABLE "transiciones_incapacidad" DROP CONSTRAINT "sede_transiciones_incapacidad_fk";

-- DropForeignKey
ALTER TABLE "triaje" DROP CONSTRAINT "sede_triaje_fk";

-- DropForeignKey
ALTER TABLE "unidades_sangre" DROP CONSTRAINT "sede_unidades_sangre_fk";

-- DropForeignKey
ALTER TABLE "validaciones_identidad" DROP CONSTRAINT "sede_validaciones_identidad_fk";

-- DropForeignKey
ALTER TABLE "vehiculos" DROP CONSTRAINT "sede_vehiculos_fk";

-- DropIndex
DROP INDEX "ambulancia_programacion_apg_fecha_idx";

-- DropIndex
DROP INDEX "ambulancia_programacion_apg_vehiculo_id_idx";

-- DropIndex
DROP INDEX "usuarios_srs_empresa_id_idx";

-- AlterTable
ALTER TABLE "certificados_incapacidad" ALTER COLUMN "cit_actualizado_en" DROP DEFAULT;

-- AlterTable
ALTER TABLE "empresas" ADD COLUMN     "mpr_celular_notificaciones" TEXT,
ADD COLUMN     "mpr_correo_notificaciones" TEXT;

-- AlterTable
ALTER TABLE "enfermeria_puestos" ALTER COLUMN "eps_desde" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "formularios" ALTER COLUMN "frm_actualizado_en" DROP DEFAULT;

-- CreateTable
CREATE TABLE "planillas_salarios" (
    "codigoTramite" TEXT,
    "portalDatos" JSONB,
    "presentadaEn" TIMESTAMP(3),
    "clavePresentacion" TEXT,
    "versionPortal" INTEGER NOT NULL DEFAULT 0,
    "pls_id" SERIAL NOT NULL,
    "pls_empresa_id" INTEGER NOT NULL,
    "pls_periodo_gestion" INTEGER NOT NULL,
    "pls_periodo_mes" INTEGER NOT NULL,
    "pls_fecha_presentacion" DATE NOT NULL,
    "pls_numero_empleados" INTEGER NOT NULL,
    "pls_tipo_planilla" TEXT NOT NULL,
    "pls_estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "pls_total_aporte" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "pls_observaciones" TEXT,
    "pls_usuario_registro_id" INTEGER,
    "pls_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pls_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planillas_salarios_pkey" PRIMARY KEY ("pls_id")
);

-- CreateTable
CREATE TABLE "detalles_aporte" (
    "dap_id" SERIAL NOT NULL,
    "dap_planilla_id" INTEGER NOT NULL,
    "dap_ci_trabajador" TEXT,
    "dap_nombre_trabajador" TEXT,
    "dap_total_ganado" DECIMAL(14,2) NOT NULL,
    "dap_haber_basico" DECIMAL(14,2) NOT NULL,
    "dap_smn_vigente" DECIMAL(14,2) NOT NULL DEFAULT 3300.00,
    "dap_es_planilla_diferencia" BOOLEAN NOT NULL DEFAULT false,
    "dap_base_calculo" DECIMAL(14,2) NOT NULL,
    "dap_porcentaje_aporte" DECIMAL(5,2) NOT NULL,
    "dap_monto_aporte" DECIMAL(14,2) NOT NULL,
    "dap_cargo" TEXT,
    "dap_observacion" TEXT,

    CONSTRAINT "detalles_aporte_pkey" PRIMARY KEY ("dap_id")
);

-- CreateTable
CREATE TABLE "matriz_control_aportes" (
    "mca_id" SERIAL NOT NULL,
    "mca_empresa_id" INTEGER NOT NULL,
    "mca_periodo_gestion" INTEGER NOT NULL,
    "mca_periodo_mes" INTEGER NOT NULL,
    "mca_estado_aporte" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "mca_fecha_vencimiento" DATE NOT NULL,
    "mca_fecha_pago" DATE,
    "mca_planilla_salarios_id" INTEGER,
    "mca_monto_adeudado" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "mca_observaciones" TEXT,
    "mca_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mca_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matriz_control_aportes_pkey" PRIMARY KEY ("mca_id")
);

-- CreateTable
CREATE TABLE "liquidaciones_mora" (
    "lqm_id" SERIAL NOT NULL,
    "lqm_planilla_salarios_id" INTEGER NOT NULL,
    "lqm_fecha_liquidacion" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lqm_ufv_vencimiento" DECIMAL(14,6) NOT NULL,
    "lqm_ufv_liquidacion" DECIMAL(14,6) NOT NULL,
    "lqm_factor_ufv" DECIMAL(14,8) NOT NULL,
    "lqm_monto_original" DECIMAL(14,2) NOT NULL,
    "lqm_monto_actualizado_ufv" DECIMAL(14,2) NOT NULL,
    "lqm_dias_mora" INTEGER NOT NULL,
    "lqm_tasa_interes_bcb" DECIMAL(7,4) NOT NULL,
    "lqm_intereses_mora" DECIMAL(14,2) NOT NULL,
    "lqm_multa_sobre_intereses" DECIMAL(14,2) NOT NULL,
    "lqm_total_liquidado" DECIMAL(14,2) NOT NULL,
    "lqm_estado" TEXT NOT NULL DEFAULT 'CALCULADA',
    "lqm_observaciones" TEXT,
    "lqm_usuario_id" INTEGER,
    "lqm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "liquidaciones_mora_pkey" PRIMARY KEY ("lqm_id")
);

-- CreateTable
CREATE TABLE "sanciones_planilla" (
    "spl_id" SERIAL NOT NULL,
    "spl_planilla_salarios_id" INTEGER NOT NULL,
    "spl_fecha_limite_presentacion" DATE NOT NULL,
    "spl_fecha_presentacion" DATE NOT NULL,
    "spl_meses_atraso" INTEGER NOT NULL,
    "spl_monto_base" DECIMAL(14,2) NOT NULL,
    "spl_monto_multa" DECIMAL(14,2) NOT NULL,
    "spl_estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "spl_observaciones" TEXT,
    "spl_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sanciones_planilla_pkey" PRIMARY KEY ("spl_id")
);

-- CreateTable
CREATE TABLE "notas_aviso" (
    "nav_id" SERIAL NOT NULL,
    "nav_empresa_id" INTEGER NOT NULL,
    "nav_liquidacion_mora_id" INTEGER,
    "nav_numero_nota" TEXT NOT NULL,
    "nav_fecha_emision" DATE NOT NULL,
    "nav_fecha_vencimiento" DATE NOT NULL,
    "nav_monto_notificado" DECIMAL(14,2) NOT NULL,
    "nav_estado" TEXT NOT NULL DEFAULT 'EMITIDA',
    "nav_periodos_deudores" TEXT,
    "nav_observaciones" TEXT,
    "nav_usuario_id" INTEGER,
    "nav_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notas_aviso_pkey" PRIMARY KEY ("nav_id")
);

-- CreateTable
CREATE TABLE "notas_cargo" (
    "nca_id" SERIAL NOT NULL,
    "nca_empresa_id" INTEGER NOT NULL,
    "nca_liquidacion_mora_id" INTEGER,
    "nca_nota_aviso_id" INTEGER,
    "nca_numero_nota" TEXT NOT NULL,
    "nca_fecha_emision" DATE NOT NULL,
    "nca_monto_base" DECIMAL(14,2) NOT NULL,
    "nca_recargo_3pct" DECIMAL(14,2) NOT NULL,
    "nca_total_con_recargo" DECIMAL(14,2) NOT NULL,
    "nca_estado" TEXT NOT NULL DEFAULT 'EMITIDA',
    "nca_observaciones" TEXT,
    "nca_usuario_id" INTEGER,
    "nca_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notas_cargo_pkey" PRIMARY KEY ("nca_id")
);

-- CreateTable
CREATE TABLE "informes_coactivos" (
    "ipc_id" SERIAL NOT NULL,
    "ipc_empresa_id" INTEGER NOT NULL,
    "ipc_nota_cargo_id" INTEGER,
    "ipc_numero_informe" TEXT NOT NULL,
    "ipc_fecha_emision" DATE NOT NULL,
    "ipc_monto_coactivo" DECIMAL(14,2) NOT NULL,
    "ipc_estado_proceso" TEXT NOT NULL DEFAULT 'EN_PROCESO',
    "ipc_detalle_periodos" TEXT,
    "ipc_observaciones" TEXT,
    "ipc_abogado_id" INTEGER,
    "ipc_usuario_id" INTEGER,
    "ipc_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipc_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "informes_coactivos_pkey" PRIMARY KEY ("ipc_id")
);

-- CreateTable
CREATE TABLE "convenios_pago" (
    "cvp_id" SERIAL NOT NULL,
    "cvp_empresa_id" INTEGER NOT NULL,
    "cvp_numero_convenio" TEXT NOT NULL,
    "cvp_fecha_suscripcion" DATE NOT NULL,
    "cvp_monto_total" DECIMAL(14,2) NOT NULL,
    "cvp_cuota_inicial" DECIMAL(14,2) NOT NULL,
    "cvp_saldo_insoluto" DECIMAL(14,2) NOT NULL,
    "cvp_numero_cuotas" INTEGER NOT NULL,
    "cvp_tasa_interes_mensual" DECIMAL(5,2) NOT NULL DEFAULT 1.00,
    "cvp_estado" TEXT NOT NULL DEFAULT 'VIGENTE',
    "cvp_cuotas_incumplidas" INTEGER NOT NULL DEFAULT 0,
    "cvp_aportes_corrientes_al_dia" BOOLEAN NOT NULL DEFAULT true,
    "cvp_observaciones" TEXT,
    "cvp_usuario_id" INTEGER,
    "cvp_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cvp_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "convenios_pago_pkey" PRIMARY KEY ("cvp_id")
);

-- CreateTable
CREATE TABLE "cuotas_convenio" (
    "cuc_id" SERIAL NOT NULL,
    "cuc_convenio_id" INTEGER NOT NULL,
    "cuc_numero_cuota" INTEGER NOT NULL,
    "cuc_fecha_vencimiento" DATE NOT NULL,
    "cuc_saldo_inicial_cuota" DECIMAL(14,2) NOT NULL,
    "cuc_interes_cuota" DECIMAL(14,2) NOT NULL,
    "cuc_capital_cuota" DECIMAL(14,2) NOT NULL,
    "cuc_total_cuota" DECIMAL(14,2) NOT NULL,
    "cuc_estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "cuc_fecha_pago" DATE,
    "cuc_monto_pagado" DECIMAL(14,2),
    "cuc_observaciones" TEXT,

    CONSTRAINT "cuotas_convenio_pkey" PRIMARY KEY ("cuc_id")
);

-- CreateTable
CREATE TABLE "bloqueos_mora" (
    "blm_id" SERIAL NOT NULL,
    "blm_empresa_id" INTEGER NOT NULL,
    "blm_fecha_inicio" DATE NOT NULL,
    "blm_fecha_fin" DATE,
    "blm_estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "blm_solo_emergencias" BOOLEAN NOT NULL DEFAULT true,
    "blm_motivo_bloqueo" TEXT,
    "blm_motivo_levantamiento" TEXT,
    "blm_usuario_activa_id" INTEGER,
    "blm_usuario_levanta_id" INTEGER,
    "blm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blm_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bloqueos_mora_pkey" PRIMARY KEY ("blm_id")
);

-- CreateTable
CREATE TABLE "cotizaciones_ufv" (
    "ufv_id" SERIAL NOT NULL,
    "ufv_fecha" DATE NOT NULL,
    "ufv_valor" DECIMAL(14,6) NOT NULL,
    "ufv_fuente" TEXT NOT NULL DEFAULT 'BCB',
    "ufv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ufv_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cotizaciones_ufv_pkey" PRIMARY KEY ("ufv_id")
);

-- CreateTable
CREATE TABLE "gestion_declaraciones" (
    "id" TEXT NOT NULL,
    "envioId" TEXT NOT NULL,
    "codigo" TEXT,
    "empresaId" INTEGER NOT NULL,
    "planillaId" INTEGER,
    "periodo" TEXT NOT NULL,
    "recibidoEn" TIMESTAMP(3) NOT NULL,
    "diaPresentacion" TEXT NOT NULL,
    "fechaLimite" TEXT NOT NULL,
    "fueraPlazo" BOOLEAN NOT NULL DEFAULT false,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "datos" JSONB NOT NULL,
    "pagoVerificado" JSONB,
    "excepcional" BOOLEAN NOT NULL DEFAULT false,
    "justificacionExcepcional" TEXT,

    CONSTRAINT "gestion_declaraciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_documentos" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "contenido" BYTEA NOT NULL,
    "usuarioId" INTEGER,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_verificaciones" (
    "faltante" BOOLEAN NOT NULL DEFAULT false,
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "instancia" TEXT NOT NULL DEFAULT 'principal',
    "secuencia" INTEGER NOT NULL DEFAULT 0,
    "presentado" BOOLEAN NOT NULL DEFAULT false,
    "retirado" BOOLEAN NOT NULL DEFAULT false,
    "archivoId" TEXT,
    "pago" JSONB,
    "verificado" BOOLEAN NOT NULL,
    "inconsistencia" BOOLEAN NOT NULL DEFAULT false,
    "observaciones" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "funcionario" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_verificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_reservas_comprobantes" (
    "numero" TEXT NOT NULL,
    "propietario" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_reservas_comprobantes_pkey" PRIMARY KEY ("numero")
);

-- CreateTable
CREATE TABLE "gestion_decisiones" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "claveOperacion" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "funcionario" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motivo" TEXT NOT NULL,
    "checklist" JSONB NOT NULL,
    "operacionId" TEXT,

    CONSTRAINT "gestion_decisiones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_recibos" (
    "id" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total" DECIMAL(18,2) NOT NULL,
    "contenido" BYTEA,
    "datos" JSONB,
    "sello" TEXT,
    "complementaria" BYTEA,
    "numeroComplementaria" TEXT,
    "operacionId" TEXT,

    CONSTRAINT "gestion_recibos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_operaciones" (
    "id" TEXT NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ABIERTA',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL,
    "claveCierre" TEXT,
    "cerradoPor" INTEGER,
    "motivo" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_operaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_operacion_periodos" (
    "operacionId" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "periodo" TEXT NOT NULL,
    "importe" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "gestion_operacion_periodos_pkey" PRIMARY KEY ("operacionId","declaracionId")
);

-- CreateTable
CREATE TABLE "gestion_operacion_comprobantes" (
    "id" TEXT NOT NULL,
    "operacionId" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'EN_REVISION',
    "numero" TEXT,
    "monto" DECIMAL(14,2),
    "fechaPago" TEXT,
    "fechaPresencial" TEXT,
    "banco" TEXT,
    "evidencia" TEXT,
    "motivo" TEXT,
    "usuarioId" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_operacion_comprobantes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_operacion_evidencias" (
    "id" TEXT NOT NULL,
    "comprobanteId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "contenido" BYTEA NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_operacion_evidencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_eventos" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT,
    "usuarioId" INTEGER,
    "operacion" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_eventos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_accesos" (
    "empresaId" INTEGER NOT NULL,
    "numeroPatronal" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "debeCambiarPassword" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "portal_accesos_pkey" PRIMARY KEY ("empresaId")
);

-- CreateTable
CREATE TABLE "portal_sincronizacion" (
    "empresaId" INTEGER NOT NULL,
    "version" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "portal_sincronizacion_pkey" PRIMARY KEY ("empresaId")
);

-- CreateTable
CREATE TABLE "notificaciones_mora" (
    "ntm_id" SERIAL NOT NULL,
    "ntm_empresa_id" INTEGER NOT NULL,
    "ntm_etapa_accion" TEXT NOT NULL,
    "ntm_canal" TEXT NOT NULL,
    "ntm_destinatario" TEXT NOT NULL,
    "ntm_periodos_referencia" TEXT NOT NULL,
    "ntm_clave_idempotencia" TEXT NOT NULL,
    "ntm_asunto" TEXT NOT NULL,
    "ntm_mensaje" TEXT NOT NULL,
    "ntm_estado" TEXT NOT NULL,
    "ntm_proveedor" TEXT NOT NULL,
    "ntm_respuesta_externa" JSONB,
    "ntm_error_detalle" TEXT,
    "ntm_es_automatico" BOOLEAN NOT NULL DEFAULT true,
    "ntm_usuario_id" INTEGER,
    "ntm_enviado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_mora_pkey" PRIMARY KEY ("ntm_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "planillas_salarios_codigoTramite_key" ON "planillas_salarios"("codigoTramite");

-- CreateIndex
CREATE UNIQUE INDEX "planillas_salarios_clavePresentacion_key" ON "planillas_salarios"("clavePresentacion");

-- CreateIndex
CREATE INDEX "planillas_salarios_pls_empresa_id_pls_estado_idx" ON "planillas_salarios"("pls_empresa_id", "pls_estado");

-- CreateIndex
CREATE UNIQUE INDEX "planillas_salarios_pls_empresa_id_pls_periodo_gestion_pls_p_key" ON "planillas_salarios"("pls_empresa_id", "pls_periodo_gestion", "pls_periodo_mes");

-- CreateIndex
CREATE INDEX "detalles_aporte_dap_planilla_id_idx" ON "detalles_aporte"("dap_planilla_id");

-- CreateIndex
CREATE UNIQUE INDEX "matriz_control_aportes_mca_planilla_salarios_id_key" ON "matriz_control_aportes"("mca_planilla_salarios_id");

-- CreateIndex
CREATE INDEX "matriz_control_aportes_mca_empresa_id_mca_estado_aporte_idx" ON "matriz_control_aportes"("mca_empresa_id", "mca_estado_aporte");

-- CreateIndex
CREATE UNIQUE INDEX "matriz_control_aportes_mca_empresa_id_mca_periodo_gestion_m_key" ON "matriz_control_aportes"("mca_empresa_id", "mca_periodo_gestion", "mca_periodo_mes");

-- CreateIndex
CREATE INDEX "liquidaciones_mora_lqm_planilla_salarios_id_lqm_estado_idx" ON "liquidaciones_mora"("lqm_planilla_salarios_id", "lqm_estado");

-- CreateIndex
CREATE UNIQUE INDEX "sanciones_planilla_spl_planilla_salarios_id_key" ON "sanciones_planilla"("spl_planilla_salarios_id");

-- CreateIndex
CREATE UNIQUE INDEX "notas_aviso_nav_numero_nota_key" ON "notas_aviso"("nav_numero_nota");

-- CreateIndex
CREATE INDEX "notas_aviso_nav_empresa_id_nav_estado_idx" ON "notas_aviso"("nav_empresa_id", "nav_estado");

-- CreateIndex
CREATE UNIQUE INDEX "notas_cargo_nca_nota_aviso_id_key" ON "notas_cargo"("nca_nota_aviso_id");

-- CreateIndex
CREATE UNIQUE INDEX "notas_cargo_nca_numero_nota_key" ON "notas_cargo"("nca_numero_nota");

-- CreateIndex
CREATE INDEX "notas_cargo_nca_empresa_id_nca_estado_idx" ON "notas_cargo"("nca_empresa_id", "nca_estado");

-- CreateIndex
CREATE UNIQUE INDEX "informes_coactivos_ipc_nota_cargo_id_key" ON "informes_coactivos"("ipc_nota_cargo_id");

-- CreateIndex
CREATE UNIQUE INDEX "informes_coactivos_ipc_numero_informe_key" ON "informes_coactivos"("ipc_numero_informe");

-- CreateIndex
CREATE INDEX "informes_coactivos_ipc_empresa_id_ipc_estado_proceso_idx" ON "informes_coactivos"("ipc_empresa_id", "ipc_estado_proceso");

-- CreateIndex
CREATE UNIQUE INDEX "convenios_pago_cvp_numero_convenio_key" ON "convenios_pago"("cvp_numero_convenio");

-- CreateIndex
CREATE INDEX "convenios_pago_cvp_empresa_id_cvp_estado_idx" ON "convenios_pago"("cvp_empresa_id", "cvp_estado");

-- CreateIndex
CREATE INDEX "cuotas_convenio_cuc_convenio_id_cuc_estado_idx" ON "cuotas_convenio"("cuc_convenio_id", "cuc_estado");

-- CreateIndex
CREATE UNIQUE INDEX "cuotas_convenio_cuc_convenio_id_cuc_numero_cuota_key" ON "cuotas_convenio"("cuc_convenio_id", "cuc_numero_cuota");

-- CreateIndex
CREATE INDEX "bloqueos_mora_blm_empresa_id_blm_estado_idx" ON "bloqueos_mora"("blm_empresa_id", "blm_estado");

-- CreateIndex
CREATE UNIQUE INDEX "cotizaciones_ufv_ufv_fecha_key" ON "cotizaciones_ufv"("ufv_fecha");

-- CreateIndex
CREATE INDEX "cotizaciones_ufv_ufv_fecha_idx" ON "cotizaciones_ufv"("ufv_fecha");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_declaraciones_envioId_key" ON "gestion_declaraciones"("envioId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_declaraciones_codigo_key" ON "gestion_declaraciones"("codigo");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_estado_recibidoEn_idx" ON "gestion_declaraciones"("estado", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_estado_fueraPlazo_recibidoEn_idx" ON "gestion_declaraciones"("estado", "fueraPlazo", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_empresaId_periodo_recibidoEn_idx" ON "gestion_declaraciones"("empresaId", "periodo", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_planillaId_idx" ON "gestion_declaraciones"("planillaId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_declaraciones_id_empresaId_key" ON "gestion_declaraciones"("id", "empresaId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_documentos_declaracionId_tipo_sha256_key" ON "gestion_documentos"("declaracionId", "tipo", "sha256");

-- CreateIndex
CREATE INDEX "gestion_verificaciones_declaracionId_tipo_fecha_idx" ON "gestion_verificaciones"("declaracionId", "tipo", "fecha");

-- CreateIndex
CREATE INDEX "gestion_verificaciones_instancia_idx" ON "gestion_verificaciones"("declaracionId", "tipo", "instancia", "secuencia");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_decisiones_declaracionId_key" ON "gestion_decisiones"("declaracionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_decisiones_claveOperacion_key" ON "gestion_decisiones"("claveOperacion");

-- CreateIndex
CREATE INDEX "gestion_decisiones_operacionId_idx" ON "gestion_decisiones"("operacionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_decisionId_key" ON "gestion_recibos"("decisionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_numero_key" ON "gestion_recibos"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_numeroComplementaria_key" ON "gestion_recibos"("numeroComplementaria");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_operacionId_key" ON "gestion_recibos"("operacionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_operaciones_claveCierre_key" ON "gestion_operaciones"("claveCierre");

-- CreateIndex
CREATE INDEX "gestion_operaciones_empresaId_estado_idx" ON "gestion_operaciones"("empresaId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_operaciones_id_empresaId_key" ON "gestion_operaciones"("id", "empresaId");

-- CreateIndex
CREATE INDEX "gestion_operacion_periodos_declaracionId_idx" ON "gestion_operacion_periodos"("declaracionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_operacion_periodos_operacionId_periodo_key" ON "gestion_operacion_periodos"("operacionId", "periodo");

-- CreateIndex
CREATE INDEX "gestion_operacion_comprobantes_operacionId_idx" ON "gestion_operacion_comprobantes"("operacionId");

-- CreateIndex
CREATE INDEX "gestion_operacion_evidencias_comprobanteId_idx" ON "gestion_operacion_evidencias"("comprobanteId");

-- CreateIndex
CREATE INDEX "gestion_eventos_declaracionId_fecha_idx" ON "gestion_eventos"("declaracionId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "portal_accesos_numeroPatronal_key" ON "portal_accesos"("numeroPatronal");

-- CreateIndex
CREATE UNIQUE INDEX "notificaciones_mora_ntm_clave_idempotencia_key" ON "notificaciones_mora"("ntm_clave_idempotencia");

-- CreateIndex
CREATE INDEX "notificaciones_mora_ntm_empresa_id_ntm_enviado_en_idx" ON "notificaciones_mora"("ntm_empresa_id", "ntm_enviado_en");

-- CreateIndex
CREATE INDEX "ausencias_laborales_aul_empresa_id_idx" ON "ausencias_laborales"("aul_empresa_id");

-- CreateIndex
CREATE INDEX "compensaciones_cmp_planilla_id_idx" ON "compensaciones"("cmp_planilla_id");

-- CreateIndex
CREATE INDEX "detalles_lote_desvinculacion_dld_estado_idx" ON "detalles_lote_desvinculacion"("dld_estado");

-- CreateIndex
CREATE INDEX "documentos_respaldo_dcr_certificado_incapacidad_id_idx" ON "documentos_respaldo"("dcr_certificado_incapacidad_id");

-- CreateIndex
CREATE INDEX "documentos_respaldo_dcr_lote_desvinculacion_id_idx" ON "documentos_respaldo"("dcr_lote_desvinculacion_id");

-- CreateIndex
CREATE INDEX "lotes_desvinculacion_ldv_empresa_id_ldv_estado_idx" ON "lotes_desvinculacion"("ldv_empresa_id", "ldv_estado");

-- CreateIndex
CREATE INDEX "movimientos_formulario_mfr_formulario_id_idx" ON "movimientos_formulario"("mfr_formulario_id");

-- CreateIndex
CREATE INDEX "observaciones_incapacidad_obi_certificado_id_obi_estado_idx" ON "observaciones_incapacidad"("obi_certificado_id", "obi_estado");

-- CreateIndex
CREATE INDEX "observaciones_reconocimiento_obr_solicitud_id_obr_estado_idx" ON "observaciones_reconocimiento"("obr_solicitud_id", "obr_estado");

-- CreateIndex
CREATE INDEX "pagos_subsidio_psu_planilla_id_idx" ON "pagos_subsidio"("psu_planilla_id");

-- CreateIndex
CREATE INDEX "solicitudes_reconocimiento_sre_empresa_id_sre_estado_idx" ON "solicitudes_reconocimiento"("sre_empresa_id", "sre_estado");

-- CreateIndex
CREATE INDEX "transiciones_incapacidad_tri_certificado_id_idx" ON "transiciones_incapacidad"("tri_certificado_id");

-- RenameForeignKey
ALTER TABLE "accesos_api" RENAME CONSTRAINT "aac_token_fkey" TO "accesos_api_aac_token_id_fkey";

-- RenameForeignKey
ALTER TABLE "altas_medicas" RENAME CONSTRAINT "alm_certificado_fkey" TO "altas_medicas_alm_certificado_id_fkey";

-- RenameForeignKey
ALTER TABLE "altas_medicas" RENAME CONSTRAINT "alm_medico_fkey" TO "altas_medicas_alm_medico_id_fkey";

-- RenameForeignKey
ALTER TABLE "api_tokens" RENAME CONSTRAINT "atk_empresa_fkey" TO "api_tokens_atk_empresa_id_fkey";

-- RenameForeignKey
ALTER TABLE "ausencias_laborales" RENAME CONSTRAINT "aul_certificado_fkey" TO "ausencias_laborales_aul_certificado_id_fkey";

-- RenameForeignKey
ALTER TABLE "ausencias_laborales" RENAME CONSTRAINT "aul_empresa_fkey" TO "ausencias_laborales_aul_empresa_id_fkey";

-- RenameForeignKey
ALTER TABLE "calculos_subsidio" RENAME CONSTRAINT "csu_certificado_fkey" TO "calculos_subsidio_csu_certificado_id_fkey";

-- RenameForeignKey
ALTER TABLE "calculos_subsidio" RENAME CONSTRAINT "csu_reemplazo_fkey" TO "calculos_subsidio_csu_reemplazado_por_id_fkey";

-- RenameForeignKey
ALTER TABLE "calculos_subsidio" RENAME CONSTRAINT "csu_regla_fkey" TO "calculos_subsidio_csu_regla_subsidio_id_fkey";

-- RenameForeignKey
ALTER TABLE "certificados_incapacidad" RENAME CONSTRAINT "cit_contingencia_fkey" TO "certificados_incapacidad_cit_tipo_contingencia_id_fkey";

-- RenameForeignKey
ALTER TABLE "certificados_incapacidad" RENAME CONSTRAINT "cit_diagnostico_fkey" TO "certificados_incapacidad_cit_diagnostico_id_fkey";

-- RenameForeignKey
ALTER TABLE "certificados_incapacidad" RENAME CONSTRAINT "cit_empresa_fkey" TO "certificados_incapacidad_cit_empresa_id_fkey";

-- RenameForeignKey
ALTER TABLE "certificados_incapacidad" RENAME CONSTRAINT "cit_medico_fkey" TO "certificados_incapacidad_cit_medico_id_fkey";

-- RenameForeignKey
ALTER TABLE "certificados_incapacidad" RENAME CONSTRAINT "cit_persona_fkey" TO "certificados_incapacidad_cit_persona_id_fkey";

-- RenameForeignKey
ALTER TABLE "compensaciones" RENAME CONSTRAINT "cmp_planilla_fkey" TO "compensaciones_cmp_planilla_id_fkey";

-- RenameForeignKey
ALTER TABLE "compensaciones" RENAME CONSTRAINT "cmp_solicitud_fkey" TO "compensaciones_cmp_solicitud_id_fkey";

-- RenameForeignKey
ALTER TABLE "detalles_lote_desvinculacion" RENAME CONSTRAINT "dld_lote_fkey" TO "detalles_lote_desvinculacion_dld_lote_id_fkey";

-- RenameForeignKey
ALTER TABLE "detalles_lote_desvinculacion" RENAME CONSTRAINT "dld_persona_fkey" TO "detalles_lote_desvinculacion_dld_persona_id_fkey";

-- RenameForeignKey
ALTER TABLE "documentos_respaldo" RENAME CONSTRAINT "dcr_certificado_incapacidad_fkey" TO "documentos_respaldo_dcr_certificado_incapacidad_id_fkey";

-- RenameForeignKey
ALTER TABLE "documentos_respaldo" RENAME CONSTRAINT "dcr_lote_desvinculacion_fkey" TO "documentos_respaldo_dcr_lote_desvinculacion_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_administraciones" RENAME CONSTRAINT "enfermeria_administraciones_item_fkey" TO "enfermeria_administraciones_adm_item_prescripcion_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_administraciones" RENAME CONSTRAINT "enfermeria_administraciones_persona_fkey" TO "enfermeria_administraciones_adm_persona_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_administraciones" RENAME CONSTRAINT "enfermeria_administraciones_usuario_fkey" TO "enfermeria_administraciones_adm_usuario_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_asignaciones_turno" RENAME CONSTRAINT "enfermeria_asignaciones_turno_usuario_fkey" TO "enfermeria_asignaciones_turno_ate_usuario_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_balance_hidrico" RENAME CONSTRAINT "enfermeria_balance_persona_fkey" TO "enfermeria_balance_hidrico_bhi_persona_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_balance_hidrico" RENAME CONSTRAINT "enfermeria_balance_usuario_fkey" TO "enfermeria_balance_hidrico_bhi_usuario_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_notas" RENAME CONSTRAINT "enfermeria_notas_persona_fkey" TO "enfermeria_notas_nen_persona_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_notas" RENAME CONSTRAINT "enfermeria_notas_usuario_fkey" TO "enfermeria_notas_nen_usuario_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_pedidos_detalle" RENAME CONSTRAINT "enfermeria_pedidos_detalle_pedido_fkey" TO "enfermeria_pedidos_detalle_dpe_pedido_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_planes_cuidado" RENAME CONSTRAINT "enfermeria_planes_persona_fkey" TO "enfermeria_planes_cuidado_plc_persona_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_valoraciones" RENAME CONSTRAINT "enfermeria_valoraciones_persona_fkey" TO "enfermeria_valoraciones_ven_persona_id_fkey";

-- RenameForeignKey
ALTER TABLE "enfermeria_valoraciones" RENAME CONSTRAINT "enfermeria_valoraciones_usuario_fkey" TO "enfermeria_valoraciones_ven_usuario_id_fkey";

-- RenameForeignKey
ALTER TABLE "formularios" RENAME CONSTRAINT "frm_certificado_fkey" TO "formularios_frm_certificado_id_fkey";

-- RenameForeignKey
ALTER TABLE "formularios" RENAME CONSTRAINT "frm_establecimiento_fkey" TO "formularios_frm_establecimiento_id_fkey";

-- RenameForeignKey
ALTER TABLE "formularios" RENAME CONSTRAINT "frm_medico_fkey" TO "formularios_frm_medico_id_fkey";

-- RenameForeignKey
ALTER TABLE "iin_reembolso_detalles" RENAME CONSTRAINT "iin_reembolso_detalles_producto_id_fkey" TO "iin_reembolso_detalles_rbd_producto_id_fkey";

-- RenameForeignKey
ALTER TABLE "iin_reembolso_detalles" RENAME CONSTRAINT "iin_reembolso_detalles_reembolso_id_fkey" TO "iin_reembolso_detalles_rbd_reembolso_id_fkey";

-- RenameForeignKey
ALTER TABLE "iin_reembolsos" RENAME CONSTRAINT "iin_reembolsos_almacen_id_fkey" TO "iin_reembolsos_rmb_almacen_id_fkey";

-- RenameForeignKey
ALTER TABLE "lotes_desvinculacion" RENAME CONSTRAINT "ldv_empresa_fkey" TO "lotes_desvinculacion_ldv_empresa_id_fkey";

-- RenameForeignKey
ALTER TABLE "movimientos_formulario" RENAME CONSTRAINT "mfr_formulario_fkey" TO "movimientos_formulario_mfr_formulario_id_fkey";

-- RenameForeignKey
ALTER TABLE "observaciones_incapacidad" RENAME CONSTRAINT "obi_certificado_fkey" TO "observaciones_incapacidad_obi_certificado_id_fkey";

-- RenameForeignKey
ALTER TABLE "observaciones_reconocimiento" RENAME CONSTRAINT "obr_solicitud_fkey" TO "observaciones_reconocimiento_obr_solicitud_id_fkey";

-- RenameForeignKey
ALTER TABLE "pagos_subsidio" RENAME CONSTRAINT "psu_calculo_fkey" TO "pagos_subsidio_psu_calculo_subsidio_id_fkey";

-- RenameForeignKey
ALTER TABLE "pagos_subsidio" RENAME CONSTRAINT "psu_certificado_fkey" TO "pagos_subsidio_psu_certificado_id_fkey";

-- RenameForeignKey
ALTER TABLE "pagos_subsidio" RENAME CONSTRAINT "psu_planilla_fkey" TO "pagos_subsidio_psu_planilla_id_fkey";

-- RenameForeignKey
ALTER TABLE "reglas_subsidio" RENAME CONSTRAINT "rsu_contingencia_fkey" TO "reglas_subsidio_rsu_tipo_contingencia_id_fkey";

-- RenameForeignKey
ALTER TABLE "solicitudes_reconocimiento" RENAME CONSTRAINT "sre_certificado_fkey" TO "solicitudes_reconocimiento_sre_certificado_id_fkey";

-- RenameForeignKey
ALTER TABLE "solicitudes_reconocimiento" RENAME CONSTRAINT "sre_empresa_fkey" TO "solicitudes_reconocimiento_sre_empresa_id_fkey";

-- RenameForeignKey
ALTER TABLE "solicitudes_reconocimiento" RENAME CONSTRAINT "sre_pago_fkey" TO "solicitudes_reconocimiento_sre_pago_subsidio_id_fkey";

-- RenameForeignKey
ALTER TABLE "transiciones_incapacidad" RENAME CONSTRAINT "tri_certificado_fkey" TO "transiciones_incapacidad_tri_certificado_id_fkey";

-- AddForeignKey
ALTER TABLE "rrhh_contratos" ADD CONSTRAINT "rrhh_contratos_cpe_empleado_id_fkey" FOREIGN KEY ("cpe_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_asistencias" ADD CONSTRAINT "rrhh_asistencias_asp_empleado_id_fkey" FOREIGN KEY ("asp_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_saldos_vacacion" ADD CONSTRAINT "rrhh_saldos_vacacion_svp_empleado_id_fkey" FOREIGN KEY ("svp_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_solicitudes_vacacion" ADD CONSTRAINT "rrhh_solicitudes_vacacion_svp_empleado_id_fkey" FOREIGN KEY ("svp_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_empleado_supervisores" ADD CONSTRAINT "rrhh_empleado_supervisores_res_empleado_id_fkey" FOREIGN KEY ("res_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_empleado_supervisores" ADD CONSTRAINT "rrhh_empleado_supervisores_res_supervisor_id_fkey" FOREIGN KEY ("res_supervisor_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_empleado_documentos" ADD CONSTRAINT "rrhh_empleado_documentos_edo_empleado_id_fkey" FOREIGN KEY ("edo_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_empleado_documentos" ADD CONSTRAINT "rrhh_empleado_documentos_edo_tipo_documento_id_fkey" FOREIGN KEY ("edo_tipo_documento_id") REFERENCES "rrhh_tipos_documento"("rtd_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_empleado_documentos" ADD CONSTRAINT "rrhh_empleado_documentos_edo_subido_por_fkey" FOREIGN KEY ("edo_subido_por") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_expedientes" ADD CONSTRAINT "rrhh_expedientes_rxe_empleado_id_fkey" FOREIGN KEY ("rxe_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_permisos" ADD CONSTRAINT "rrhh_permisos_rpe_empleado_id_fkey" FOREIGN KEY ("rpe_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_permisos" ADD CONSTRAINT "rrhh_permisos_rpe_tipo_permiso_id_fkey" FOREIGN KEY ("rpe_tipo_permiso_id") REFERENCES "rrhh_tipos_permiso"("rtp_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_certificados_cit" ADD CONSTRAINT "rrhh_certificados_cit_rct_empleado_id_fkey" FOREIGN KEY ("rct_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_adendas_consultoria" ADD CONSTRAINT "rrhh_adendas_consultoria_rac_empleado_id_fkey" FOREIGN KEY ("rac_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_adendas_consultoria" ADD CONSTRAINT "rrhh_adendas_consultoria_rac_contrato_id_fkey" FOREIGN KEY ("rac_contrato_id") REFERENCES "rrhh_contratos"("cpe_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_informes_consultoria" ADD CONSTRAINT "rrhh_informes_consultoria_ric_empleado_id_fkey" FOREIGN KEY ("ric_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rrhh_declaraciones_juradas" ADD CONSTRAINT "rrhh_declaraciones_juradas_rdj_empleado_id_fkey" FOREIGN KEY ("rdj_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeria_puestos" ADD CONSTRAINT "enfermeria_puestos_eps_servicio_id_fkey" FOREIGN KEY ("eps_servicio_id") REFERENCES "enfermeria_servicios"("ens_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeria_puestos" ADD CONSTRAINT "enfermeria_puestos_eps_tipo_turno_id_fkey" FOREIGN KEY ("eps_tipo_turno_id") REFERENCES "enfermeria_tipos_turno"("etu_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeria_rol_turnos" ADD CONSTRAINT "enfermeria_rol_turnos_ert_servicio_id_fkey" FOREIGN KEY ("ert_servicio_id") REFERENCES "enfermeria_servicios"("ens_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeria_rol_turnos" ADD CONSTRAINT "enfermeria_rol_turnos_ert_tipo_turno_id_fkey" FOREIGN KEY ("ert_tipo_turno_id") REFERENCES "enfermeria_tipos_turno"("etu_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeria_informe_reportes" ADD CONSTRAINT "enfermeria_informe_reportes_eir_servicio_id_fkey" FOREIGN KEY ("eir_servicio_id") REFERENCES "enfermeria_informe_servicios"("eis_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeria_informe_valores" ADD CONSTRAINT "enfermeria_informe_valores_eiv_servicio_id_fkey" FOREIGN KEY ("eiv_servicio_id") REFERENCES "enfermeria_informe_servicios"("eis_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeria_informe_valores" ADD CONSTRAINT "enfermeria_informe_valores_eiv_columna_id_fkey" FOREIGN KEY ("eiv_columna_id") REFERENCES "enfermeria_informe_columnas"("eic_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeria_cuaderno_internacion" ADD CONSTRAINT "enfermeria_cuaderno_internacion_eci_servicio_id_fkey" FOREIGN KEY ("eci_servicio_id") REFERENCES "enfermeria_informe_servicios"("eis_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planillas_salarios" ADD CONSTRAINT "planillas_salarios_pls_empresa_id_fkey" FOREIGN KEY ("pls_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_aporte" ADD CONSTRAINT "detalles_aporte_dap_planilla_id_fkey" FOREIGN KEY ("dap_planilla_id") REFERENCES "planillas_salarios"("pls_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriz_control_aportes" ADD CONSTRAINT "matriz_control_aportes_mca_empresa_id_fkey" FOREIGN KEY ("mca_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriz_control_aportes" ADD CONSTRAINT "matriz_control_aportes_mca_planilla_salarios_id_fkey" FOREIGN KEY ("mca_planilla_salarios_id") REFERENCES "planillas_salarios"("pls_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liquidaciones_mora" ADD CONSTRAINT "liquidaciones_mora_lqm_planilla_salarios_id_fkey" FOREIGN KEY ("lqm_planilla_salarios_id") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sanciones_planilla" ADD CONSTRAINT "sanciones_planilla_spl_planilla_salarios_id_fkey" FOREIGN KEY ("spl_planilla_salarios_id") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_aviso" ADD CONSTRAINT "notas_aviso_nav_empresa_id_fkey" FOREIGN KEY ("nav_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_aviso" ADD CONSTRAINT "notas_aviso_nav_liquidacion_mora_id_fkey" FOREIGN KEY ("nav_liquidacion_mora_id") REFERENCES "liquidaciones_mora"("lqm_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_cargo" ADD CONSTRAINT "notas_cargo_nca_empresa_id_fkey" FOREIGN KEY ("nca_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_cargo" ADD CONSTRAINT "notas_cargo_nca_liquidacion_mora_id_fkey" FOREIGN KEY ("nca_liquidacion_mora_id") REFERENCES "liquidaciones_mora"("lqm_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_cargo" ADD CONSTRAINT "notas_cargo_nca_nota_aviso_id_fkey" FOREIGN KEY ("nca_nota_aviso_id") REFERENCES "notas_aviso"("nav_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "informes_coactivos" ADD CONSTRAINT "informes_coactivos_ipc_empresa_id_fkey" FOREIGN KEY ("ipc_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "informes_coactivos" ADD CONSTRAINT "informes_coactivos_ipc_nota_cargo_id_fkey" FOREIGN KEY ("ipc_nota_cargo_id") REFERENCES "notas_cargo"("nca_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "convenios_pago" ADD CONSTRAINT "convenios_pago_cvp_empresa_id_fkey" FOREIGN KEY ("cvp_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cuotas_convenio" ADD CONSTRAINT "cuotas_convenio_cuc_convenio_id_fkey" FOREIGN KEY ("cuc_convenio_id") REFERENCES "convenios_pago"("cvp_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloqueos_mora" ADD CONSTRAINT "bloqueos_mora_blm_empresa_id_fkey" FOREIGN KEY ("blm_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_declaraciones" ADD CONSTRAINT "gestion_declaraciones_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_declaraciones" ADD CONSTRAINT "gestion_declaraciones_planillaId_fkey" FOREIGN KEY ("planillaId") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_documentos" ADD CONSTRAINT "gestion_documentos_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_verificaciones" ADD CONSTRAINT "gestion_verificaciones_archivoId_fkey" FOREIGN KEY ("archivoId") REFERENCES "gestion_documentos"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "gestion_verificaciones" ADD CONSTRAINT "gestion_verificaciones_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_decisiones" ADD CONSTRAINT "gestion_decisiones_operacionId_fkey" FOREIGN KEY ("operacionId") REFERENCES "gestion_operaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_decisiones" ADD CONSTRAINT "gestion_decisiones_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_recibos" ADD CONSTRAINT "gestion_recibos_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "gestion_decisiones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_recibos" ADD CONSTRAINT "gestion_recibos_operacionId_fkey" FOREIGN KEY ("operacionId") REFERENCES "gestion_operaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operaciones" ADD CONSTRAINT "gestion_operaciones_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operacion_periodos" ADD CONSTRAINT "gestion_operacion_periodos_operacionId_empresaId_fkey" FOREIGN KEY ("operacionId", "empresaId") REFERENCES "gestion_operaciones"("id", "empresaId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operacion_periodos" ADD CONSTRAINT "gestion_operacion_periodos_declaracionId_empresaId_fkey" FOREIGN KEY ("declaracionId", "empresaId") REFERENCES "gestion_declaraciones"("id", "empresaId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operacion_comprobantes" ADD CONSTRAINT "gestion_operacion_comprobantes_operacionId_fkey" FOREIGN KEY ("operacionId") REFERENCES "gestion_operaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operacion_evidencias" ADD CONSTRAINT "gestion_operacion_evidencias_comprobanteId_fkey" FOREIGN KEY ("comprobanteId") REFERENCES "gestion_operacion_comprobantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_eventos" ADD CONSTRAINT "gestion_eventos_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_accesos" ADD CONSTRAINT "portal_accesos_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones_mora" ADD CONSTRAINT "notificaciones_mora_ntm_empresa_id_fkey" FOREIGN KEY ("ntm_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "accesos_api_fecha_idx" RENAME TO "accesos_api_aac_fecha_idx";

-- RenameIndex
ALTER INDEX "accesos_api_token_fecha_idx" RENAME TO "accesos_api_aac_token_id_aac_fecha_idx";

-- RenameIndex
ALTER INDEX "api_tokens_estado_idx" RENAME TO "api_tokens_atk_estado_idx";

-- RenameIndex
ALTER INDEX "calculos_subsidio_certificado_idx" RENAME TO "calculos_subsidio_csu_certificado_id_idx";

-- RenameIndex
ALTER INDEX "certificados_incapacidad_empresa_idx" RENAME TO "certificados_incapacidad_cit_empresa_id_idx";

-- RenameIndex
ALTER INDEX "certificados_incapacidad_estado_idx" RENAME TO "certificados_incapacidad_cit_estado_idx";

-- RenameIndex
ALTER INDEX "certificados_incapacidad_persona_fecha_idx" RENAME TO "certificados_incapacidad_cit_persona_id_cit_fecha_inicio_idx";

-- RenameIndex
ALTER INDEX "detalles_lote_persona_key" RENAME TO "detalles_lote_desvinculacion_dld_lote_id_dld_persona_id_key";

-- RenameIndex
ALTER INDEX "enfermeria_administraciones_item_estado_idx" RENAME TO "enfermeria_administraciones_adm_item_prescripcion_id_adm_es_idx";

-- RenameIndex
ALTER INDEX "enfermeria_administraciones_persona_programada_idx" RENAME TO "enfermeria_administraciones_adm_persona_id_adm_programada_p_idx";

-- RenameIndex
ALTER INDEX "enfermeria_asignaciones_turno_fecha_turno_idx" RENAME TO "enfermeria_asignaciones_turno_ate_fecha_ate_turno_idx";

-- RenameIndex
ALTER INDEX "enfermeria_asignaciones_turno_usuario_fecha_turno_key" RENAME TO "enfermeria_asignaciones_turno_ate_usuario_id_ate_fecha_ate__key";

-- RenameIndex
ALTER INDEX "enfermeria_balance_hidrico_persona_registrado_idx" RENAME TO "enfermeria_balance_hidrico_bhi_persona_id_bhi_registrado_en_idx";

-- RenameIndex
ALTER INDEX "enfermeria_notas_persona_creado_idx" RENAME TO "enfermeria_notas_nen_persona_id_nen_creado_en_idx";

-- RenameIndex
ALTER INDEX "enfermeria_pedidos_fecha_departamento_idx" RENAME TO "enfermeria_pedidos_pen_fecha_pen_departamento_idx";

-- RenameIndex
ALTER INDEX "enfermeria_pedidos_detalle_pedido_idx" RENAME TO "enfermeria_pedidos_detalle_dpe_pedido_id_idx";

-- RenameIndex
ALTER INDEX "enfermeria_planes_cuidado_persona_estado_idx" RENAME TO "enfermeria_planes_cuidado_plc_persona_id_plc_estado_idx";

-- RenameIndex
ALTER INDEX "enfermeria_produccion_diaria_fecha_servicio_idx" RENAME TO "enfermeria_produccion_diaria_ped_fecha_ped_servicio_idx";

-- RenameIndex
ALTER INDEX "enfermeria_produccion_diaria_fecha_servicio_tipo_key" RENAME TO "enfermeria_produccion_diaria_ped_fecha_ped_servicio_ped_tip_key";

-- RenameIndex
ALTER INDEX "enfermeria_valoraciones_persona_creado_idx" RENAME TO "enfermeria_valoraciones_ven_persona_id_ven_creado_en_idx";

-- RenameIndex
ALTER INDEX "formularios_estado_idx" RENAME TO "formularios_frm_estado_idx";

-- RenameIndex
ALTER INDEX "formularios_medico_estado_idx" RENAME TO "formularios_frm_medico_id_frm_estado_idx";

-- RenameIndex
ALTER INDEX "formularios_serie_numero_key" RENAME TO "formularios_frm_serie_frm_numero_key";

-- RenameIndex
ALTER INDEX "iin_reembolsos_numero_key" RENAME TO "iin_reembolsos_rmb_numero_key";

-- RenameIndex
ALTER INDEX "reglas_subsidio_contingencia_fecha_idx" RENAME TO "reglas_subsidio_rsu_tipo_contingencia_id_rsu_vigente_desde_idx";

-- RenameIndex
ALTER INDEX "rrhh_adendas_empleado_estado_idx" RENAME TO "rrhh_adendas_consultoria_rac_empleado_id_rac_estado_idx";

-- RenameIndex
ALTER INDEX "rrhh_asistencias_empleado_fecha_key" RENAME TO "rrhh_asistencias_asp_empleado_id_asp_fecha_key";

-- RenameIndex
ALTER INDEX "rrhh_asistencias_fecha_idx" RENAME TO "rrhh_asistencias_asp_fecha_idx";

-- RenameIndex
ALTER INDEX "rrhh_cit_empleado_estado_idx" RENAME TO "rrhh_certificados_cit_rct_empleado_id_rct_estado_idx";

-- RenameIndex
ALTER INDEX "rrhh_contratos_empleado_fecha_fin_idx" RENAME TO "rrhh_contratos_cpe_empleado_id_cpe_fecha_fin_idx";

-- RenameIndex
ALTER INDEX "rrhh_declaraciones_empleado_gestion_key" RENAME TO "rrhh_declaraciones_juradas_rdj_empleado_id_rdj_gestion_key";

-- RenameIndex
ALTER INDEX "rrhh_empleados_apellidos_nombres_idx" RENAME TO "rrhh_empleados_pem_apellidos_pem_nombres_idx";

-- RenameIndex
ALTER INDEX "rrhh_empleados_servicio_estado_idx" RENAME TO "rrhh_empleados_pem_servicio_pem_estado_idx";

-- RenameIndex
ALTER INDEX "rrhh_expedientes_modalidad_estado_idx" RENAME TO "rrhh_expedientes_rxe_modalidad_rxe_estado_idx";

-- RenameIndex
ALTER INDEX "rrhh_informes_empleado_periodo_key" RENAME TO "rrhh_informes_consultoria_ric_empleado_id_ric_periodo_key";

-- RenameIndex
ALTER INDEX "rrhh_permisos_empleado_estado_idx" RENAME TO "rrhh_permisos_rpe_empleado_id_rpe_estado_idx";

-- RenameIndex
ALTER INDEX "rrhh_saldos_vacacion_empleado_anio_key" RENAME TO "rrhh_saldos_vacacion_svp_empleado_id_svp_anio_key";

-- RenameIndex
ALTER INDEX "rrhh_solicitudes_vacacion_empleado_estado_idx" RENAME TO "rrhh_solicitudes_vacacion_svp_empleado_id_svp_estado_idx";



-- Funciones y triggers institucionales de Cotizaciones, Gestión Documental y Portal del Empleador
CREATE OR REPLACE FUNCTION gestion_solo_adicion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Registro institucional inmutable: %', TG_TABLE_NAME; END; $$;

CREATE TRIGGER gestion_decision_inmutable BEFORE UPDATE OR DELETE ON gestion_decisiones FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();
CREATE TRIGGER gestion_documento_inmutable BEFORE UPDATE OR DELETE ON gestion_documentos FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();
CREATE TRIGGER gestion_verificacion_inmutable BEFORE UPDATE OR DELETE ON gestion_verificaciones FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();
CREATE TRIGGER gestion_evento_inmutable BEFORE UPDATE OR DELETE ON gestion_eventos FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();

CREATE OR REPLACE FUNCTION gestion_proteger_expediente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'No se permite borrar expedientes'; END IF;
  IF OLD.estado <> 'PENDIENTE' OR (to_jsonb(NEW) - ARRAY['estado','revision','pagoVerificado','fueraPlazo']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['estado','revision','pagoVerificado','fueraPlazo']) THEN
    RAISE EXCEPTION 'El expediente o su decisión son inmutables';
  END IF;
  IF NEW.estado <> 'PENDIENTE' AND NOT EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = OLD.id AND tipo = NEW.estado) THEN
    RAISE EXCEPTION 'El cierre requiere una decisión trazable';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_expediente_inmutable BEFORE UPDATE OR DELETE ON gestion_declaraciones FOR EACH ROW EXECUTE FUNCTION gestion_proteger_expediente();

CREATE OR REPLACE FUNCTION gestion_proteger_recibo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'No se permite borrar recibos'; END IF;
  IF OLD.contenido IS NOT NULL OR (to_jsonb(NEW) - 'contenido') IS DISTINCT FROM (to_jsonb(OLD) - 'contenido') THEN
    RAISE EXCEPTION 'Sólo se permite completar una vez el PDF del recibo original';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_recibo_inmutable BEFORE UPDATE OR DELETE ON gestion_recibos FOR EACH ROW EXECUTE FUNCTION gestion_proteger_recibo();

CREATE OR REPLACE FUNCTION gestion_exigir_pendiente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM gestion_declaraciones WHERE id = NEW."declaracionId" AND estado = 'PENDIENTE' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El expediente ya está finalizado'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_documento_pendiente BEFORE INSERT ON gestion_documentos FOR EACH ROW EXECUTE FUNCTION gestion_exigir_pendiente();
CREATE TRIGGER gestion_verificacion_pendiente BEFORE INSERT ON gestion_verificaciones FOR EACH ROW EXECUTE FUNCTION gestion_exigir_pendiente();
CREATE TRIGGER gestion_decision_pendiente BEFORE INSERT ON gestion_decisiones FOR EACH ROW EXECUTE FUNCTION gestion_exigir_pendiente();

CREATE OR REPLACE FUNCTION portal_notificar_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE empresa INTEGER;
BEGIN
  IF TG_TABLE_NAME = 'empresas' THEN empresa := NEW.mpr_id;
  ELSIF TG_TABLE_NAME = 'planillas_salarios' THEN empresa := NEW.pls_empresa_id;
  ELSE empresa := NEW."empresaId";
  END IF;
  INSERT INTO portal_sincronizacion ("empresaId", version) VALUES (empresa, 1)
  ON CONFLICT ("empresaId") DO UPDATE SET version = portal_sincronizacion.version + 1;
  RETURN NEW;
END; $$;
CREATE TRIGGER portal_empresa_cambio AFTER INSERT OR UPDATE ON empresas FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();
CREATE TRIGGER portal_planilla_cambio AFTER INSERT OR UPDATE ON planillas_salarios FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();
CREATE TRIGGER portal_declaracion_cambio AFTER INSERT OR UPDATE ON gestion_declaraciones FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();
CREATE TRIGGER portal_acceso_cambio AFTER INSERT OR UPDATE ON portal_accesos FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();

CREATE OR REPLACE FUNCTION portal_proteger_presentada() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ultima gestion_declaraciones%ROWTYPE;
BEGIN
  IF OLD."presentadaEn" IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'La declaracion presentada es inmutable'; END IF;
    SELECT * INTO ultima FROM gestion_declaraciones WHERE "planillaId" = OLD.pls_id
      ORDER BY "recibidoEn" DESC, id DESC LIMIT 1;
    IF NEW.pls_estado IN ('APROBADA','RECHAZADA') AND NEW.pls_estado = ultima.estado
       AND EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = ultima.id AND tipo = NEW.pls_estado)
       AND (to_jsonb(NEW) - ARRAY['pls_estado','pls_actualizado_en']) = (to_jsonb(OLD) - ARRAY['pls_estado','pls_actualizado_en']) THEN RETURN NEW; END IF;
    IF OLD.pls_estado = 'RECHAZADA' AND ultima.estado = 'RECHAZADA'
       AND ultima.datos->'portal' IS NOT NULL AND ultima.datos->'detalles' IS NOT NULL
       AND NEW.pls_estado = 'BORRADOR' AND NEW."presentadaEn" IS NULL
       AND NEW."clavePresentacion" IS NULL AND NEW."codigoTramite" IS NULL
       AND NEW."versionPortal" = OLD."versionPortal" + 1
       AND (to_jsonb(NEW) - ARRAY['pls_estado','pls_actualizado_en','presentadaEn','clavePresentacion','codigoTramite','versionPortal'])
         = (to_jsonb(OLD) - ARRAY['pls_estado','pls_actualizado_en','presentadaEn','clavePresentacion','codigoTramite','versionPortal']) THEN RETURN NEW; END IF;
    RAISE EXCEPTION 'La declaracion presentada es inmutable; requiere rectificacion de un rechazo trazable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER portal_original_inmutable BEFORE UPDATE OR DELETE ON planillas_salarios FOR EACH ROW EXECUTE FUNCTION portal_proteger_presentada();

CREATE OR REPLACE FUNCTION portal_proteger_nomina() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE planilla INTEGER;
BEGIN
  IF TG_OP = 'INSERT' THEN planilla := NEW.dap_planilla_id; ELSE planilla := OLD.dap_planilla_id; END IF;
  IF EXISTS (SELECT 1 FROM planillas_salarios WHERE pls_id = planilla AND "presentadaEn" IS NOT NULL) THEN
    RAISE EXCEPTION 'La nomina presentada es inmutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER portal_nomina_inmutable BEFORE INSERT OR UPDATE OR DELETE ON detalles_aporte FOR EACH ROW EXECUTE FUNCTION portal_proteger_nomina();
