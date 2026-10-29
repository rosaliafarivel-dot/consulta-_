--
-- PostgreSQL database dump
--

\restrict WtRMbsGDO3a2XcAeGicLz9t1WVyaTBSFRXICD6hBqRSksPXPVcna45gxHQeVm54

-- Dumped from database version 17.11
-- Dumped by pg_dump version 18.6

-- Started on 2026-10-29 15:57:12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- TOC entry 217 (class 1259 OID 16388)
-- Name: _prisma_migrations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);


ALTER TABLE public._prisma_migrations OWNER TO postgres;

--
-- TOC entry 378 (class 1259 OID 17609)
-- Name: afiliaciones; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.afiliaciones (
    afl_id integer NOT NULL,
    afl_persona_id integer NOT NULL,
    afl_ente_gestor text NOT NULL,
    afl_empleador_id integer,
    afl_condicion text NOT NULL,
    afl_numero_patronal text,
    afl_cargo text,
    afl_regional text,
    afl_fecha_inicio date NOT NULL,
    afl_fecha_fin date,
    afl_estado text DEFAULT 'PENDIENTE'::text NOT NULL,
    afl_motivo text,
    afl_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    afl_condicion_detalle text,
    afl_total_ganado numeric(14,2),
    afl_cesantia_hasta date
);


ALTER TABLE public.afiliaciones OWNER TO postgres;

--
-- TOC entry 377 (class 1259 OID 17608)
-- Name: afiliaciones_afl_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.afiliaciones_afl_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.afiliaciones_afl_id_seq OWNER TO postgres;

--
-- TOC entry 6176 (class 0 OID 0)
-- Dependencies: 377
-- Name: afiliaciones_afl_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.afiliaciones_afl_id_seq OWNED BY public.afiliaciones.afl_id;


--
-- TOC entry 242 (class 1259 OID 16539)
-- Name: almacenes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.almacenes (
    alm_id integer NOT NULL,
    alm_codigo text NOT NULL,
    alm_nombre text NOT NULL,
    alm_ubicacion text NOT NULL,
    alm_tipo text NOT NULL,
    alm_activo boolean DEFAULT true NOT NULL
);


ALTER TABLE public.almacenes OWNER TO postgres;

--
-- TOC entry 241 (class 1259 OID 16538)
-- Name: almacenes_alm_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.almacenes_alm_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.almacenes_alm_id_seq OWNER TO postgres;

--
-- TOC entry 6177 (class 0 OID 0)
-- Dependencies: 241
-- Name: almacenes_alm_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.almacenes_alm_id_seq OWNED BY public.almacenes.alm_id;


--
-- TOC entry 332 (class 1259 OID 17180)
-- Name: ambulancia_programacion; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ambulancia_programacion (
    apg_id integer NOT NULL,
    apg_ambulancia_id integer NOT NULL,
    apg_dia_semana text NOT NULL,
    apg_hora_inicio text NOT NULL,
    apg_hora_fin text NOT NULL,
    apg_personal_ids integer[] DEFAULT ARRAY[]::integer[],
    apg_activo boolean DEFAULT true NOT NULL
);


ALTER TABLE public.ambulancia_programacion OWNER TO postgres;

--
-- TOC entry 331 (class 1259 OID 17179)
-- Name: ambulancia_programacion_apg_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.ambulancia_programacion_apg_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ambulancia_programacion_apg_id_seq OWNER TO postgres;

--
-- TOC entry 6178 (class 0 OID 0)
-- Dependencies: 331
-- Name: ambulancia_programacion_apg_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.ambulancia_programacion_apg_id_seq OWNED BY public.ambulancia_programacion.apg_id;


--
-- TOC entry 328 (class 1259 OID 17158)
-- Name: ambulancias; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ambulancias (
    amb_id integer NOT NULL,
    amb_placa text NOT NULL,
    amb_marca text NOT NULL,
    amb_modelo text NOT NULL,
    amb_anio integer NOT NULL,
    amb_tipo text NOT NULL,
    amb_establecimiento_id integer NOT NULL,
    amb_estado text DEFAULT 'disponible'::text NOT NULL,
    amb_numero_chasis text,
    amb_numero_motor text,
    amb_capacidad_pacientes integer DEFAULT 1 NOT NULL,
    amb_equipamiento text[] DEFAULT ARRAY[]::text[],
    amb_kilometraje integer,
    amb_fecha_adquisicion date,
    amb_fecha_ultimo_mantenimiento date,
    amb_fecha_proximo_mantenimiento date,
    amb_ubicacion_actualizada_en timestamp(3) without time zone,
    amb_ubicacion_lat double precision,
    amb_ubicacion_lng double precision
);


ALTER TABLE public.ambulancias OWNER TO postgres;

--
-- TOC entry 327 (class 1259 OID 17157)
-- Name: ambulancias_amb_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.ambulancias_amb_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ambulancias_amb_id_seq OWNER TO postgres;

--
-- TOC entry 6179 (class 0 OID 0)
-- Dependencies: 327
-- Name: ambulancias_amb_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.ambulancias_amb_id_seq OWNED BY public.ambulancias.amb_id;


--
-- TOC entry 356 (class 1259 OID 17407)
-- Name: aplicaciones_vacuna; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.aplicaciones_vacuna (
    apv_id integer NOT NULL,
    apv_ci text NOT NULL,
    apv_paciente text NOT NULL,
    apv_vacuna_id integer NOT NULL,
    apv_dosis_numero integer NOT NULL,
    apv_fecha_aplicacion date NOT NULL,
    apv_lote text NOT NULL,
    apv_sitio_aplicacion text,
    apv_establecimiento_id integer,
    apv_aplicado_por text NOT NULL,
    apv_reaccion_adversa text,
    apv_estado text DEFAULT 'aplicada'::text NOT NULL,
    apv_persona_id integer
);


ALTER TABLE public.aplicaciones_vacuna OWNER TO postgres;

--
-- TOC entry 355 (class 1259 OID 17406)
-- Name: aplicaciones_vacuna_apv_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.aplicaciones_vacuna_apv_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.aplicaciones_vacuna_apv_id_seq OWNER TO postgres;

--
-- TOC entry 6180 (class 0 OID 0)
-- Dependencies: 355
-- Name: aplicaciones_vacuna_apv_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.aplicaciones_vacuna_apv_id_seq OWNED BY public.aplicaciones_vacuna.apv_id;


--
-- TOC entry 326 (class 1259 OID 17148)
-- Name: archivos_adjuntos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.archivos_adjuntos (
    adj_id integer NOT NULL,
    adj_entidad_tipo text NOT NULL,
    adj_entidad_id integer NOT NULL,
    adj_nombre text NOT NULL,
    adj_ruta text NOT NULL,
    adj_mime text NOT NULL,
    adj_tamano integer NOT NULL,
    adj_subido_por integer,
    adj_subido_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.archivos_adjuntos OWNER TO postgres;

--
-- TOC entry 325 (class 1259 OID 17147)
-- Name: archivos_adjuntos_adj_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.archivos_adjuntos_adj_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.archivos_adjuntos_adj_id_seq OWNER TO postgres;

--
-- TOC entry 6181 (class 0 OID 0)
-- Dependencies: 325
-- Name: archivos_adjuntos_adj_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.archivos_adjuntos_adj_id_seq OWNED BY public.archivos_adjuntos.adj_id;


--
-- TOC entry 294 (class 1259 OID 16986)
-- Name: asignaciones_dieta; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.asignaciones_dieta (
    dta_id integer NOT NULL,
    dta_nombre text NOT NULL,
    dta_cama text NOT NULL,
    dta_dieta text NOT NULL,
    dta_restricciones text NOT NULL,
    dta_desde date NOT NULL,
    dta_historial jsonb DEFAULT '[]'::jsonb NOT NULL
);


ALTER TABLE public.asignaciones_dieta OWNER TO postgres;

--
-- TOC entry 293 (class 1259 OID 16985)
-- Name: asignaciones_dieta_dta_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.asignaciones_dieta_dta_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.asignaciones_dieta_dta_id_seq OWNER TO postgres;

--
-- TOC entry 6182 (class 0 OID 0)
-- Dependencies: 293
-- Name: asignaciones_dieta_dta_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.asignaciones_dieta_dta_id_seq OWNED BY public.asignaciones_dieta.dta_id;


--
-- TOC entry 386 (class 1259 OID 17652)
-- Name: auditoria_afiliacion; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.auditoria_afiliacion (
    ada_id integer NOT NULL,
    ada_fecha_hora timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    ada_usuario_id integer,
    ada_usuario text NOT NULL,
    ada_operacion text NOT NULL,
    ada_entidad text NOT NULL,
    ada_entidad_id integer NOT NULL,
    ada_campo text,
    ada_valor_anterior text,
    ada_valor_nuevo text,
    ada_motivo text,
    ada_documento_respaldo_id integer
);


ALTER TABLE public.auditoria_afiliacion OWNER TO postgres;

--
-- TOC entry 385 (class 1259 OID 17651)
-- Name: auditoria_afiliacion_ada_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.auditoria_afiliacion_ada_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.auditoria_afiliacion_ada_id_seq OWNER TO postgres;

--
-- TOC entry 6183 (class 0 OID 0)
-- Dependencies: 385
-- Name: auditoria_afiliacion_ada_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.auditoria_afiliacion_ada_id_seq OWNED BY public.auditoria_afiliacion.ada_id;


--
-- TOC entry 248 (class 1259 OID 16631)
-- Name: ausencias; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ausencias (
    aus_id integer NOT NULL,
    aus_medico_id integer NOT NULL,
    aus_fecha_desde date NOT NULL,
    aus_fecha_hasta date NOT NULL,
    aus_tipo text NOT NULL,
    aus_motivo text NOT NULL
);


ALTER TABLE public.ausencias OWNER TO postgres;

--
-- TOC entry 247 (class 1259 OID 16630)
-- Name: ausencias_aus_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.ausencias_aus_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ausencias_aus_id_seq OWNER TO postgres;

--
-- TOC entry 6184 (class 0 OID 0)
-- Dependencies: 247
-- Name: ausencias_aus_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.ausencias_aus_id_seq OWNED BY public.ausencias.aus_id;


--
-- TOC entry 400 (class 1259 OID 17927)
-- Name: bajas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.bajas (
    baj_id integer NOT NULL,
    baj_persona_id integer NOT NULL,
    baj_tipo text NOT NULL,
    baj_causal text NOT NULL,
    baj_causal_detalle text,
    baj_fecha_hecho_generador date NOT NULL,
    baj_fecha_presentacion date NOT NULL,
    baj_empresa_id integer,
    baj_afiliacion_id integer,
    baj_relacion_id integer,
    baj_meses_cotizados integer,
    baj_cesantia_hasta date,
    baj_baja_origen_id integer,
    baj_estado text DEFAULT 'REGISTRADA'::text NOT NULL,
    baj_observacion text,
    baj_usuario_id integer,
    baj_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.bajas OWNER TO postgres;

--
-- TOC entry 399 (class 1259 OID 17926)
-- Name: bajas_baj_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.bajas_baj_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.bajas_baj_id_seq OWNER TO postgres;

--
-- TOC entry 6185 (class 0 OID 0)
-- Dependencies: 399
-- Name: bajas_baj_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.bajas_baj_id_seq OWNED BY public.bajas.baj_id;


--
-- TOC entry 422 (class 1259 OID 18076)
-- Name: bloqueos_mora; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.bloqueos_mora (
    blm_id integer NOT NULL,
    blm_empresa_id integer NOT NULL,
    blm_fecha_inicio date NOT NULL,
    blm_fecha_fin date,
    blm_estado text DEFAULT 'ACTIVO'::text NOT NULL,
    blm_solo_emergencias boolean DEFAULT true NOT NULL,
    blm_motivo_bloqueo text,
    blm_motivo_levantamiento text,
    blm_usuario_activa_id integer,
    blm_usuario_levanta_id integer,
    blm_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    blm_actualizado_en timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.bloqueos_mora OWNER TO postgres;

--
-- TOC entry 421 (class 1259 OID 18075)
-- Name: bloqueos_mora_blm_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.bloqueos_mora_blm_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.bloqueos_mora_blm_id_seq OWNER TO postgres;

--
-- TOC entry 6186 (class 0 OID 0)
-- Dependencies: 421
-- Name: bloqueos_mora_blm_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.bloqueos_mora_blm_id_seq OWNED BY public.bloqueos_mora.blm_id;


--
-- TOC entry 268 (class 1259 OID 16844)
-- Name: camas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.camas (
    cms_id integer NOT NULL,
    cms_numero text NOT NULL,
    cms_servicio text NOT NULL,
    cms_tipo text NOT NULL,
    cms_establecimiento_id integer NOT NULL,
    cms_piso integer NOT NULL,
    cms_sala text NOT NULL,
    cms_estado text DEFAULT 'disponible'::text NOT NULL
);


ALTER TABLE public.camas OWNER TO postgres;

--
-- TOC entry 267 (class 1259 OID 16843)
-- Name: camas_cms_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.camas_cms_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.camas_cms_id_seq OWNER TO postgres;

--
-- TOC entry 6187 (class 0 OID 0)
-- Dependencies: 267
-- Name: camas_cms_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.camas_cms_id_seq OWNED BY public.camas.cms_id;


--
-- TOC entry 278 (class 1259 OID 16896)
-- Name: camas_uti; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.camas_uti (
    cut_id integer NOT NULL,
    cut_numero text NOT NULL,
    cut_sector text NOT NULL,
    cut_paciente text,
    cut_ci text,
    cut_diagnostico text,
    cut_medico text,
    cut_dias_internado integer DEFAULT 0 NOT NULL,
    cut_estado text DEFAULT 'disponible'::text NOT NULL,
    cut_pa text DEFAULT '-'::text NOT NULL,
    cut_spo2 integer DEFAULT 0 NOT NULL,
    cut_fc integer DEFAULT 0 NOT NULL,
    cut_temp double precision DEFAULT 0 NOT NULL,
    cut_fr integer DEFAULT 0 NOT NULL,
    cut_eliminado boolean DEFAULT false NOT NULL
);


ALTER TABLE public.camas_uti OWNER TO postgres;

--
-- TOC entry 277 (class 1259 OID 16895)
-- Name: camas_uti_cut_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.camas_uti_cut_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.camas_uti_cut_id_seq OWNER TO postgres;

--
-- TOC entry 6188 (class 0 OID 0)
-- Dependencies: 277
-- Name: camas_uti_cut_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.camas_uti_cut_id_seq OWNED BY public.camas_uti.cut_id;


--
-- TOC entry 340 (class 1259 OID 17239)
-- Name: caso_social_derivaciones; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.caso_social_derivaciones (
    csd_id integer NOT NULL,
    csd_caso_id integer NOT NULL,
    csd_institucion text NOT NULL,
    csd_motivo text NOT NULL,
    csd_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    csd_estado text DEFAULT 'pendiente'::text NOT NULL
);


ALTER TABLE public.caso_social_derivaciones OWNER TO postgres;

--
-- TOC entry 339 (class 1259 OID 17238)
-- Name: caso_social_derivaciones_csd_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.caso_social_derivaciones_csd_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.caso_social_derivaciones_csd_id_seq OWNER TO postgres;

--
-- TOC entry 6189 (class 0 OID 0)
-- Dependencies: 339
-- Name: caso_social_derivaciones_csd_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.caso_social_derivaciones_csd_id_seq OWNED BY public.caso_social_derivaciones.csd_id;


--
-- TOC entry 338 (class 1259 OID 17229)
-- Name: caso_social_seguimientos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.caso_social_seguimientos (
    css_id integer NOT NULL,
    css_caso_id integer NOT NULL,
    css_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    css_nota text NOT NULL,
    css_trabajador_social text NOT NULL
);


ALTER TABLE public.caso_social_seguimientos OWNER TO postgres;

--
-- TOC entry 337 (class 1259 OID 17228)
-- Name: caso_social_seguimientos_css_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.caso_social_seguimientos_css_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.caso_social_seguimientos_css_id_seq OWNER TO postgres;

--
-- TOC entry 6190 (class 0 OID 0)
-- Dependencies: 337
-- Name: caso_social_seguimientos_css_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.caso_social_seguimientos_css_id_seq OWNED BY public.caso_social_seguimientos.css_id;


--
-- TOC entry 336 (class 1259 OID 17218)
-- Name: casos_sociales; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.casos_sociales (
    cst_id integer NOT NULL,
    cst_establecimiento_id integer NOT NULL,
    cst_fecha_apertura date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    cst_motivo text NOT NULL,
    cst_tipo_vulnerabilidad text NOT NULL,
    cst_valoracion_socioeconomica text,
    cst_valoracion_familiar text,
    cst_trabajador_social text NOT NULL,
    cst_estado text DEFAULT 'abierto'::text NOT NULL,
    cst_fecha_cierre date,
    cst_persona_id integer NOT NULL
);


ALTER TABLE public.casos_sociales OWNER TO postgres;

--
-- TOC entry 335 (class 1259 OID 17217)
-- Name: casos_sociales_cst_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.casos_sociales_cst_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.casos_sociales_cst_id_seq OWNER TO postgres;

--
-- TOC entry 6191 (class 0 OID 0)
-- Dependencies: 335
-- Name: casos_sociales_cst_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.casos_sociales_cst_id_seq OWNED BY public.casos_sociales.cst_id;


--
-- TOC entry 286 (class 1259 OID 16946)
-- Name: checklist_preoperatorio; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.checklist_preoperatorio (
    pre_id integer NOT NULL,
    pre_paciente text NOT NULL,
    pre_ci text NOT NULL,
    pre_cirugia text NOT NULL,
    pre_fecha date NOT NULL,
    pre_items jsonb NOT NULL
);


ALTER TABLE public.checklist_preoperatorio OWNER TO postgres;

--
-- TOC entry 285 (class 1259 OID 16945)
-- Name: checklist_preoperatorio_pre_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.checklist_preoperatorio_pre_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.checklist_preoperatorio_pre_id_seq OWNER TO postgres;

--
-- TOC entry 6192 (class 0 OID 0)
-- Dependencies: 285
-- Name: checklist_preoperatorio_pre_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.checklist_preoperatorio_pre_id_seq OWNED BY public.checklist_preoperatorio.pre_id;


--
-- TOC entry 348 (class 1259 OID 17353)
-- Name: configuracion_interoperabilidad; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.configuracion_interoperabilidad (
    cfi_id integer NOT NULL,
    cfi_hl7_habilitado boolean DEFAULT false NOT NULL,
    cfi_hl7_host text,
    cfi_hl7_puerto integer,
    cfi_hl7_timeout_ms integer DEFAULT 5000 NOT NULL,
    cfi_actualizado_en timestamp(3) without time zone NOT NULL,
    cfi_actualizado_por integer,
    cfi_dicom_ae_title_local text,
    cfi_dicom_habilitado boolean DEFAULT false NOT NULL
);


ALTER TABLE public.configuracion_interoperabilidad OWNER TO postgres;

--
-- TOC entry 347 (class 1259 OID 17352)
-- Name: configuracion_interoperabilidad_cfi_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.configuracion_interoperabilidad_cfi_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.configuracion_interoperabilidad_cfi_id_seq OWNER TO postgres;

--
-- TOC entry 6193 (class 0 OID 0)
-- Dependencies: 347
-- Name: configuracion_interoperabilidad_cfi_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.configuracion_interoperabilidad_cfi_id_seq OWNED BY public.configuracion_interoperabilidad.cfi_id;


--
-- TOC entry 344 (class 1259 OID 17280)
-- Name: consentimientos_acceso; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.consentimientos_acceso (
    cac_id integer NOT NULL,
    cac_otorgado_por text NOT NULL,
    cac_alcance text NOT NULL,
    cac_expiracion timestamp(3) without time zone NOT NULL,
    cac_estado text DEFAULT 'pendiente'::text NOT NULL,
    cac_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    cac_persona_id integer NOT NULL
);


ALTER TABLE public.consentimientos_acceso OWNER TO postgres;

--
-- TOC entry 343 (class 1259 OID 17279)
-- Name: consentimientos_acceso_cac_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.consentimientos_acceso_cac_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.consentimientos_acceso_cac_id_seq OWNER TO postgres;

--
-- TOC entry 6194 (class 0 OID 0)
-- Dependencies: 343
-- Name: consentimientos_acceso_cac_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.consentimientos_acceso_cac_id_seq OWNED BY public.consentimientos_acceso.cac_id;


--
-- TOC entry 370 (class 1259 OID 17482)
-- Name: consentimientos_procedimiento; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.consentimientos_procedimiento (
    cop_id integer NOT NULL,
    cop_ci text NOT NULL,
    cop_paciente text NOT NULL,
    cop_origen_tipo text NOT NULL,
    cop_origen_id integer NOT NULL,
    cop_procedimiento_descripcion text NOT NULL,
    cop_riesgos_explicados text,
    cop_medico_id integer,
    cop_ci_confirmacion text,
    cop_estado text DEFAULT 'pendiente'::text NOT NULL,
    cop_fecha_otorgado timestamp(3) without time zone,
    cop_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    cop_persona_id integer
);


ALTER TABLE public.consentimientos_procedimiento OWNER TO postgres;

--
-- TOC entry 369 (class 1259 OID 17481)
-- Name: consentimientos_procedimiento_cop_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.consentimientos_procedimiento_cop_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.consentimientos_procedimiento_cop_id_seq OWNER TO postgres;

--
-- TOC entry 6195 (class 0 OID 0)
-- Dependencies: 369
-- Name: consentimientos_procedimiento_cop_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.consentimientos_procedimiento_cop_id_seq OWNED BY public.consentimientos_procedimiento.cop_id;


--
-- TOC entry 358 (class 1259 OID 17417)
-- Name: consultas_odontologicas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.consultas_odontologicas (
    cod_id integer NOT NULL,
    cod_ci text NOT NULL,
    cod_paciente text NOT NULL,
    cod_odontologo_id integer,
    cod_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    cod_motivo text NOT NULL,
    cod_diagnostico text NOT NULL,
    cod_procedimientos_realizados text,
    cod_odontograma jsonb DEFAULT '[]'::jsonb NOT NULL,
    cod_estado text DEFAULT 'atendida'::text NOT NULL,
    cod_persona_id integer,
    cod_nota_consulta_id integer,
    cod_reserva_id integer
);


ALTER TABLE public.consultas_odontologicas OWNER TO postgres;

--
-- TOC entry 357 (class 1259 OID 17416)
-- Name: consultas_odontologicas_cod_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.consultas_odontologicas_cod_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.consultas_odontologicas_cod_id_seq OWNER TO postgres;

--
-- TOC entry 6196 (class 0 OID 0)
-- Dependencies: 357
-- Name: consultas_odontologicas_cod_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.consultas_odontologicas_cod_id_seq OWNED BY public.consultas_odontologicas.cod_id;


--
-- TOC entry 232 (class 1259 OID 16489)
-- Name: consultorios; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.consultorios (
    cns_id integer NOT NULL,
    cns_nombre text NOT NULL,
    cns_establecimiento_id integer NOT NULL,
    cns_especialidad_id integer NOT NULL,
    cns_piso integer NOT NULL,
    cns_numero text NOT NULL,
    cns_activo boolean DEFAULT true NOT NULL
);


ALTER TABLE public.consultorios OWNER TO postgres;

--
-- TOC entry 231 (class 1259 OID 16488)
-- Name: consultorios_cns_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.consultorios_cns_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.consultorios_cns_id_seq OWNER TO postgres;

--
-- TOC entry 6197 (class 0 OID 0)
-- Dependencies: 231
-- Name: consultorios_cns_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.consultorios_cns_id_seq OWNED BY public.consultorios.cns_id;


--
-- TOC entry 418 (class 1259 OID 18052)
-- Name: convenios_pago; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.convenios_pago (
    cvp_id integer NOT NULL,
    cvp_empresa_id integer NOT NULL,
    cvp_numero_convenio text NOT NULL,
    cvp_fecha_suscripcion date NOT NULL,
    cvp_monto_total numeric(14,2) NOT NULL,
    cvp_cuota_inicial numeric(14,2) NOT NULL,
    cvp_saldo_insoluto numeric(14,2) NOT NULL,
    cvp_numero_cuotas integer NOT NULL,
    cvp_tasa_interes_mensual numeric(5,2) DEFAULT 1.00 NOT NULL,
    cvp_estado text DEFAULT 'VIGENTE'::text NOT NULL,
    cvp_cuotas_incumplidas integer DEFAULT 0 NOT NULL,
    cvp_aportes_corrientes_al_dia boolean DEFAULT true NOT NULL,
    cvp_observaciones text,
    cvp_usuario_id integer,
    cvp_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    cvp_actualizado_en timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.convenios_pago OWNER TO postgres;

--
-- TOC entry 417 (class 1259 OID 18051)
-- Name: convenios_pago_cvp_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.convenios_pago_cvp_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.convenios_pago_cvp_id_seq OWNER TO postgres;

--
-- TOC entry 6198 (class 0 OID 0)
-- Dependencies: 417
-- Name: convenios_pago_cvp_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.convenios_pago_cvp_id_seq OWNED BY public.convenios_pago.cvp_id;


--
-- TOC entry 420 (class 1259 OID 18066)
-- Name: cuotas_convenio; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.cuotas_convenio (
    cuc_id integer NOT NULL,
    cuc_convenio_id integer NOT NULL,
    cuc_numero_cuota integer NOT NULL,
    cuc_fecha_vencimiento date NOT NULL,
    cuc_saldo_inicial_cuota numeric(14,2) NOT NULL,
    cuc_interes_cuota numeric(14,2) NOT NULL,
    cuc_capital_cuota numeric(14,2) NOT NULL,
    cuc_total_cuota numeric(14,2) NOT NULL,
    cuc_estado text DEFAULT 'PENDIENTE'::text NOT NULL,
    cuc_fecha_pago date,
    cuc_monto_pagado numeric(14,2),
    cuc_observaciones text
);


ALTER TABLE public.cuotas_convenio OWNER TO postgres;

--
-- TOC entry 419 (class 1259 OID 18065)
-- Name: cuotas_convenio_cuc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.cuotas_convenio_cuc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.cuotas_convenio_cuc_id_seq OWNER TO postgres;

--
-- TOC entry 6199 (class 0 OID 0)
-- Dependencies: 419
-- Name: cuotas_convenio_cuc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.cuotas_convenio_cuc_id_seq OWNED BY public.cuotas_convenio.cuc_id;


--
-- TOC entry 404 (class 1259 OID 17973)
-- Name: detalles_aporte; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.detalles_aporte (
    dap_id integer NOT NULL,
    dap_planilla_id integer NOT NULL,
    dap_ci_trabajador text,
    dap_nombre_trabajador text,
    dap_total_ganado numeric(14,2) NOT NULL,
    dap_haber_basico numeric(14,2) NOT NULL,
    dap_smn_vigente numeric(14,2) DEFAULT 3300.00 NOT NULL,
    dap_es_planilla_diferencia boolean DEFAULT false NOT NULL,
    dap_base_calculo numeric(14,2) NOT NULL,
    dap_porcentaje_aporte numeric(5,2) NOT NULL,
    dap_monto_aporte numeric(14,2) NOT NULL,
    dap_cargo text,
    dap_observacion text
);


ALTER TABLE public.detalles_aporte OWNER TO postgres;

--
-- TOC entry 403 (class 1259 OID 17972)
-- Name: detalles_aporte_dap_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.detalles_aporte_dap_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.detalles_aporte_dap_id_seq OWNER TO postgres;

--
-- TOC entry 6200 (class 0 OID 0)
-- Dependencies: 403
-- Name: detalles_aporte_dap_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.detalles_aporte_dap_id_seq OWNED BY public.detalles_aporte.dap_id;


--
-- TOC entry 398 (class 1259 OID 17901)
-- Name: detalles_planilla_cotizacion; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.detalles_planilla_cotizacion (
    dpc_id integer NOT NULL,
    dpc_planilla_id integer NOT NULL,
    dpc_tipo_asegurado text NOT NULL,
    dpc_cantidad_titulares integer DEFAULT 0 NOT NULL,
    dpc_cantidad_beneficiarios integer DEFAULT 0 NOT NULL,
    dpc_monto_titulares numeric(14,2) DEFAULT 0 NOT NULL,
    dpc_monto_beneficiarios numeric(14,2) DEFAULT 0 NOT NULL
);


ALTER TABLE public.detalles_planilla_cotizacion OWNER TO postgres;

--
-- TOC entry 397 (class 1259 OID 17900)
-- Name: detalles_planilla_cotizacion_dpc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.detalles_planilla_cotizacion_dpc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.detalles_planilla_cotizacion_dpc_id_seq OWNER TO postgres;

--
-- TOC entry 6201 (class 0 OID 0)
-- Dependencies: 397
-- Name: detalles_planilla_cotizacion_dpc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.detalles_planilla_cotizacion_dpc_id_seq OWNED BY public.detalles_planilla_cotizacion.dpc_id;


--
-- TOC entry 238 (class 1259 OID 16519)
-- Name: diagnosticos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.diagnosticos (
    dgn_id integer NOT NULL,
    dgn_codigo_cie10 text NOT NULL,
    dgn_nombre text NOT NULL,
    dgn_categoria text NOT NULL,
    dgn_activo boolean DEFAULT true NOT NULL
);


ALTER TABLE public.diagnosticos OWNER TO postgres;

--
-- TOC entry 237 (class 1259 OID 16518)
-- Name: diagnosticos_dgn_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.diagnosticos_dgn_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.diagnosticos_dgn_id_seq OWNER TO postgres;

--
-- TOC entry 6202 (class 0 OID 0)
-- Dependencies: 237
-- Name: diagnosticos_dgn_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.diagnosticos_dgn_id_seq OWNED BY public.diagnosticos.dgn_id;


--
-- TOC entry 382 (class 1259 OID 17631)
-- Name: documentos_respaldo; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.documentos_respaldo (
    dcr_id integer NOT NULL,
    dcr_persona_id integer,
    dcr_tipo_documento text NOT NULL,
    dcr_numero_documento text,
    dcr_fecha_emision date,
    dcr_entidad_emisora text,
    dcr_estado_validacion text DEFAULT 'PENDIENTE'::text NOT NULL,
    dcr_observacion text,
    dcr_usuario_registro integer,
    dcr_fecha_registro timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    dcr_baja_id integer
);


ALTER TABLE public.documentos_respaldo OWNER TO postgres;

--
-- TOC entry 381 (class 1259 OID 17630)
-- Name: documentos_respaldo_dcr_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.documentos_respaldo_dcr_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.documentos_respaldo_dcr_id_seq OWNER TO postgres;

--
-- TOC entry 6203 (class 0 OID 0)
-- Dependencies: 381
-- Name: documentos_respaldo_dcr_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.documentos_respaldo_dcr_id_seq OWNED BY public.documentos_respaldo.dcr_id;


--
-- TOC entry 360 (class 1259 OID 17429)
-- Name: donantes_sangre; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.donantes_sangre (
    dsg_id integer NOT NULL,
    dsg_ci text NOT NULL,
    dsg_nombre text NOT NULL,
    dsg_tipo_sangre text NOT NULL,
    dsg_telefono text,
    dsg_fecha_ultima_donacion date,
    dsg_apto boolean DEFAULT true NOT NULL
);


ALTER TABLE public.donantes_sangre OWNER TO postgres;

--
-- TOC entry 359 (class 1259 OID 17428)
-- Name: donantes_sangre_dsg_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.donantes_sangre_dsg_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.donantes_sangre_dsg_id_seq OWNER TO postgres;

--
-- TOC entry 6204 (class 0 OID 0)
-- Dependencies: 359
-- Name: donantes_sangre_dsg_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.donantes_sangre_dsg_id_seq OWNED BY public.donantes_sangre.dsg_id;


--
-- TOC entry 244 (class 1259 OID 16549)
-- Name: empresas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.empresas (
    mpr_id integer NOT NULL,
    mpr_razon_social text NOT NULL,
    mpr_nit text NOT NULL,
    mpr_direccion text NOT NULL,
    mpr_telefono text NOT NULL,
    mpr_sector text NOT NULL,
    mpr_estado text DEFAULT 'activo'::text NOT NULL,
    mpr_fecha_afiliacion timestamp(3) without time zone NOT NULL,
    mpr_tipo_empleador text DEFAULT 'PRIVADO'::text NOT NULL,
    mpr_fecha_emision_licencia date,
    mpr_nro_resolucion_asuss text,
    mpr_representante_legal text
);


ALTER TABLE public.empresas OWNER TO postgres;

--
-- TOC entry 243 (class 1259 OID 16548)
-- Name: empresas_mpr_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.empresas_mpr_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.empresas_mpr_id_seq OWNER TO postgres;

--
-- TOC entry 6205 (class 0 OID 0)
-- Dependencies: 243
-- Name: empresas_mpr_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.empresas_mpr_id_seq OWNED BY public.empresas.mpr_id;


--
-- TOC entry 366 (class 1259 OID 17461)
-- Name: enfermedades_notificables; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.enfermedades_notificables (
    enn_id integer NOT NULL,
    enn_codigo_cie10 text NOT NULL,
    enn_nombre text NOT NULL,
    enn_tipo_notificacion text NOT NULL,
    enn_activo boolean DEFAULT true NOT NULL
);


ALTER TABLE public.enfermedades_notificables OWNER TO postgres;

--
-- TOC entry 365 (class 1259 OID 17460)
-- Name: enfermedades_notificables_enn_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.enfermedades_notificables_enn_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.enfermedades_notificables_enn_id_seq OWNER TO postgres;

--
-- TOC entry 6206 (class 0 OID 0)
-- Dependencies: 365
-- Name: enfermedades_notificables_enn_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.enfermedades_notificables_enn_id_seq OWNED BY public.enfermedades_notificables.enn_id;


--
-- TOC entry 236 (class 1259 OID 16509)
-- Name: enfermeras; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.enfermeras (
    enf_id integer NOT NULL,
    enf_ci text NOT NULL,
    enf_nombre text NOT NULL,
    enf_apellido_paterno text NOT NULL,
    enf_apellido_materno text NOT NULL,
    enf_registro_profesional text NOT NULL,
    enf_area text NOT NULL,
    enf_establecimiento_id integer NOT NULL,
    enf_telefono text NOT NULL,
    enf_email text NOT NULL,
    enf_usuario_id integer,
    enf_estado text DEFAULT 'activo'::text NOT NULL
);


ALTER TABLE public.enfermeras OWNER TO postgres;

--
-- TOC entry 235 (class 1259 OID 16508)
-- Name: enfermeras_enf_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.enfermeras_enf_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.enfermeras_enf_id_seq OWNER TO postgres;

--
-- TOC entry 6207 (class 0 OID 0)
-- Dependencies: 235
-- Name: enfermeras_enf_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.enfermeras_enf_id_seq OWNED BY public.enfermeras.enf_id;


--
-- TOC entry 272 (class 1259 OID 16866)
-- Name: equipos_imagen; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.equipos_imagen (
    eqp_id integer NOT NULL,
    eqp_nombre text NOT NULL,
    eqp_tipo text NOT NULL,
    eqp_marca text NOT NULL,
    eqp_modelo text NOT NULL,
    eqp_sala text NOT NULL,
    eqp_estado text DEFAULT 'operativo'::text NOT NULL
);


ALTER TABLE public.equipos_imagen OWNER TO postgres;

--
-- TOC entry 271 (class 1259 OID 16865)
-- Name: equipos_imagen_eqp_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.equipos_imagen_eqp_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.equipos_imagen_eqp_id_seq OWNER TO postgres;

--
-- TOC entry 6208 (class 0 OID 0)
-- Dependencies: 271
-- Name: equipos_imagen_eqp_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.equipos_imagen_eqp_id_seq OWNED BY public.equipos_imagen.eqp_id;


--
-- TOC entry 274 (class 1259 OID 16876)
-- Name: equipos_lab; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.equipos_lab (
    eql_id integer NOT NULL,
    eql_codigo text NOT NULL,
    eql_nombre text NOT NULL,
    eql_marca text NOT NULL,
    eql_modelo text NOT NULL,
    eql_serie text NOT NULL,
    eql_categoria text NOT NULL,
    eql_ubicacion text NOT NULL,
    eql_fecha_adquisicion date NOT NULL,
    eql_fecha_ultimo_mantenimiento date NOT NULL,
    eql_fecha_proximo_mantenimiento date NOT NULL,
    eql_estado text DEFAULT 'operativo'::text NOT NULL
);


ALTER TABLE public.equipos_lab OWNER TO postgres;

--
-- TOC entry 273 (class 1259 OID 16875)
-- Name: equipos_lab_eql_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.equipos_lab_eql_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.equipos_lab_eql_id_seq OWNER TO postgres;

--
-- TOC entry 6209 (class 0 OID 0)
-- Dependencies: 273
-- Name: equipos_lab_eql_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.equipos_lab_eql_id_seq OWNED BY public.equipos_lab.eql_id;


--
-- TOC entry 280 (class 1259 OID 16913)
-- Name: equipos_uti; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.equipos_uti (
    equ_id integer NOT NULL,
    equ_nombre text NOT NULL,
    equ_tipo text NOT NULL,
    equ_marca text NOT NULL,
    equ_cama text,
    equ_estado text DEFAULT 'operativo'::text NOT NULL,
    equ_cantidad integer DEFAULT 1 NOT NULL,
    equ_numero_serie text NOT NULL,
    equ_eliminado boolean DEFAULT false NOT NULL
);


ALTER TABLE public.equipos_uti OWNER TO postgres;

--
-- TOC entry 279 (class 1259 OID 16912)
-- Name: equipos_uti_equ_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.equipos_uti_equ_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.equipos_uti_equ_id_seq OWNER TO postgres;

--
-- TOC entry 6210 (class 0 OID 0)
-- Dependencies: 279
-- Name: equipos_uti_equ_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.equipos_uti_equ_id_seq OWNED BY public.equipos_uti.equ_id;


--
-- TOC entry 230 (class 1259 OID 16479)
-- Name: especialidades; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.especialidades (
    spc_id integer NOT NULL,
    spc_nombre text NOT NULL,
    spc_descripcion text NOT NULL,
    spc_duracion_consulta integer NOT NULL,
    spc_fichas_virtuales integer NOT NULL,
    spc_fichas_presenciales integer NOT NULL,
    spc_activa boolean DEFAULT true NOT NULL,
    spc_codigo text
);


ALTER TABLE public.especialidades OWNER TO postgres;

--
-- TOC entry 229 (class 1259 OID 16478)
-- Name: especialidades_spc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.especialidades_spc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.especialidades_spc_id_seq OWNER TO postgres;

--
-- TOC entry 6211 (class 0 OID 0)
-- Dependencies: 229
-- Name: especialidades_spc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.especialidades_spc_id_seq OWNED BY public.especialidades.spc_id;


--
-- TOC entry 228 (class 1259 OID 16469)
-- Name: establecimientos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.establecimientos (
    stb_id integer NOT NULL,
    stb_nombre text NOT NULL,
    stb_tipo text NOT NULL,
    stb_departamento text NOT NULL,
    stb_ciudad text NOT NULL,
    stb_direccion text NOT NULL,
    stb_telefono text NOT NULL,
    stb_nivel text NOT NULL,
    stb_ente_gestor text NOT NULL,
    stb_estado text DEFAULT 'activo'::text NOT NULL,
    stb_admin_usuario_id integer
);


ALTER TABLE public.establecimientos OWNER TO postgres;

--
-- TOC entry 227 (class 1259 OID 16468)
-- Name: establecimientos_stb_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.establecimientos_stb_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.establecimientos_stb_id_seq OWNER TO postgres;

--
-- TOC entry 6212 (class 0 OID 0)
-- Dependencies: 227
-- Name: establecimientos_stb_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.establecimientos_stb_id_seq OWNED BY public.establecimientos.stb_id;


--
-- TOC entry 342 (class 1259 OID 17270)
-- Name: estudios_dicom; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.estudios_dicom (
    edc_id integer NOT NULL,
    edc_solicitud_imagen_id integer,
    edc_study_instance_uid text NOT NULL,
    edc_accession_number text NOT NULL,
    edc_modality text NOT NULL,
    edc_patient_id text NOT NULL,
    edc_study_date date NOT NULL,
    edc_study_description text NOT NULL,
    edc_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.estudios_dicom OWNER TO postgres;

--
-- TOC entry 341 (class 1259 OID 17269)
-- Name: estudios_dicom_edc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.estudios_dicom_edc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.estudios_dicom_edc_id_seq OWNER TO postgres;

--
-- TOC entry 6213 (class 0 OID 0)
-- Dependencies: 341
-- Name: estudios_dicom_edc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.estudios_dicom_edc_id_seq OWNED BY public.estudios_dicom.edc_id;


--
-- TOC entry 276 (class 1259 OID 16886)
-- Name: estudios_lab; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.estudios_lab (
    est_id integer NOT NULL,
    est_codigo text NOT NULL,
    est_nombre text NOT NULL,
    est_categoria text NOT NULL,
    est_muestra text NOT NULL,
    est_tiempo_horas integer NOT NULL,
    est_activo boolean DEFAULT true NOT NULL
);


ALTER TABLE public.estudios_lab OWNER TO postgres;

--
-- TOC entry 275 (class 1259 OID 16885)
-- Name: estudios_lab_est_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.estudios_lab_est_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.estudios_lab_est_id_seq OWNER TO postgres;

--
-- TOC entry 6214 (class 0 OID 0)
-- Dependencies: 275
-- Name: estudios_lab_est_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.estudios_lab_est_id_seq OWNED BY public.estudios_lab.est_id;


--
-- TOC entry 322 (class 1259 OID 17130)
-- Name: eventos_auditoria; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.eventos_auditoria (
    aud_id integer NOT NULL,
    aud_fecha date NOT NULL,
    aud_hora text NOT NULL,
    aud_usuario text NOT NULL,
    aud_tipo text NOT NULL,
    aud_modulo text NOT NULL,
    aud_descripcion text NOT NULL,
    aud_resultado text NOT NULL
);


ALTER TABLE public.eventos_auditoria OWNER TO postgres;

--
-- TOC entry 321 (class 1259 OID 17129)
-- Name: eventos_auditoria_aud_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.eventos_auditoria_aud_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.eventos_auditoria_aud_id_seq OWNER TO postgres;

--
-- TOC entry 6215 (class 0 OID 0)
-- Dependencies: 321
-- Name: eventos_auditoria_aud_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.eventos_auditoria_aud_id_seq OWNED BY public.eventos_auditoria.aud_id;


--
-- TOC entry 352 (class 1259 OID 17386)
-- Name: eventos_dicom; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.eventos_dicom (
    evd_id integer NOT NULL,
    evd_study_instance_uid text,
    evd_sop_instance_uid text,
    evd_estado text NOT NULL,
    evd_emparejado boolean DEFAULT false NOT NULL,
    evd_motivo text,
    evd_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.eventos_dicom OWNER TO postgres;

--
-- TOC entry 351 (class 1259 OID 17385)
-- Name: eventos_dicom_evd_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.eventos_dicom_evd_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.eventos_dicom_evd_id_seq OWNER TO postgres;

--
-- TOC entry 6216 (class 0 OID 0)
-- Dependencies: 351
-- Name: eventos_dicom_evd_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.eventos_dicom_evd_id_seq OWNED BY public.eventos_dicom.evd_id;


--
-- TOC entry 318 (class 1259 OID 17110)
-- Name: eventos_trazabilidad; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.eventos_trazabilidad (
    trz_id integer NOT NULL,
    trz_fecha date NOT NULL,
    trz_hora text NOT NULL,
    trz_usuario text NOT NULL,
    trz_tipo text NOT NULL,
    trz_accion text NOT NULL,
    trz_modulo text NOT NULL,
    trz_detalle text NOT NULL,
    trz_ip text NOT NULL
);


ALTER TABLE public.eventos_trazabilidad OWNER TO postgres;

--
-- TOC entry 317 (class 1259 OID 17109)
-- Name: eventos_trazabilidad_trz_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.eventos_trazabilidad_trz_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.eventos_trazabilidad_trz_id_seq OWNER TO postgres;

--
-- TOC entry 6217 (class 0 OID 0)
-- Dependencies: 317
-- Name: eventos_trazabilidad_trz_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.eventos_trazabilidad_trz_id_seq OWNED BY public.eventos_trazabilidad.trz_id;


--
-- TOC entry 292 (class 1259 OID 16977)
-- Name: evoluciones_medicas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.evoluciones_medicas (
    vlc_id integer NOT NULL,
    vlc_paciente_id integer NOT NULL,
    vlc_fecha date NOT NULL,
    vlc_hora text NOT NULL,
    vlc_medico text NOT NULL,
    vlc_subjetivo text NOT NULL,
    vlc_objetivo text NOT NULL,
    vlc_plan text NOT NULL
);


ALTER TABLE public.evoluciones_medicas OWNER TO postgres;

--
-- TOC entry 291 (class 1259 OID 16976)
-- Name: evoluciones_medicas_vlc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.evoluciones_medicas_vlc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.evoluciones_medicas_vlc_id_seq OWNER TO postgres;

--
-- TOC entry 6218 (class 0 OID 0)
-- Dependencies: 291
-- Name: evoluciones_medicas_vlc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.evoluciones_medicas_vlc_id_seq OWNED BY public.evoluciones_medicas.vlc_id;


--
-- TOC entry 388 (class 1259 OID 17782)
-- Name: fichas_ginecologicas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.fichas_ginecologicas (
    fgi_id integer NOT NULL,
    fgi_persona_id integer,
    fgi_reserva_id integer,
    fgi_nota_consulta_id integer,
    fgi_ci text NOT NULL,
    fgi_paciente text NOT NULL,
    fgi_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fgi_menarquia_edad integer,
    fgi_fum date,
    fgi_ciclo_duracion_dias integer,
    fgi_ciclo_frecuencia_dias integer,
    fgi_ciclo_regular boolean,
    fgi_caracteristicas_sangrado text,
    fgi_dismenorrea text,
    fgi_menopausia boolean,
    fgi_edad_menopausia integer,
    fgi_metodo_anticonceptivo text,
    fgi_antecedentes_ginecologicos text,
    fgi_antecedentes_its text,
    fgi_inspeccion_genital text,
    fgi_especuloscopia text,
    fgi_cuello_uterino text,
    fgi_flujo_vaginal text,
    fgi_tacto_vaginal text,
    fgi_utero_anexos text,
    fgi_hallazgos text,
    fgi_pap_fecha date,
    fgi_pap_resultado text,
    fgi_hpv_fecha date,
    fgi_hpv_resultado text,
    fgi_mamografia_fecha date,
    fgi_mamografia_resultado text,
    fgi_procedimientos text
);


ALTER TABLE public.fichas_ginecologicas OWNER TO postgres;

--
-- TOC entry 387 (class 1259 OID 17781)
-- Name: fichas_ginecologicas_fgi_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.fichas_ginecologicas_fgi_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.fichas_ginecologicas_fgi_id_seq OWNER TO postgres;

--
-- TOC entry 6219 (class 0 OID 0)
-- Dependencies: 387
-- Name: fichas_ginecologicas_fgi_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.fichas_ginecologicas_fgi_id_seq OWNED BY public.fichas_ginecologicas.fgi_id;


--
-- TOC entry 390 (class 1259 OID 17792)
-- Name: fichas_obstetricas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.fichas_obstetricas (
    fob_id integer NOT NULL,
    fob_persona_id integer,
    fob_reserva_id integer,
    fob_nota_consulta_id integer,
    fob_ci text NOT NULL,
    fob_paciente text NOT NULL,
    fob_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fob_gestaciones integer,
    fob_partos integer,
    fob_cesareas integer,
    fob_abortos integer,
    fob_hijos_vivos integer,
    fob_complicaciones_previas text,
    fob_fum date,
    fob_eg_semanas integer,
    fob_eg_dias integer,
    fob_fpp date,
    fob_tipo_embarazo text,
    fob_embarazo_riesgo boolean,
    fob_motivo_riesgo text,
    fob_numero_controles integer,
    fob_peso double precision,
    fob_presion_arterial text,
    fob_altura_uterina double precision,
    fob_fcf integer,
    fob_movimientos_fetales boolean,
    fob_presentacion_fetal text,
    fob_edema text,
    fob_sangrado boolean,
    fob_contracciones boolean,
    fob_signos_alarma text,
    fob_grupo_rh text,
    fob_laboratorios text,
    fob_ecografia text,
    fob_tamizajes text
);


ALTER TABLE public.fichas_obstetricas OWNER TO postgres;

--
-- TOC entry 389 (class 1259 OID 17791)
-- Name: fichas_obstetricas_fob_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.fichas_obstetricas_fob_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.fichas_obstetricas_fob_id_seq OWNER TO postgres;

--
-- TOC entry 6220 (class 0 OID 0)
-- Dependencies: 389
-- Name: fichas_obstetricas_fob_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.fichas_obstetricas_fob_id_seq OWNED BY public.fichas_obstetricas.fob_id;


--
-- TOC entry 394 (class 1259 OID 17812)
-- Name: fichas_oftalmologicas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.fichas_oftalmologicas (
    fof_id integer NOT NULL,
    fof_persona_id integer,
    fof_reserva_id integer,
    fof_nota_consulta_id integer,
    fof_ci text NOT NULL,
    fof_paciente text NOT NULL,
    fof_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fof_av_sc_od text,
    fof_av_sc_oi text,
    fof_av_cc_od text,
    fof_av_cc_oi text,
    fof_esfera_od double precision,
    fof_cilindro_od double precision,
    fof_eje_od integer,
    fof_adicion_od double precision,
    fof_esfera_oi double precision,
    fof_cilindro_oi double precision,
    fof_eje_oi integer,
    fof_adicion_oi double precision,
    fof_distancia_pupilar double precision,
    fof_examen_od jsonb DEFAULT '{}'::jsonb NOT NULL,
    fof_examen_oi jsonb DEFAULT '{}'::jsonb NOT NULL,
    fof_pio_od double precision,
    fof_pio_oi double precision,
    fof_pio_metodo text,
    fof_movimientos_oculares text,
    fof_alineacion text,
    fof_diplopia boolean,
    fof_campos_visuales text,
    fof_diagnostico_lateralidad text,
    fof_diagnostico_detalle text
);


ALTER TABLE public.fichas_oftalmologicas OWNER TO postgres;

--
-- TOC entry 393 (class 1259 OID 17811)
-- Name: fichas_oftalmologicas_fof_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.fichas_oftalmologicas_fof_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.fichas_oftalmologicas_fof_id_seq OWNER TO postgres;

--
-- TOC entry 6221 (class 0 OID 0)
-- Dependencies: 393
-- Name: fichas_oftalmologicas_fof_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.fichas_oftalmologicas_fof_id_seq OWNED BY public.fichas_oftalmologicas.fof_id;


--
-- TOC entry 392 (class 1259 OID 17802)
-- Name: fichas_pediatricas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.fichas_pediatricas (
    fpe_id integer NOT NULL,
    fpe_persona_id integer,
    fpe_reserva_id integer,
    fpe_nota_consulta_id integer,
    fpe_ci text NOT NULL,
    fpe_paciente text NOT NULL,
    fpe_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fpe_desarrollo_motor text,
    fpe_desarrollo_lenguaje text,
    fpe_desarrollo_social text,
    fpe_desarrollo_cognitivo text,
    fpe_hitos_alcanzados text,
    fpe_lactancia text,
    fpe_alimentacion_complementaria text,
    fpe_alimentacion_actual text,
    fpe_evaluacion_nutricional text,
    fpe_prematuridad boolean,
    fpe_semanas_gestacion_nacer integer,
    fpe_peso_nacer double precision,
    fpe_complicaciones_neonatales text,
    fpe_hospitalizaciones text,
    fpe_responsable_nombre text,
    fpe_responsable_parentesco text
);


ALTER TABLE public.fichas_pediatricas OWNER TO postgres;

--
-- TOC entry 391 (class 1259 OID 17801)
-- Name: fichas_pediatricas_fpe_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.fichas_pediatricas_fpe_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.fichas_pediatricas_fpe_id_seq OWNER TO postgres;

--
-- TOC entry 6222 (class 0 OID 0)
-- Dependencies: 391
-- Name: fichas_pediatricas_fpe_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.fichas_pediatricas_fpe_id_seq OWNED BY public.fichas_pediatricas.fpe_id;


--
-- TOC entry 334 (class 1259 OID 17191)
-- Name: hl7_mensajes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.hl7_mensajes (
    hl7_id integer NOT NULL,
    hl7_tipo text NOT NULL,
    hl7_entidad_tipo text NOT NULL,
    hl7_entidad_id integer NOT NULL,
    hl7_contenido text NOT NULL,
    hl7_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    hl7_enviado_en timestamp(3) without time zone,
    hl7_estado text DEFAULT 'pendiente'::text NOT NULL,
    hl7_intentos integer DEFAULT 0 NOT NULL,
    hl7_ultimo_error text
);


ALTER TABLE public.hl7_mensajes OWNER TO postgres;

--
-- TOC entry 333 (class 1259 OID 17190)
-- Name: hl7_mensajes_hl7_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.hl7_mensajes_hl7_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.hl7_mensajes_hl7_id_seq OWNER TO postgres;

--
-- TOC entry 6223 (class 0 OID 0)
-- Dependencies: 333
-- Name: hl7_mensajes_hl7_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.hl7_mensajes_hl7_id_seq OWNED BY public.hl7_mensajes.hl7_id;


--
-- TOC entry 320 (class 1259 OID 17121)
-- Name: indicadores_asuss; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.indicadores_asuss (
    ind_id integer NOT NULL,
    ind_nombre text NOT NULL,
    ind_valor double precision NOT NULL,
    ind_meta double precision NOT NULL,
    ind_unidad text NOT NULL,
    ind_tendencia text NOT NULL,
    ind_categoria text NOT NULL,
    ind_descripcion text NOT NULL,
    ind_cumple boolean NOT NULL
);


ALTER TABLE public.indicadores_asuss OWNER TO postgres;

--
-- TOC entry 319 (class 1259 OID 17120)
-- Name: indicadores_asuss_ind_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.indicadores_asuss_ind_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.indicadores_asuss_ind_id_seq OWNER TO postgres;

--
-- TOC entry 6224 (class 0 OID 0)
-- Dependencies: 319
-- Name: indicadores_asuss_ind_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.indicadores_asuss_ind_id_seq OWNED BY public.indicadores_asuss.ind_id;


--
-- TOC entry 416 (class 1259 OID 18041)
-- Name: informes_coactivos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.informes_coactivos (
    ipc_id integer NOT NULL,
    ipc_empresa_id integer NOT NULL,
    ipc_nota_cargo_id integer,
    ipc_numero_informe text NOT NULL,
    ipc_fecha_emision date NOT NULL,
    ipc_monto_coactivo numeric(14,2) NOT NULL,
    ipc_estado_proceso text DEFAULT 'EN_PROCESO'::text NOT NULL,
    ipc_detalle_periodos text,
    ipc_observaciones text,
    ipc_abogado_id integer,
    ipc_usuario_id integer,
    ipc_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    ipc_actualizado_en timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.informes_coactivos OWNER TO postgres;

--
-- TOC entry 415 (class 1259 OID 18040)
-- Name: informes_coactivos_ipc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.informes_coactivos_ipc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.informes_coactivos_ipc_id_seq OWNER TO postgres;

--
-- TOC entry 6225 (class 0 OID 0)
-- Dependencies: 415
-- Name: informes_coactivos_ipc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.informes_coactivos_ipc_id_seq OWNED BY public.informes_coactivos.ipc_id;


--
-- TOC entry 316 (class 1259 OID 17100)
-- Name: informes_imagen; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.informes_imagen (
    inf_id integer NOT NULL,
    inf_paciente text NOT NULL,
    inf_ci text NOT NULL,
    inf_estudio text NOT NULL,
    inf_fecha date NOT NULL,
    inf_radiologo text NOT NULL,
    inf_hallazgos text NOT NULL,
    inf_conclusion text NOT NULL,
    inf_estado text DEFAULT 'borrador'::text NOT NULL,
    inf_solicitud_id integer
);


ALTER TABLE public.informes_imagen OWNER TO postgres;

--
-- TOC entry 315 (class 1259 OID 17099)
-- Name: informes_imagen_inf_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.informes_imagen_inf_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.informes_imagen_inf_id_seq OWNER TO postgres;

--
-- TOC entry 6226 (class 0 OID 0)
-- Dependencies: 315
-- Name: informes_imagen_inf_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.informes_imagen_inf_id_seq OWNED BY public.informes_imagen.inf_id;


--
-- TOC entry 260 (class 1259 OID 16694)
-- Name: ingresos_cabecera; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ingresos_cabecera (
    igc_id integer NOT NULL,
    igc_codigo text NOT NULL,
    igc_almacen_id integer NOT NULL,
    igc_tipo text NOT NULL,
    igc_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    igc_proveedor text NOT NULL,
    igc_observaciones text DEFAULT ''::text NOT NULL,
    igc_estado text DEFAULT 'pendiente'::text NOT NULL
);


ALTER TABLE public.ingresos_cabecera OWNER TO postgres;

--
-- TOC entry 259 (class 1259 OID 16693)
-- Name: ingresos_cabecera_igc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.ingresos_cabecera_igc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ingresos_cabecera_igc_id_seq OWNER TO postgres;

--
-- TOC entry 6227 (class 0 OID 0)
-- Dependencies: 259
-- Name: ingresos_cabecera_igc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.ingresos_cabecera_igc_id_seq OWNED BY public.ingresos_cabecera.igc_id;


--
-- TOC entry 262 (class 1259 OID 16706)
-- Name: ingresos_detalle; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ingresos_detalle (
    igd_id integer NOT NULL,
    igd_cabecera_id integer NOT NULL,
    igd_medicamento_id integer NOT NULL,
    igd_cantidad integer NOT NULL,
    igd_lote text NOT NULL,
    igd_fecha_vencimiento date NOT NULL
);


ALTER TABLE public.ingresos_detalle OWNER TO postgres;

--
-- TOC entry 261 (class 1259 OID 16705)
-- Name: ingresos_detalle_igd_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.ingresos_detalle_igd_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ingresos_detalle_igd_id_seq OWNER TO postgres;

--
-- TOC entry 6228 (class 0 OID 0)
-- Dependencies: 261
-- Name: ingresos_detalle_igd_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.ingresos_detalle_igd_id_seq OWNED BY public.ingresos_detalle.igd_id;


--
-- TOC entry 350 (class 1259 OID 17365)
-- Name: instancias_dicom; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.instancias_dicom (
    ind_id integer NOT NULL,
    ind_estudio_dicom_id integer NOT NULL,
    ind_series_instance_uid text NOT NULL,
    ind_sop_instance_uid text NOT NULL,
    ind_ruta_archivo text NOT NULL,
    ind_tamanio_bytes integer NOT NULL,
    ind_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.instancias_dicom OWNER TO postgres;

--
-- TOC entry 349 (class 1259 OID 17364)
-- Name: instancias_dicom_ind_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.instancias_dicom_ind_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.instancias_dicom_ind_id_seq OWNER TO postgres;

--
-- TOC entry 6229 (class 0 OID 0)
-- Dependencies: 349
-- Name: instancias_dicom_ind_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.instancias_dicom_ind_id_seq OWNED BY public.instancias_dicom.ind_id;


--
-- TOC entry 250 (class 1259 OID 16640)
-- Name: interconsultas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.interconsultas (
    itc_id integer NOT NULL,
    itc_paciente_id integer,
    itc_paciente_nombre text NOT NULL,
    itc_medico_solicitante text NOT NULL,
    itc_especialidad_id integer NOT NULL,
    itc_motivo text NOT NULL,
    itc_urgente boolean DEFAULT false NOT NULL,
    itc_estado text DEFAULT 'pendiente'::text NOT NULL,
    itc_fecha_solicitud date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    itc_fecha_respuesta date,
    itc_respuesta text,
    itc_reserva_id integer,
    itc_medico_id integer
);


ALTER TABLE public.interconsultas OWNER TO postgres;

--
-- TOC entry 249 (class 1259 OID 16639)
-- Name: interconsultas_itc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.interconsultas_itc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.interconsultas_itc_id_seq OWNER TO postgres;

--
-- TOC entry 6230 (class 0 OID 0)
-- Dependencies: 249
-- Name: interconsultas_itc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.interconsultas_itc_id_seq OWNED BY public.interconsultas.itc_id;


--
-- TOC entry 256 (class 1259 OID 16672)
-- Name: inventarios; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.inventarios (
    nvn_id integer NOT NULL,
    nvn_medicamento_id integer NOT NULL,
    nvn_farmacia_id integer NOT NULL,
    nvn_existencia integer NOT NULL,
    nvn_stock_minimo integer NOT NULL,
    nvn_stock_maximo integer NOT NULL,
    nvn_lote text NOT NULL,
    nvn_fecha_vencimiento date NOT NULL,
    nvn_proveedor text NOT NULL,
    nvn_actualizado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.inventarios OWNER TO postgres;

--
-- TOC entry 255 (class 1259 OID 16671)
-- Name: inventarios_nvn_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.inventarios_nvn_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.inventarios_nvn_id_seq OWNER TO postgres;

--
-- TOC entry 6231 (class 0 OID 0)
-- Dependencies: 255
-- Name: inventarios_nvn_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.inventarios_nvn_id_seq OWNED BY public.inventarios.nvn_id;


--
-- TOC entry 296 (class 1259 OID 16996)
-- Name: kardex_pacientes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.kardex_pacientes (
    kdx_id integer NOT NULL,
    kdx_nombre text NOT NULL,
    kdx_cama text NOT NULL,
    kdx_diagnostico text NOT NULL,
    kdx_medicamentos jsonb NOT NULL
);


ALTER TABLE public.kardex_pacientes OWNER TO postgres;

--
-- TOC entry 295 (class 1259 OID 16995)
-- Name: kardex_pacientes_kdx_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.kardex_pacientes_kdx_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.kardex_pacientes_kdx_id_seq OWNER TO postgres;

--
-- TOC entry 6232 (class 0 OID 0)
-- Dependencies: 295
-- Name: kardex_pacientes_kdx_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.kardex_pacientes_kdx_id_seq OWNED BY public.kardex_pacientes.kdx_id;


--
-- TOC entry 408 (class 1259 OID 17996)
-- Name: liquidaciones_mora; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.liquidaciones_mora (
    lqm_id integer NOT NULL,
    lqm_planilla_salarios_id integer NOT NULL,
    lqm_fecha_liquidacion date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    lqm_ufv_vencimiento numeric(14,6) NOT NULL,
    lqm_ufv_liquidacion numeric(14,6) NOT NULL,
    lqm_factor_ufv numeric(14,8) NOT NULL,
    lqm_monto_original numeric(14,2) NOT NULL,
    lqm_monto_actualizado_ufv numeric(14,2) NOT NULL,
    lqm_dias_mora integer NOT NULL,
    lqm_tasa_interes_bcb numeric(7,4) NOT NULL,
    lqm_intereses_mora numeric(14,2) NOT NULL,
    lqm_multa_sobre_intereses numeric(14,2) NOT NULL,
    lqm_total_liquidado numeric(14,2) NOT NULL,
    lqm_estado text DEFAULT 'CALCULADA'::text NOT NULL,
    lqm_observaciones text,
    lqm_usuario_id integer,
    lqm_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.liquidaciones_mora OWNER TO postgres;

--
-- TOC entry 407 (class 1259 OID 17995)
-- Name: liquidaciones_mora_lqm_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.liquidaciones_mora_lqm_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.liquidaciones_mora_lqm_id_seq OWNER TO postgres;

--
-- TOC entry 6233 (class 0 OID 0)
-- Dependencies: 407
-- Name: liquidaciones_mora_lqm_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.liquidaciones_mora_lqm_id_seq OWNED BY public.liquidaciones_mora.lqm_id;


--
-- TOC entry 406 (class 1259 OID 17984)
-- Name: matriz_control_aportes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.matriz_control_aportes (
    mca_id integer NOT NULL,
    mca_empresa_id integer NOT NULL,
    mca_periodo_gestion integer NOT NULL,
    mca_periodo_mes integer NOT NULL,
    mca_estado_aporte text DEFAULT 'PENDIENTE'::text NOT NULL,
    mca_fecha_vencimiento date NOT NULL,
    mca_fecha_pago date,
    mca_planilla_salarios_id integer,
    mca_monto_adeudado numeric(14,2) DEFAULT 0 NOT NULL,
    mca_observaciones text,
    mca_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    mca_actualizado_en timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.matriz_control_aportes OWNER TO postgres;

--
-- TOC entry 405 (class 1259 OID 17983)
-- Name: matriz_control_aportes_mca_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.matriz_control_aportes_mca_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.matriz_control_aportes_mca_id_seq OWNER TO postgres;

--
-- TOC entry 6234 (class 0 OID 0)
-- Dependencies: 405
-- Name: matriz_control_aportes_mca_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.matriz_control_aportes_mca_id_seq OWNED BY public.matriz_control_aportes.mca_id;


--
-- TOC entry 240 (class 1259 OID 16529)
-- Name: medicamentos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.medicamentos (
    mdm_id integer NOT NULL,
    mdm_codigo text NOT NULL,
    mdm_nombre_comercial text NOT NULL,
    mdm_principio_activo text NOT NULL,
    mdm_concentracion text NOT NULL,
    mdm_forma_farmaceutica text NOT NULL,
    mdm_via_administracion text NOT NULL,
    mdm_grupo_terapeutico text NOT NULL,
    mdm_estado text DEFAULT 'activo'::text NOT NULL
);


ALTER TABLE public.medicamentos OWNER TO postgres;

--
-- TOC entry 239 (class 1259 OID 16528)
-- Name: medicamentos_mdm_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.medicamentos_mdm_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.medicamentos_mdm_id_seq OWNER TO postgres;

--
-- TOC entry 6235 (class 0 OID 0)
-- Dependencies: 239
-- Name: medicamentos_mdm_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.medicamentos_mdm_id_seq OWNED BY public.medicamentos.mdm_id;


--
-- TOC entry 234 (class 1259 OID 16499)
-- Name: medicos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.medicos (
    mdc_id integer NOT NULL,
    mdc_ci text NOT NULL,
    mdc_nombre text NOT NULL,
    mdc_apellido_paterno text NOT NULL,
    mdc_apellido_materno text NOT NULL,
    mdc_registro_profesional text NOT NULL,
    mdc_especialidad_id integer NOT NULL,
    mdc_establecimiento_id integer NOT NULL,
    mdc_telefono text NOT NULL,
    mdc_email text NOT NULL,
    mdc_usuario_id integer,
    mdc_estado text DEFAULT 'activo'::text NOT NULL,
    mdc_costo_hora double precision
);


ALTER TABLE public.medicos OWNER TO postgres;

--
-- TOC entry 233 (class 1259 OID 16498)
-- Name: medicos_mdc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.medicos_mdc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.medicos_mdc_id_seq OWNER TO postgres;

--
-- TOC entry 6236 (class 0 OID 0)
-- Dependencies: 233
-- Name: medicos_mdc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.medicos_mdc_id_seq OWNED BY public.medicos.mdc_id;


--
-- TOC entry 226 (class 1259 OID 16435)
-- Name: menus; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.menus (
    mns_id integer NOT NULL,
    mns_modulo_id integer NOT NULL,
    mns_nombre text NOT NULL,
    mns_icono text,
    mns_ruta text NOT NULL,
    mns_padre_id integer,
    mns_orden integer DEFAULT 0 NOT NULL,
    mns_activo boolean DEFAULT true NOT NULL,
    mns_grupo text
);


ALTER TABLE public.menus OWNER TO postgres;

--
-- TOC entry 225 (class 1259 OID 16434)
-- Name: menus_mns_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.menus_mns_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.menus_mns_id_seq OWNER TO postgres;

--
-- TOC entry 6237 (class 0 OID 0)
-- Dependencies: 225
-- Name: menus_mns_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.menus_mns_id_seq OWNED BY public.menus.mns_id;


--
-- TOC entry 224 (class 1259 OID 16429)
-- Name: modulo_rol; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.modulo_rol (
    mdl_id integer NOT NULL,
    rls_id integer NOT NULL
);


ALTER TABLE public.modulo_rol OWNER TO postgres;

--
-- TOC entry 223 (class 1259 OID 16419)
-- Name: modulos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.modulos (
    mdl_id integer NOT NULL,
    mdl_nombre text NOT NULL,
    mdl_descripcion text,
    mdl_icono text,
    mdl_ruta text NOT NULL,
    mdl_orden integer DEFAULT 0 NOT NULL,
    mdl_color text,
    mdl_activo boolean DEFAULT true NOT NULL,
    mdl_grupo text
);


ALTER TABLE public.modulos OWNER TO postgres;

--
-- TOC entry 222 (class 1259 OID 16418)
-- Name: modulos_mdl_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.modulos_mdl_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.modulos_mdl_id_seq OWNER TO postgres;

--
-- TOC entry 6238 (class 0 OID 0)
-- Dependencies: 222
-- Name: modulos_mdl_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.modulos_mdl_id_seq OWNED BY public.modulos.mdl_id;


--
-- TOC entry 282 (class 1259 OID 16925)
-- Name: monitoreo_uti; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.monitoreo_uti (
    mtu_id integer NOT NULL,
    mtu_paciente text NOT NULL,
    mtu_cama text NOT NULL,
    mtu_ci text NOT NULL,
    mtu_pa text NOT NULL,
    mtu_spo2 integer NOT NULL,
    mtu_fc integer NOT NULL,
    mtu_temp double precision NOT NULL,
    mtu_fr integer NOT NULL,
    mtu_vm boolean DEFAULT false NOT NULL,
    mtu_glasgow integer NOT NULL,
    mtu_diuresis text NOT NULL,
    mtu_ultima_actualizacion text NOT NULL,
    mtu_alertas text[]
);


ALTER TABLE public.monitoreo_uti OWNER TO postgres;

--
-- TOC entry 281 (class 1259 OID 16924)
-- Name: monitoreo_uti_mtu_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.monitoreo_uti_mtu_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.monitoreo_uti_mtu_id_seq OWNER TO postgres;

--
-- TOC entry 6239 (class 0 OID 0)
-- Dependencies: 281
-- Name: monitoreo_uti_mtu_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.monitoreo_uti_mtu_id_seq OWNED BY public.monitoreo_uti.mtu_id;


--
-- TOC entry 308 (class 1259 OID 17059)
-- Name: muestras_lab; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.muestras_lab (
    mst_id integer NOT NULL,
    mst_solicitud_id integer NOT NULL,
    mst_paciente text NOT NULL,
    mst_ci text NOT NULL,
    mst_tipo text NOT NULL,
    mst_estudio text NOT NULL,
    mst_hora text NOT NULL,
    mst_estado text DEFAULT 'pendiente'::text NOT NULL
);


ALTER TABLE public.muestras_lab OWNER TO postgres;

--
-- TOC entry 307 (class 1259 OID 17058)
-- Name: muestras_lab_mst_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.muestras_lab_mst_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.muestras_lab_mst_id_seq OWNER TO postgres;

--
-- TOC entry 6240 (class 0 OID 0)
-- Dependencies: 307
-- Name: muestras_lab_mst_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.muestras_lab_mst_id_seq OWNED BY public.muestras_lab.mst_id;


--
-- TOC entry 412 (class 1259 OID 18019)
-- Name: notas_aviso; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notas_aviso (
    nav_id integer NOT NULL,
    nav_empresa_id integer NOT NULL,
    nav_liquidacion_mora_id integer,
    nav_numero_nota text NOT NULL,
    nav_fecha_emision date NOT NULL,
    nav_fecha_vencimiento date NOT NULL,
    nav_monto_notificado numeric(14,2) NOT NULL,
    nav_estado text DEFAULT 'EMITIDA'::text NOT NULL,
    nav_periodos_deudores text,
    nav_observaciones text,
    nav_usuario_id integer,
    nav_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.notas_aviso OWNER TO postgres;

--
-- TOC entry 411 (class 1259 OID 18018)
-- Name: notas_aviso_nav_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.notas_aviso_nav_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notas_aviso_nav_id_seq OWNER TO postgres;

--
-- TOC entry 6241 (class 0 OID 0)
-- Dependencies: 411
-- Name: notas_aviso_nav_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.notas_aviso_nav_id_seq OWNED BY public.notas_aviso.nav_id;


--
-- TOC entry 414 (class 1259 OID 18030)
-- Name: notas_cargo; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notas_cargo (
    nca_id integer NOT NULL,
    nca_empresa_id integer NOT NULL,
    nca_liquidacion_mora_id integer,
    nca_nota_aviso_id integer,
    nca_numero_nota text NOT NULL,
    nca_fecha_emision date NOT NULL,
    nca_monto_base numeric(14,2) NOT NULL,
    nca_recargo_3pct numeric(14,2) NOT NULL,
    nca_total_con_recargo numeric(14,2) NOT NULL,
    nca_estado text DEFAULT 'EMITIDA'::text NOT NULL,
    nca_observaciones text,
    nca_usuario_id integer,
    nca_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.notas_cargo OWNER TO postgres;

--
-- TOC entry 413 (class 1259 OID 18029)
-- Name: notas_cargo_nca_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.notas_cargo_nca_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notas_cargo_nca_id_seq OWNER TO postgres;

--
-- TOC entry 6242 (class 0 OID 0)
-- Dependencies: 413
-- Name: notas_cargo_nca_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.notas_cargo_nca_id_seq OWNED BY public.notas_cargo.nca_id;


--
-- TOC entry 346 (class 1259 OID 17340)
-- Name: notas_consulta; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notas_consulta (
    ntc_id integer NOT NULL,
    ntc_paciente_id integer,
    ntc_reserva_id integer,
    ntc_fecha timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    ntc_subjetivo text,
    ntc_objetivo text,
    ntc_analisis text,
    ntc_plan text,
    ntc_diagnostico_id integer,
    ntc_diagnostico_tipo text,
    ntc_indicaciones text,
    ntc_peso double precision,
    ntc_talla double precision,
    ntc_temperatura double precision,
    ntc_presion_arterial text,
    ntc_saturacion double precision,
    ntc_frecuencia_cardiaca double precision,
    ntc_frecuencia_respiratoria double precision,
    ntc_perimetro_cefalico double precision
);


ALTER TABLE public.notas_consulta OWNER TO postgres;

--
-- TOC entry 345 (class 1259 OID 17339)
-- Name: notas_consulta_ntc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.notas_consulta_ntc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notas_consulta_ntc_id_seq OWNER TO postgres;

--
-- TOC entry 6243 (class 0 OID 0)
-- Dependencies: 345
-- Name: notas_consulta_ntc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.notas_consulta_ntc_id_seq OWNED BY public.notas_consulta.ntc_id;


--
-- TOC entry 368 (class 1259 OID 17471)
-- Name: notificaciones_epidemiologicas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notificaciones_epidemiologicas (
    noe_id integer NOT NULL,
    noe_ci text NOT NULL,
    noe_paciente text NOT NULL,
    noe_enfermedad_id integer NOT NULL,
    noe_fecha_diagnostico date NOT NULL,
    noe_establecimiento_id integer,
    noe_medico_id integer,
    noe_origen_tipo text,
    noe_origen_id integer,
    noe_estado text DEFAULT 'notificada'::text NOT NULL,
    noe_observaciones text,
    noe_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    noe_persona_id integer
);


ALTER TABLE public.notificaciones_epidemiologicas OWNER TO postgres;

--
-- TOC entry 367 (class 1259 OID 17470)
-- Name: notificaciones_epidemiologicas_noe_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.notificaciones_epidemiologicas_noe_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notificaciones_epidemiologicas_noe_id_seq OWNER TO postgres;

--
-- TOC entry 6244 (class 0 OID 0)
-- Dependencies: 367
-- Name: notificaciones_epidemiologicas_noe_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.notificaciones_epidemiologicas_noe_id_seq OWNED BY public.notificaciones_epidemiologicas.noe_id;


--
-- TOC entry 290 (class 1259 OID 16966)
-- Name: pacientes_internados; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.pacientes_internados (
    ntr_id integer NOT NULL,
    ntr_nombre text NOT NULL,
    ntr_ci text NOT NULL,
    ntr_edad integer NOT NULL,
    ntr_cama text NOT NULL,
    ntr_servicio text NOT NULL,
    ntr_medico text NOT NULL,
    ntr_diagnostico text NOT NULL,
    ntr_fecha_ingreso date NOT NULL,
    ntr_dias_internado integer DEFAULT 0 NOT NULL,
    ntr_estado text DEFAULT 'activa'::text NOT NULL,
    ntr_cama_id integer,
    ntr_fecha_alta timestamp(3) without time zone,
    ntr_observacion_id integer,
    ntr_triaje_id integer
);


ALTER TABLE public.pacientes_internados OWNER TO postgres;

--
-- TOC entry 289 (class 1259 OID 16965)
-- Name: pacientes_internados_ntr_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.pacientes_internados_ntr_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pacientes_internados_ntr_id_seq OWNER TO postgres;

--
-- TOC entry 6245 (class 0 OID 0)
-- Dependencies: 289
-- Name: pacientes_internados_ntr_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.pacientes_internados_ntr_id_seq OWNED BY public.pacientes_internados.ntr_id;


--
-- TOC entry 302 (class 1259 OID 17026)
-- Name: pacientes_observacion; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.pacientes_observacion (
    obs_id integer NOT NULL,
    obs_nombre text NOT NULL,
    obs_ci text NOT NULL,
    obs_cama text NOT NULL,
    obs_diagnostico text NOT NULL,
    obs_hora_ingreso text NOT NULL,
    obs_medico text NOT NULL,
    obs_estado text DEFAULT 'estable'::text NOT NULL,
    obs_horas_en_observacion integer DEFAULT 0 NOT NULL,
    obs_historial jsonb DEFAULT '[]'::jsonb NOT NULL,
    obs_dado_de_alta boolean DEFAULT false NOT NULL,
    obs_fecha_alta timestamp(3) without time zone,
    obs_triaje_id integer
);


ALTER TABLE public.pacientes_observacion OWNER TO postgres;

--
-- TOC entry 301 (class 1259 OID 17025)
-- Name: pacientes_observacion_obs_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.pacientes_observacion_obs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pacientes_observacion_obs_id_seq OWNER TO postgres;

--
-- TOC entry 6246 (class 0 OID 0)
-- Dependencies: 301
-- Name: pacientes_observacion_obs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.pacientes_observacion_obs_id_seq OWNED BY public.pacientes_observacion.obs_id;


--
-- TOC entry 330 (class 1259 OID 17170)
-- Name: personal_ambulancia; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.personal_ambulancia (
    pam_id integer NOT NULL,
    pam_ci text NOT NULL,
    pam_nombre text NOT NULL,
    pam_apellido_paterno text NOT NULL,
    pam_apellido_materno text NOT NULL,
    pam_tipo text NOT NULL,
    pam_especialidad text,
    pam_licencia_conducir text,
    pam_telefono text,
    pam_establecimiento_id integer NOT NULL,
    pam_estado text DEFAULT 'activo'::text NOT NULL
);


ALTER TABLE public.personal_ambulancia OWNER TO postgres;

--
-- TOC entry 329 (class 1259 OID 17169)
-- Name: personal_ambulancia_pam_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.personal_ambulancia_pam_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.personal_ambulancia_pam_id_seq OWNER TO postgres;

--
-- TOC entry 6247 (class 0 OID 0)
-- Dependencies: 329
-- Name: personal_ambulancia_pam_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.personal_ambulancia_pam_id_seq OWNED BY public.personal_ambulancia.pam_id;


--
-- TOC entry 376 (class 1259 OID 17597)
-- Name: personas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.personas (
    per_id integer NOT NULL,
    per_tipo_documento text DEFAULT 'CI'::text NOT NULL,
    per_numero_documento text,
    per_complemento text,
    per_lugar_expedicion text,
    per_nombres text NOT NULL,
    per_primer_apellido text NOT NULL,
    per_segundo_apellido text,
    per_fecha_nacimiento date NOT NULL,
    per_sexo text NOT NULL,
    per_nacionalidad text,
    per_estado_civil text,
    per_fecha_defuncion date,
    per_telefono text,
    per_direccion text,
    per_grupo_sanguineo text,
    per_estado_identidad text DEFAULT 'PENDIENTE'::text NOT NULL,
    per_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    per_actualizado_en timestamp(3) without time zone NOT NULL,
    per_matricula text,
    per_telefono_movil text
);


ALTER TABLE public.personas OWNER TO postgres;

--
-- TOC entry 375 (class 1259 OID 17596)
-- Name: personas_per_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.personas_per_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.personas_per_id_seq OWNER TO postgres;

--
-- TOC entry 6248 (class 0 OID 0)
-- Dependencies: 375
-- Name: personas_per_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.personas_per_id_seq OWNED BY public.personas.per_id;


--
-- TOC entry 374 (class 1259 OID 17558)
-- Name: planificaciones_medicas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.planificaciones_medicas (
    pln_id integer NOT NULL,
    pln_establecimiento_id integer NOT NULL,
    pln_especialidad_id integer NOT NULL,
    pln_consultorio_id integer NOT NULL,
    pln_medico_id integer NOT NULL,
    pln_fecha date NOT NULL,
    pln_hora_inicio text NOT NULL,
    pln_hora_fin text NOT NULL,
    pln_duracion_cita_minutos integer NOT NULL,
    pln_cupos_presenciales integer NOT NULL,
    pln_cupos_presenciales_ocupados integer DEFAULT 0 NOT NULL,
    pln_cupos_virtuales integer NOT NULL,
    pln_cupos_virtuales_ocupados integer DEFAULT 0 NOT NULL,
    pln_estado text DEFAULT 'activo'::text NOT NULL,
    pln_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.planificaciones_medicas OWNER TO postgres;

--
-- TOC entry 373 (class 1259 OID 17557)
-- Name: planificaciones_medicas_pln_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.planificaciones_medicas_pln_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.planificaciones_medicas_pln_id_seq OWNER TO postgres;

--
-- TOC entry 6249 (class 0 OID 0)
-- Dependencies: 373
-- Name: planificaciones_medicas_pln_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.planificaciones_medicas_pln_id_seq OWNED BY public.planificaciones_medicas.pln_id;


--
-- TOC entry 396 (class 1259 OID 17893)
-- Name: planillas_cotizacion; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.planillas_cotizacion (
    plc_id integer NOT NULL,
    plc_empresa_id integer NOT NULL,
    plc_periodo_gestion integer NOT NULL,
    plc_periodo_mes integer NOT NULL,
    plc_fecha_registro date NOT NULL,
    plc_numero_empleados integer NOT NULL,
    plc_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.planillas_cotizacion OWNER TO postgres;

--
-- TOC entry 395 (class 1259 OID 17892)
-- Name: planillas_cotizacion_plc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.planillas_cotizacion_plc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.planillas_cotizacion_plc_id_seq OWNER TO postgres;

--
-- TOC entry 6250 (class 0 OID 0)
-- Dependencies: 395
-- Name: planillas_cotizacion_plc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.planillas_cotizacion_plc_id_seq OWNED BY public.planillas_cotizacion.plc_id;


--
-- TOC entry 402 (class 1259 OID 17961)
-- Name: planillas_salarios; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.planillas_salarios (
    pls_id integer NOT NULL,
    pls_empresa_id integer NOT NULL,
    pls_periodo_gestion integer NOT NULL,
    pls_periodo_mes integer NOT NULL,
    pls_fecha_presentacion date NOT NULL,
    pls_numero_empleados integer NOT NULL,
    pls_tipo_planilla text NOT NULL,
    pls_estado text DEFAULT 'BORRADOR'::text NOT NULL,
    pls_total_aporte numeric(14,2) DEFAULT 0 NOT NULL,
    pls_observaciones text,
    pls_usuario_registro_id integer,
    pls_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    pls_actualizado_en timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.planillas_salarios OWNER TO postgres;

--
-- TOC entry 401 (class 1259 OID 17960)
-- Name: planillas_salarios_pls_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.planillas_salarios_pls_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.planillas_salarios_pls_id_seq OWNER TO postgres;

--
-- TOC entry 6251 (class 0 OID 0)
-- Dependencies: 401
-- Name: planillas_salarios_pls_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.planillas_salarios_pls_id_seq OWNED BY public.planillas_salarios.pls_id;


--
-- TOC entry 288 (class 1259 OID 16955)
-- Name: postoperatorio; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.postoperatorio (
    pop_id integer NOT NULL,
    pop_paciente text NOT NULL,
    pop_ci text NOT NULL,
    pop_procedimiento text NOT NULL,
    pop_cirujano text NOT NULL,
    pop_hora_fin text NOT NULL,
    pop_sala text NOT NULL,
    pop_estado text DEFAULT 'recuperacion'::text NOT NULL,
    pop_horas_postop integer DEFAULT 0 NOT NULL,
    pop_pa text NOT NULL,
    pop_spo2 integer NOT NULL,
    pop_fc integer NOT NULL,
    pop_cirujano_id integer
);


ALTER TABLE public.postoperatorio OWNER TO postgres;

--
-- TOC entry 287 (class 1259 OID 16954)
-- Name: postoperatorio_pop_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.postoperatorio_pop_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.postoperatorio_pop_id_seq OWNER TO postgres;

--
-- TOC entry 6252 (class 0 OID 0)
-- Dependencies: 287
-- Name: postoperatorio_pop_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.postoperatorio_pop_id_seq OWNED BY public.postoperatorio.pop_id;


--
-- TOC entry 254 (class 1259 OID 16663)
-- Name: prescripcion_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.prescripcion_items (
    id integer NOT NULL,
    prs_id integer NOT NULL,
    itp_medicamento_id integer,
    itp_medicamento_nombre text NOT NULL,
    itp_dosis text NOT NULL,
    itp_frecuencia text NOT NULL,
    itp_duracion text NOT NULL,
    itp_via text NOT NULL
);


ALTER TABLE public.prescripcion_items OWNER TO postgres;

--
-- TOC entry 253 (class 1259 OID 16662)
-- Name: prescripcion_items_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.prescripcion_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.prescripcion_items_id_seq OWNER TO postgres;

--
-- TOC entry 6253 (class 0 OID 0)
-- Dependencies: 253
-- Name: prescripcion_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.prescripcion_items_id_seq OWNED BY public.prescripcion_items.id;


--
-- TOC entry 252 (class 1259 OID 16652)
-- Name: prescripciones; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.prescripciones (
    prs_id integer NOT NULL,
    prs_codigo text NOT NULL,
    prs_paciente_id integer,
    prs_paciente_nombre text NOT NULL,
    prs_medico_nombre text NOT NULL,
    prs_diagnostico_id integer,
    prs_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    prs_estado text DEFAULT 'emitida'::text NOT NULL
);


ALTER TABLE public.prescripciones OWNER TO postgres;

--
-- TOC entry 251 (class 1259 OID 16651)
-- Name: prescripciones_prs_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.prescripciones_prs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.prescripciones_prs_id_seq OWNER TO postgres;

--
-- TOC entry 6254 (class 0 OID 0)
-- Dependencies: 251
-- Name: prescripciones_prs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.prescripciones_prs_id_seq OWNED BY public.prescripciones.prs_id;


--
-- TOC entry 314 (class 1259 OID 17090)
-- Name: programacion_imagen; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.programacion_imagen (
    pim_id integer NOT NULL,
    pim_paciente text NOT NULL,
    pim_ci text NOT NULL,
    pim_estudio text NOT NULL,
    pim_equipo text NOT NULL,
    pim_fecha date NOT NULL,
    pim_hora text NOT NULL,
    pim_estado text DEFAULT 'programada'::text NOT NULL,
    pim_solicitud_id integer
);


ALTER TABLE public.programacion_imagen OWNER TO postgres;

--
-- TOC entry 313 (class 1259 OID 17089)
-- Name: programacion_imagen_pim_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.programacion_imagen_pim_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.programacion_imagen_pim_id_seq OWNER TO postgres;

--
-- TOC entry 6255 (class 0 OID 0)
-- Dependencies: 313
-- Name: programacion_imagen_pim_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.programacion_imagen_pim_id_seq OWNED BY public.programacion_imagen.pim_id;


--
-- TOC entry 284 (class 1259 OID 16935)
-- Name: programacion_quirurgica; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.programacion_quirurgica (
    crg_id integer NOT NULL,
    crg_paciente text NOT NULL,
    crg_ci text NOT NULL,
    crg_quirofano text NOT NULL,
    crg_cirujano text NOT NULL,
    crg_procedimiento text NOT NULL,
    crg_diagnostico text NOT NULL,
    crg_fecha date NOT NULL,
    crg_hora text NOT NULL,
    crg_tipo text NOT NULL,
    crg_estado text DEFAULT 'programada'::text NOT NULL,
    crg_eliminado boolean DEFAULT false NOT NULL,
    crg_cirujano_id integer,
    crg_nota_anestesia text,
    crg_nota_duracion_min integer,
    crg_nota_hallazgos text,
    crg_nota_incidentes text,
    crg_nota_registrada boolean DEFAULT false NOT NULL,
    crg_nota_tecnica text
);


ALTER TABLE public.programacion_quirurgica OWNER TO postgres;

--
-- TOC entry 283 (class 1259 OID 16934)
-- Name: programacion_quirurgica_crg_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.programacion_quirurgica_crg_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.programacion_quirurgica_crg_id_seq OWNER TO postgres;

--
-- TOC entry 6256 (class 0 OID 0)
-- Dependencies: 283
-- Name: programacion_quirurgica_crg_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.programacion_quirurgica_crg_id_seq OWNED BY public.programacion_quirurgica.crg_id;


--
-- TOC entry 270 (class 1259 OID 16854)
-- Name: quirofanos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.quirofanos (
    qrf_id integer NOT NULL,
    qrf_nombre text NOT NULL,
    qrf_establecimiento_id integer NOT NULL,
    qrf_tipo_cirugia text NOT NULL,
    qrf_estado text DEFAULT 'disponible'::text NOT NULL,
    qrf_activo boolean DEFAULT true NOT NULL,
    eliminado boolean DEFAULT false NOT NULL
);


ALTER TABLE public.quirofanos OWNER TO postgres;

--
-- TOC entry 269 (class 1259 OID 16853)
-- Name: quirofanos_qrf_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.quirofanos_qrf_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quirofanos_qrf_id_seq OWNER TO postgres;

--
-- TOC entry 6257 (class 0 OID 0)
-- Dependencies: 269
-- Name: quirofanos_qrf_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.quirofanos_qrf_id_seq OWNED BY public.quirofanos.qrf_id;


--
-- TOC entry 258 (class 1259 OID 16682)
-- Name: reacciones_adversas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.reacciones_adversas (
    rva_id integer NOT NULL,
    rva_paciente text NOT NULL,
    rva_medicamento_id integer NOT NULL,
    rva_reaccion text NOT NULL,
    rva_gravedad text NOT NULL,
    rva_descripcion text NOT NULL,
    rva_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    rva_estado text DEFAULT 'reportado'::text NOT NULL,
    rva_notas_seguimiento text DEFAULT ''::text NOT NULL,
    rva_prescripcion_id integer
);


ALTER TABLE public.reacciones_adversas OWNER TO postgres;

--
-- TOC entry 257 (class 1259 OID 16681)
-- Name: reacciones_adversas_rva_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.reacciones_adversas_rva_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.reacciones_adversas_rva_id_seq OWNER TO postgres;

--
-- TOC entry 6258 (class 0 OID 0)
-- Dependencies: 257
-- Name: reacciones_adversas_rva_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.reacciones_adversas_rva_id_seq OWNED BY public.reacciones_adversas.rva_id;


--
-- TOC entry 304 (class 1259 OID 17039)
-- Name: recursos_emergencia; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.recursos_emergencia (
    rec_id integer NOT NULL,
    rec_nombre text NOT NULL,
    rec_categoria text NOT NULL,
    rec_disponible integer NOT NULL,
    rec_total integer NOT NULL,
    rec_unidad text NOT NULL
);


ALTER TABLE public.recursos_emergencia OWNER TO postgres;

--
-- TOC entry 303 (class 1259 OID 17038)
-- Name: recursos_emergencia_rec_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.recursos_emergencia_rec_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.recursos_emergencia_rec_id_seq OWNER TO postgres;

--
-- TOC entry 6259 (class 0 OID 0)
-- Dependencies: 303
-- Name: recursos_emergencia_rec_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.recursos_emergencia_rec_id_seq OWNED BY public.recursos_emergencia.rec_id;


--
-- TOC entry 380 (class 1259 OID 17620)
-- Name: relaciones_familiares; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.relaciones_familiares (
    rlf_id integer NOT NULL,
    rlf_titular_persona_id integer NOT NULL,
    rlf_beneficiario_persona_id integer NOT NULL,
    rlf_parentesco text NOT NULL,
    rlf_fecha_inicio date NOT NULL,
    rlf_fecha_fin date,
    rlf_estado text DEFAULT 'PENDIENTE'::text NOT NULL,
    rlf_documento_respaldo_id integer,
    rlf_observacion text,
    rlf_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    rlf_prorroga_estudios_hasta date
);


ALTER TABLE public.relaciones_familiares OWNER TO postgres;

--
-- TOC entry 379 (class 1259 OID 17619)
-- Name: relaciones_familiares_rlf_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.relaciones_familiares_rlf_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.relaciones_familiares_rlf_id_seq OWNER TO postgres;

--
-- TOC entry 6260 (class 0 OID 0)
-- Dependencies: 379
-- Name: relaciones_familiares_rlf_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.relaciones_familiares_rlf_id_seq OWNED BY public.relaciones_familiares.rlf_id;


--
-- TOC entry 264 (class 1259 OID 16715)
-- Name: remisiones_cabecera; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.remisiones_cabecera (
    rmc_id integer NOT NULL,
    rmc_codigo text NOT NULL,
    rmc_almacen_id integer NOT NULL,
    rmc_tipo text NOT NULL,
    rmc_fecha date DEFAULT CURRENT_TIMESTAMP NOT NULL,
    rmc_destino text NOT NULL,
    rmc_observaciones text DEFAULT ''::text NOT NULL,
    rmc_estado text DEFAULT 'pendiente'::text NOT NULL,
    rmc_farmacia_destino_id integer
);


ALTER TABLE public.remisiones_cabecera OWNER TO postgres;

--
-- TOC entry 263 (class 1259 OID 16714)
-- Name: remisiones_cabecera_rmc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.remisiones_cabecera_rmc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.remisiones_cabecera_rmc_id_seq OWNER TO postgres;

--
-- TOC entry 6261 (class 0 OID 0)
-- Dependencies: 263
-- Name: remisiones_cabecera_rmc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.remisiones_cabecera_rmc_id_seq OWNED BY public.remisiones_cabecera.rmc_id;


--
-- TOC entry 266 (class 1259 OID 16727)
-- Name: remisiones_detalle; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.remisiones_detalle (
    rmd_id integer NOT NULL,
    rmd_cabecera_id integer NOT NULL,
    rmd_medicamento_id integer NOT NULL,
    rmd_cantidad integer NOT NULL,
    rmd_lote text NOT NULL
);


ALTER TABLE public.remisiones_detalle OWNER TO postgres;

--
-- TOC entry 265 (class 1259 OID 16726)
-- Name: remisiones_detalle_rmd_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.remisiones_detalle_rmd_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.remisiones_detalle_rmd_id_seq OWNER TO postgres;

--
-- TOC entry 6262 (class 0 OID 0)
-- Dependencies: 265
-- Name: remisiones_detalle_rmd_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.remisiones_detalle_rmd_id_seq OWNED BY public.remisiones_detalle.rmd_id;


--
-- TOC entry 324 (class 1259 OID 17139)
-- Name: reportes_asuss; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.reportes_asuss (
    rpt_id integer NOT NULL,
    rpt_nombre text NOT NULL,
    rpt_descripcion text NOT NULL,
    rpt_categoria text NOT NULL,
    rpt_formato text NOT NULL,
    rpt_periodicidad text NOT NULL,
    rpt_ultima_generacion date NOT NULL
);


ALTER TABLE public.reportes_asuss OWNER TO postgres;

--
-- TOC entry 323 (class 1259 OID 17138)
-- Name: reportes_asuss_rpt_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.reportes_asuss_rpt_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.reportes_asuss_rpt_id_seq OWNER TO postgres;

--
-- TOC entry 6263 (class 0 OID 0)
-- Dependencies: 323
-- Name: reportes_asuss_rpt_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.reportes_asuss_rpt_id_seq OWNED BY public.reportes_asuss.rpt_id;


--
-- TOC entry 246 (class 1259 OID 16618)
-- Name: reservas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.reservas (
    rsr_id integer NOT NULL,
    rsr_medico_id integer NOT NULL,
    rsr_consultorio_id integer NOT NULL,
    rsr_especialidad_id integer NOT NULL,
    rsr_establecimiento_id integer NOT NULL,
    rsr_fecha date NOT NULL,
    rsr_hora text NOT NULL,
    rsr_turno text NOT NULL,
    rsr_estado text DEFAULT 'pendiente'::text NOT NULL,
    rsr_canal text NOT NULL,
    rsr_observaciones text DEFAULT ''::text NOT NULL,
    rsr_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    rsr_motivo_inasistencia text,
    rsr_motivo_no_asignada text,
    rsr_modalidad text DEFAULT 'presencial'::text NOT NULL,
    rsr_planificacion_id integer,
    rsr_persona_id integer NOT NULL
);


ALTER TABLE public.reservas OWNER TO postgres;

--
-- TOC entry 245 (class 1259 OID 16617)
-- Name: reservas_rsr_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.reservas_rsr_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.reservas_rsr_id_seq OWNER TO postgres;

--
-- TOC entry 6264 (class 0 OID 0)
-- Dependencies: 245
-- Name: reservas_rsr_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.reservas_rsr_id_seq OWNED BY public.reservas.rsr_id;


--
-- TOC entry 310 (class 1259 OID 17069)
-- Name: resultados_lab; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.resultados_lab (
    rsl_id integer NOT NULL,
    rsl_paciente text NOT NULL,
    rsl_ci text NOT NULL,
    rsl_estudio text NOT NULL,
    rsl_fecha date NOT NULL,
    rsl_valores jsonb NOT NULL,
    rsl_estado text DEFAULT 'pendiente'::text NOT NULL,
    rsl_medico_solicitante text NOT NULL,
    rsl_solicitud_id integer,
    rsl_medico_id integer
);


ALTER TABLE public.resultados_lab OWNER TO postgres;

--
-- TOC entry 309 (class 1259 OID 17068)
-- Name: resultados_lab_rsl_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.resultados_lab_rsl_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.resultados_lab_rsl_id_seq OWNER TO postgres;

--
-- TOC entry 6265 (class 0 OID 0)
-- Dependencies: 309
-- Name: resultados_lab_rsl_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.resultados_lab_rsl_id_seq OWNED BY public.resultados_lab.rsl_id;


--
-- TOC entry 219 (class 1259 OID 16398)
-- Name: roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.roles (
    rls_id integer NOT NULL,
    rls_nombre text NOT NULL,
    rls_codigo text NOT NULL,
    rls_descripcion text,
    rls_estado text DEFAULT 'activo'::text NOT NULL
);


ALTER TABLE public.roles OWNER TO postgres;

--
-- TOC entry 218 (class 1259 OID 16397)
-- Name: roles_rls_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.roles_rls_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_rls_id_seq OWNER TO postgres;

--
-- TOC entry 6266 (class 0 OID 0)
-- Dependencies: 218
-- Name: roles_rls_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.roles_rls_id_seq OWNED BY public.roles.rls_id;


--
-- TOC entry 410 (class 1259 OID 18008)
-- Name: sanciones_planilla; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sanciones_planilla (
    spl_id integer NOT NULL,
    spl_planilla_salarios_id integer NOT NULL,
    spl_fecha_limite_presentacion date NOT NULL,
    spl_fecha_presentacion date NOT NULL,
    spl_meses_atraso integer NOT NULL,
    spl_monto_base numeric(14,2) NOT NULL,
    spl_monto_multa numeric(14,2) NOT NULL,
    spl_estado text DEFAULT 'PENDIENTE'::text NOT NULL,
    spl_observaciones text,
    spl_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.sanciones_planilla OWNER TO postgres;

--
-- TOC entry 409 (class 1259 OID 18007)
-- Name: sanciones_planilla_spl_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.sanciones_planilla_spl_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sanciones_planilla_spl_id_seq OWNER TO postgres;

--
-- TOC entry 6267 (class 0 OID 0)
-- Dependencies: 409
-- Name: sanciones_planilla_spl_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.sanciones_planilla_spl_id_seq OWNED BY public.sanciones_planilla.spl_id;


--
-- TOC entry 372 (class 1259 OID 17535)
-- Name: servicios_ambulancia; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.servicios_ambulancia (
    sva_id integer NOT NULL,
    sva_ambulancia_id integer NOT NULL,
    sva_personal_id integer,
    sva_tipo_servicio text NOT NULL,
    sva_paciente text NOT NULL,
    sva_ci text,
    sva_triaje_id integer,
    sva_origen text NOT NULL,
    sva_destino text NOT NULL,
    sva_fecha_salida timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    sva_fecha_llegada timestamp(3) without time zone,
    sva_estado text DEFAULT 'en_curso'::text NOT NULL,
    sva_observaciones text,
    sva_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.servicios_ambulancia OWNER TO postgres;

--
-- TOC entry 371 (class 1259 OID 17534)
-- Name: servicios_ambulancia_sva_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.servicios_ambulancia_sva_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.servicios_ambulancia_sva_id_seq OWNER TO postgres;

--
-- TOC entry 6268 (class 0 OID 0)
-- Dependencies: 371
-- Name: servicios_ambulancia_sva_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.servicios_ambulancia_sva_id_seq OWNED BY public.servicios_ambulancia.sva_id;


--
-- TOC entry 298 (class 1259 OID 17005)
-- Name: solicitudes_alta; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.solicitudes_alta (
    alt_id integer NOT NULL,
    alt_nombre text NOT NULL,
    alt_ci text NOT NULL,
    alt_cama text NOT NULL,
    alt_medico text NOT NULL,
    alt_diagnostico text NOT NULL,
    alt_fecha_ingreso date NOT NULL,
    alt_dias_internado integer NOT NULL,
    alt_estado_alta text DEFAULT 'pendiente'::text NOT NULL,
    alt_condicion_egreso text,
    alt_epicrisis text,
    alt_fecha_procesada timestamp(3) without time zone,
    alt_indicaciones text,
    alt_paciente_id integer,
    alt_tipo_alta text
);


ALTER TABLE public.solicitudes_alta OWNER TO postgres;

--
-- TOC entry 297 (class 1259 OID 17004)
-- Name: solicitudes_alta_alt_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.solicitudes_alta_alt_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.solicitudes_alta_alt_id_seq OWNER TO postgres;

--
-- TOC entry 6269 (class 0 OID 0)
-- Dependencies: 297
-- Name: solicitudes_alta_alt_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.solicitudes_alta_alt_id_seq OWNED BY public.solicitudes_alta.alt_id;


--
-- TOC entry 312 (class 1259 OID 17079)
-- Name: solicitudes_imagen; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.solicitudes_imagen (
    sim_id integer NOT NULL,
    sim_paciente text NOT NULL,
    sim_ci text NOT NULL,
    sim_estudio text NOT NULL,
    sim_tipo text NOT NULL,
    sim_medico_solicitante text NOT NULL,
    sim_fecha date NOT NULL,
    sim_estado text DEFAULT 'pendiente'::text NOT NULL,
    sim_urgente boolean DEFAULT false NOT NULL,
    sim_medico_id integer
);


ALTER TABLE public.solicitudes_imagen OWNER TO postgres;

--
-- TOC entry 311 (class 1259 OID 17078)
-- Name: solicitudes_imagen_sim_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.solicitudes_imagen_sim_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.solicitudes_imagen_sim_id_seq OWNER TO postgres;

--
-- TOC entry 6270 (class 0 OID 0)
-- Dependencies: 311
-- Name: solicitudes_imagen_sim_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.solicitudes_imagen_sim_id_seq OWNED BY public.solicitudes_imagen.sim_id;


--
-- TOC entry 306 (class 1259 OID 17048)
-- Name: solicitudes_lab; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.solicitudes_lab (
    sol_id integer NOT NULL,
    sol_paciente text NOT NULL,
    sol_ci text NOT NULL,
    sol_estudios text[],
    sol_medico_solicitante text NOT NULL,
    sol_fecha date NOT NULL,
    sol_hora text NOT NULL,
    sol_estado text DEFAULT 'pendiente'::text NOT NULL,
    sol_urgente boolean DEFAULT false NOT NULL,
    sol_medico_id integer
);


ALTER TABLE public.solicitudes_lab OWNER TO postgres;

--
-- TOC entry 305 (class 1259 OID 17047)
-- Name: solicitudes_lab_sol_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.solicitudes_lab_sol_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.solicitudes_lab_sol_id_seq OWNER TO postgres;

--
-- TOC entry 6271 (class 0 OID 0)
-- Dependencies: 305
-- Name: solicitudes_lab_sol_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.solicitudes_lab_sol_id_seq OWNED BY public.solicitudes_lab.sol_id;


--
-- TOC entry 364 (class 1259 OID 17449)
-- Name: solicitudes_transfusion; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.solicitudes_transfusion (
    sot_id integer NOT NULL,
    sot_ci text NOT NULL,
    sot_paciente text NOT NULL,
    sot_medico_id integer,
    sot_tipo_sangre_requerido text NOT NULL,
    sot_componente_requerido text NOT NULL,
    sot_cantidad_unidades integer NOT NULL,
    sot_urgente boolean DEFAULT false NOT NULL,
    sot_estado text DEFAULT 'pendiente'::text NOT NULL,
    sot_unidad_asignada_id integer,
    sot_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    sot_persona_id integer
);


ALTER TABLE public.solicitudes_transfusion OWNER TO postgres;

--
-- TOC entry 363 (class 1259 OID 17448)
-- Name: solicitudes_transfusion_sot_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.solicitudes_transfusion_sot_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.solicitudes_transfusion_sot_id_seq OWNER TO postgres;

--
-- TOC entry 6272 (class 0 OID 0)
-- Dependencies: 363
-- Name: solicitudes_transfusion_sot_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.solicitudes_transfusion_sot_id_seq OWNED BY public.solicitudes_transfusion.sot_id;


--
-- TOC entry 300 (class 1259 OID 17015)
-- Name: triaje; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.triaje (
    trj_id integer NOT NULL,
    trj_nombre text NOT NULL,
    trj_ci text NOT NULL,
    trj_edad integer NOT NULL,
    trj_genero text NOT NULL,
    trj_nivel text NOT NULL,
    trj_color text NOT NULL,
    trj_motivo text NOT NULL,
    trj_hora_ingreso text NOT NULL,
    trj_estado text DEFAULT 'espera'::text NOT NULL,
    trj_urgente boolean DEFAULT false NOT NULL,
    trj_diagnostico_id integer,
    trj_estado_egreso text,
    trj_observaciones text,
    trj_procedimientos text
);


ALTER TABLE public.triaje OWNER TO postgres;

--
-- TOC entry 299 (class 1259 OID 17014)
-- Name: triaje_trj_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.triaje_trj_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.triaje_trj_id_seq OWNER TO postgres;

--
-- TOC entry 6273 (class 0 OID 0)
-- Dependencies: 299
-- Name: triaje_trj_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.triaje_trj_id_seq OWNED BY public.triaje.trj_id;


--
-- TOC entry 362 (class 1259 OID 17439)
-- Name: unidades_sangre; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.unidades_sangre (
    uds_id integer NOT NULL,
    uds_codigo text NOT NULL,
    uds_tipo_sangre text NOT NULL,
    uds_componente text NOT NULL,
    uds_donante_id integer,
    uds_fecha_extraccion date NOT NULL,
    uds_fecha_vencimiento date NOT NULL,
    uds_estado text DEFAULT 'disponible'::text NOT NULL
);


ALTER TABLE public.unidades_sangre OWNER TO postgres;

--
-- TOC entry 361 (class 1259 OID 17438)
-- Name: unidades_sangre_uds_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.unidades_sangre_uds_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.unidades_sangre_uds_id_seq OWNER TO postgres;

--
-- TOC entry 6274 (class 0 OID 0)
-- Dependencies: 361
-- Name: unidades_sangre_uds_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.unidades_sangre_uds_id_seq OWNED BY public.unidades_sangre.uds_id;


--
-- TOC entry 221 (class 1259 OID 16408)
-- Name: usuarios; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.usuarios (
    srs_id integer NOT NULL,
    srs_nombre text NOT NULL,
    srs_apellido text NOT NULL,
    srs_email text NOT NULL,
    srs_usuario text NOT NULL,
    srs_password_hash text NOT NULL,
    srs_rol_id integer NOT NULL,
    srs_establecimiento_id integer,
    srs_estado text DEFAULT 'activo'::text NOT NULL,
    srs_creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.usuarios OWNER TO postgres;

--
-- TOC entry 220 (class 1259 OID 16407)
-- Name: usuarios_srs_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.usuarios_srs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.usuarios_srs_id_seq OWNER TO postgres;

--
-- TOC entry 6275 (class 0 OID 0)
-- Dependencies: 220
-- Name: usuarios_srs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.usuarios_srs_id_seq OWNED BY public.usuarios.srs_id;


--
-- TOC entry 354 (class 1259 OID 17397)
-- Name: vacunas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.vacunas (
    vac_id integer NOT NULL,
    vac_nombre text NOT NULL,
    vac_fabricante text NOT NULL,
    vac_enfermedad_prevenida text NOT NULL,
    vac_dosis_requeridas integer NOT NULL,
    vac_estado text DEFAULT 'activo'::text NOT NULL
);


ALTER TABLE public.vacunas OWNER TO postgres;

--
-- TOC entry 353 (class 1259 OID 17396)
-- Name: vacunas_vac_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.vacunas_vac_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.vacunas_vac_id_seq OWNER TO postgres;

--
-- TOC entry 6276 (class 0 OID 0)
-- Dependencies: 353
-- Name: vacunas_vac_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.vacunas_vac_id_seq OWNED BY public.vacunas.vac_id;


--
-- TOC entry 384 (class 1259 OID 17642)
-- Name: validaciones_identidad; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.validaciones_identidad (
    vld_id integer NOT NULL,
    vld_persona_id integer NOT NULL,
    vld_fuente text NOT NULL,
    vld_resultado text NOT NULL,
    vld_estado_resultante text NOT NULL,
    vld_campos_observados jsonb,
    vld_respuesta_cruda jsonb,
    vld_mensaje text,
    vld_usuario_id integer,
    vld_fecha_consulta timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.validaciones_identidad OWNER TO postgres;

--
-- TOC entry 383 (class 1259 OID 17641)
-- Name: validaciones_identidad_vld_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.validaciones_identidad_vld_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.validaciones_identidad_vld_id_seq OWNER TO postgres;

--
-- TOC entry 6277 (class 0 OID 0)
-- Dependencies: 383
-- Name: validaciones_identidad_vld_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.validaciones_identidad_vld_id_seq OWNED BY public.validaciones_identidad.vld_id;


--
-- TOC entry 5363 (class 2604 OID 17612)
-- Name: afiliaciones afl_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.afiliaciones ALTER COLUMN afl_id SET DEFAULT nextval('public.afiliaciones_afl_id_seq'::regclass);


--
-- TOC entry 5181 (class 2604 OID 16542)
-- Name: almacenes alm_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.almacenes ALTER COLUMN alm_id SET DEFAULT nextval('public.almacenes_alm_id_seq'::regclass);


--
-- TOC entry 5295 (class 2604 OID 17183)
-- Name: ambulancia_programacion apg_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ambulancia_programacion ALTER COLUMN apg_id SET DEFAULT nextval('public.ambulancia_programacion_apg_id_seq'::regclass);


--
-- TOC entry 5289 (class 2604 OID 17161)
-- Name: ambulancias amb_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ambulancias ALTER COLUMN amb_id SET DEFAULT nextval('public.ambulancias_amb_id_seq'::regclass);


--
-- TOC entry 5328 (class 2604 OID 17410)
-- Name: aplicaciones_vacuna apv_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aplicaciones_vacuna ALTER COLUMN apv_id SET DEFAULT nextval('public.aplicaciones_vacuna_apv_id_seq'::regclass);


--
-- TOC entry 5287 (class 2604 OID 17151)
-- Name: archivos_adjuntos adj_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.archivos_adjuntos ALTER COLUMN adj_id SET DEFAULT nextval('public.archivos_adjuntos_adj_id_seq'::regclass);


--
-- TOC entry 5255 (class 2604 OID 16989)
-- Name: asignaciones_dieta dta_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.asignaciones_dieta ALTER COLUMN dta_id SET DEFAULT nextval('public.asignaciones_dieta_dta_id_seq'::regclass);


--
-- TOC entry 5374 (class 2604 OID 17655)
-- Name: auditoria_afiliacion ada_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.auditoria_afiliacion ALTER COLUMN ada_id SET DEFAULT nextval('public.auditoria_afiliacion_ada_id_seq'::regclass);


--
-- TOC entry 5191 (class 2604 OID 16634)
-- Name: ausencias aus_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ausencias ALTER COLUMN aus_id SET DEFAULT nextval('public.ausencias_aus_id_seq'::regclass);


--
-- TOC entry 5393 (class 2604 OID 17930)
-- Name: bajas baj_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bajas ALTER COLUMN baj_id SET DEFAULT nextval('public.bajas_baj_id_seq'::regclass);


--
-- TOC entry 5431 (class 2604 OID 18079)
-- Name: bloqueos_mora blm_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bloqueos_mora ALTER COLUMN blm_id SET DEFAULT nextval('public.bloqueos_mora_blm_id_seq'::regclass);


--
-- TOC entry 5216 (class 2604 OID 16847)
-- Name: camas cms_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.camas ALTER COLUMN cms_id SET DEFAULT nextval('public.camas_cms_id_seq'::regclass);


--
-- TOC entry 5228 (class 2604 OID 16899)
-- Name: camas_uti cut_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.camas_uti ALTER COLUMN cut_id SET DEFAULT nextval('public.camas_uti_cut_id_seq'::regclass);


--
-- TOC entry 5307 (class 2604 OID 17242)
-- Name: caso_social_derivaciones csd_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.caso_social_derivaciones ALTER COLUMN csd_id SET DEFAULT nextval('public.caso_social_derivaciones_csd_id_seq'::regclass);


--
-- TOC entry 5305 (class 2604 OID 17232)
-- Name: caso_social_seguimientos css_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.caso_social_seguimientos ALTER COLUMN css_id SET DEFAULT nextval('public.caso_social_seguimientos_css_id_seq'::regclass);


--
-- TOC entry 5302 (class 2604 OID 17221)
-- Name: casos_sociales cst_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.casos_sociales ALTER COLUMN cst_id SET DEFAULT nextval('public.casos_sociales_cst_id_seq'::regclass);


--
-- TOC entry 5247 (class 2604 OID 16949)
-- Name: checklist_preoperatorio pre_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.checklist_preoperatorio ALTER COLUMN pre_id SET DEFAULT nextval('public.checklist_preoperatorio_pre_id_seq'::regclass);


--
-- TOC entry 5317 (class 2604 OID 17356)
-- Name: configuracion_interoperabilidad cfi_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.configuracion_interoperabilidad ALTER COLUMN cfi_id SET DEFAULT nextval('public.configuracion_interoperabilidad_cfi_id_seq'::regclass);


--
-- TOC entry 5312 (class 2604 OID 17283)
-- Name: consentimientos_acceso cac_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consentimientos_acceso ALTER COLUMN cac_id SET DEFAULT nextval('public.consentimientos_acceso_cac_id_seq'::regclass);


--
-- TOC entry 5347 (class 2604 OID 17485)
-- Name: consentimientos_procedimiento cop_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consentimientos_procedimiento ALTER COLUMN cop_id SET DEFAULT nextval('public.consentimientos_procedimiento_cop_id_seq'::regclass);


--
-- TOC entry 5330 (class 2604 OID 17420)
-- Name: consultas_odontologicas cod_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultas_odontologicas ALTER COLUMN cod_id SET DEFAULT nextval('public.consultas_odontologicas_cod_id_seq'::regclass);


--
-- TOC entry 5171 (class 2604 OID 16492)
-- Name: consultorios cns_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultorios ALTER COLUMN cns_id SET DEFAULT nextval('public.consultorios_cns_id_seq'::regclass);


--
-- TOC entry 5423 (class 2604 OID 18055)
-- Name: convenios_pago cvp_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.convenios_pago ALTER COLUMN cvp_id SET DEFAULT nextval('public.convenios_pago_cvp_id_seq'::regclass);


--
-- TOC entry 5429 (class 2604 OID 18069)
-- Name: cuotas_convenio cuc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cuotas_convenio ALTER COLUMN cuc_id SET DEFAULT nextval('public.cuotas_convenio_cuc_id_seq'::regclass);


--
-- TOC entry 5400 (class 2604 OID 17976)
-- Name: detalles_aporte dap_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.detalles_aporte ALTER COLUMN dap_id SET DEFAULT nextval('public.detalles_aporte_dap_id_seq'::regclass);


--
-- TOC entry 5388 (class 2604 OID 17904)
-- Name: detalles_planilla_cotizacion dpc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.detalles_planilla_cotizacion ALTER COLUMN dpc_id SET DEFAULT nextval('public.detalles_planilla_cotizacion_dpc_id_seq'::regclass);


--
-- TOC entry 5177 (class 2604 OID 16522)
-- Name: diagnosticos dgn_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.diagnosticos ALTER COLUMN dgn_id SET DEFAULT nextval('public.diagnosticos_dgn_id_seq'::regclass);


--
-- TOC entry 5369 (class 2604 OID 17634)
-- Name: documentos_respaldo dcr_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.documentos_respaldo ALTER COLUMN dcr_id SET DEFAULT nextval('public.documentos_respaldo_dcr_id_seq'::regclass);


--
-- TOC entry 5334 (class 2604 OID 17432)
-- Name: donantes_sangre dsg_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.donantes_sangre ALTER COLUMN dsg_id SET DEFAULT nextval('public.donantes_sangre_dsg_id_seq'::regclass);


--
-- TOC entry 5183 (class 2604 OID 16552)
-- Name: empresas mpr_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.empresas ALTER COLUMN mpr_id SET DEFAULT nextval('public.empresas_mpr_id_seq'::regclass);


--
-- TOC entry 5342 (class 2604 OID 17464)
-- Name: enfermedades_notificables enn_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enfermedades_notificables ALTER COLUMN enn_id SET DEFAULT nextval('public.enfermedades_notificables_enn_id_seq'::regclass);


--
-- TOC entry 5175 (class 2604 OID 16512)
-- Name: enfermeras enf_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enfermeras ALTER COLUMN enf_id SET DEFAULT nextval('public.enfermeras_enf_id_seq'::regclass);


--
-- TOC entry 5222 (class 2604 OID 16869)
-- Name: equipos_imagen eqp_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.equipos_imagen ALTER COLUMN eqp_id SET DEFAULT nextval('public.equipos_imagen_eqp_id_seq'::regclass);


--
-- TOC entry 5224 (class 2604 OID 16879)
-- Name: equipos_lab eql_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.equipos_lab ALTER COLUMN eql_id SET DEFAULT nextval('public.equipos_lab_eql_id_seq'::regclass);


--
-- TOC entry 5237 (class 2604 OID 16916)
-- Name: equipos_uti equ_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.equipos_uti ALTER COLUMN equ_id SET DEFAULT nextval('public.equipos_uti_equ_id_seq'::regclass);


--
-- TOC entry 5169 (class 2604 OID 16482)
-- Name: especialidades spc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.especialidades ALTER COLUMN spc_id SET DEFAULT nextval('public.especialidades_spc_id_seq'::regclass);


--
-- TOC entry 5167 (class 2604 OID 16472)
-- Name: establecimientos stb_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.establecimientos ALTER COLUMN stb_id SET DEFAULT nextval('public.establecimientos_stb_id_seq'::regclass);


--
-- TOC entry 5310 (class 2604 OID 17273)
-- Name: estudios_dicom edc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.estudios_dicom ALTER COLUMN edc_id SET DEFAULT nextval('public.estudios_dicom_edc_id_seq'::regclass);


--
-- TOC entry 5226 (class 2604 OID 16889)
-- Name: estudios_lab est_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.estudios_lab ALTER COLUMN est_id SET DEFAULT nextval('public.estudios_lab_est_id_seq'::regclass);


--
-- TOC entry 5285 (class 2604 OID 17133)
-- Name: eventos_auditoria aud_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.eventos_auditoria ALTER COLUMN aud_id SET DEFAULT nextval('public.eventos_auditoria_aud_id_seq'::regclass);


--
-- TOC entry 5323 (class 2604 OID 17389)
-- Name: eventos_dicom evd_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.eventos_dicom ALTER COLUMN evd_id SET DEFAULT nextval('public.eventos_dicom_evd_id_seq'::regclass);


--
-- TOC entry 5283 (class 2604 OID 17113)
-- Name: eventos_trazabilidad trz_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.eventos_trazabilidad ALTER COLUMN trz_id SET DEFAULT nextval('public.eventos_trazabilidad_trz_id_seq'::regclass);


--
-- TOC entry 5254 (class 2604 OID 16980)
-- Name: evoluciones_medicas vlc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.evoluciones_medicas ALTER COLUMN vlc_id SET DEFAULT nextval('public.evoluciones_medicas_vlc_id_seq'::regclass);


--
-- TOC entry 5376 (class 2604 OID 17785)
-- Name: fichas_ginecologicas fgi_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_ginecologicas ALTER COLUMN fgi_id SET DEFAULT nextval('public.fichas_ginecologicas_fgi_id_seq'::regclass);


--
-- TOC entry 5378 (class 2604 OID 17795)
-- Name: fichas_obstetricas fob_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_obstetricas ALTER COLUMN fob_id SET DEFAULT nextval('public.fichas_obstetricas_fob_id_seq'::regclass);


--
-- TOC entry 5382 (class 2604 OID 17815)
-- Name: fichas_oftalmologicas fof_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_oftalmologicas ALTER COLUMN fof_id SET DEFAULT nextval('public.fichas_oftalmologicas_fof_id_seq'::regclass);


--
-- TOC entry 5380 (class 2604 OID 17805)
-- Name: fichas_pediatricas fpe_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_pediatricas ALTER COLUMN fpe_id SET DEFAULT nextval('public.fichas_pediatricas_fpe_id_seq'::regclass);


--
-- TOC entry 5298 (class 2604 OID 17194)
-- Name: hl7_mensajes hl7_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hl7_mensajes ALTER COLUMN hl7_id SET DEFAULT nextval('public.hl7_mensajes_hl7_id_seq'::regclass);


--
-- TOC entry 5284 (class 2604 OID 17124)
-- Name: indicadores_asuss ind_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.indicadores_asuss ALTER COLUMN ind_id SET DEFAULT nextval('public.indicadores_asuss_ind_id_seq'::regclass);


--
-- TOC entry 5420 (class 2604 OID 18044)
-- Name: informes_coactivos ipc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.informes_coactivos ALTER COLUMN ipc_id SET DEFAULT nextval('public.informes_coactivos_ipc_id_seq'::regclass);


--
-- TOC entry 5281 (class 2604 OID 17103)
-- Name: informes_imagen inf_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.informes_imagen ALTER COLUMN inf_id SET DEFAULT nextval('public.informes_imagen_inf_id_seq'::regclass);


--
-- TOC entry 5206 (class 2604 OID 16697)
-- Name: ingresos_cabecera igc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ingresos_cabecera ALTER COLUMN igc_id SET DEFAULT nextval('public.ingresos_cabecera_igc_id_seq'::regclass);


--
-- TOC entry 5210 (class 2604 OID 16709)
-- Name: ingresos_detalle igd_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ingresos_detalle ALTER COLUMN igd_id SET DEFAULT nextval('public.ingresos_detalle_igd_id_seq'::regclass);


--
-- TOC entry 5321 (class 2604 OID 17368)
-- Name: instancias_dicom ind_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.instancias_dicom ALTER COLUMN ind_id SET DEFAULT nextval('public.instancias_dicom_ind_id_seq'::regclass);


--
-- TOC entry 5192 (class 2604 OID 16643)
-- Name: interconsultas itc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.interconsultas ALTER COLUMN itc_id SET DEFAULT nextval('public.interconsultas_itc_id_seq'::regclass);


--
-- TOC entry 5200 (class 2604 OID 16675)
-- Name: inventarios nvn_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inventarios ALTER COLUMN nvn_id SET DEFAULT nextval('public.inventarios_nvn_id_seq'::regclass);


--
-- TOC entry 5257 (class 2604 OID 16999)
-- Name: kardex_pacientes kdx_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.kardex_pacientes ALTER COLUMN kdx_id SET DEFAULT nextval('public.kardex_pacientes_kdx_id_seq'::regclass);


--
-- TOC entry 5407 (class 2604 OID 17999)
-- Name: liquidaciones_mora lqm_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.liquidaciones_mora ALTER COLUMN lqm_id SET DEFAULT nextval('public.liquidaciones_mora_lqm_id_seq'::regclass);


--
-- TOC entry 5403 (class 2604 OID 17987)
-- Name: matriz_control_aportes mca_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.matriz_control_aportes ALTER COLUMN mca_id SET DEFAULT nextval('public.matriz_control_aportes_mca_id_seq'::regclass);


--
-- TOC entry 5179 (class 2604 OID 16532)
-- Name: medicamentos mdm_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.medicamentos ALTER COLUMN mdm_id SET DEFAULT nextval('public.medicamentos_mdm_id_seq'::regclass);


--
-- TOC entry 5173 (class 2604 OID 16502)
-- Name: medicos mdc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.medicos ALTER COLUMN mdc_id SET DEFAULT nextval('public.medicos_mdc_id_seq'::regclass);


--
-- TOC entry 5164 (class 2604 OID 16438)
-- Name: menus mns_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.menus ALTER COLUMN mns_id SET DEFAULT nextval('public.menus_mns_id_seq'::regclass);


--
-- TOC entry 5161 (class 2604 OID 16422)
-- Name: modulos mdl_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.modulos ALTER COLUMN mdl_id SET DEFAULT nextval('public.modulos_mdl_id_seq'::regclass);


--
-- TOC entry 5241 (class 2604 OID 16928)
-- Name: monitoreo_uti mtu_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monitoreo_uti ALTER COLUMN mtu_id SET DEFAULT nextval('public.monitoreo_uti_mtu_id_seq'::regclass);


--
-- TOC entry 5272 (class 2604 OID 17062)
-- Name: muestras_lab mst_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.muestras_lab ALTER COLUMN mst_id SET DEFAULT nextval('public.muestras_lab_mst_id_seq'::regclass);


--
-- TOC entry 5414 (class 2604 OID 18022)
-- Name: notas_aviso nav_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_aviso ALTER COLUMN nav_id SET DEFAULT nextval('public.notas_aviso_nav_id_seq'::regclass);


--
-- TOC entry 5417 (class 2604 OID 18033)
-- Name: notas_cargo nca_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_cargo ALTER COLUMN nca_id SET DEFAULT nextval('public.notas_cargo_nca_id_seq'::regclass);


--
-- TOC entry 5315 (class 2604 OID 17343)
-- Name: notas_consulta ntc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_consulta ALTER COLUMN ntc_id SET DEFAULT nextval('public.notas_consulta_ntc_id_seq'::regclass);


--
-- TOC entry 5344 (class 2604 OID 17474)
-- Name: notificaciones_epidemiologicas noe_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones_epidemiologicas ALTER COLUMN noe_id SET DEFAULT nextval('public.notificaciones_epidemiologicas_noe_id_seq'::regclass);


--
-- TOC entry 5251 (class 2604 OID 16969)
-- Name: pacientes_internados ntr_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pacientes_internados ALTER COLUMN ntr_id SET DEFAULT nextval('public.pacientes_internados_ntr_id_seq'::regclass);


--
-- TOC entry 5263 (class 2604 OID 17029)
-- Name: pacientes_observacion obs_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pacientes_observacion ALTER COLUMN obs_id SET DEFAULT nextval('public.pacientes_observacion_obs_id_seq'::regclass);


--
-- TOC entry 5293 (class 2604 OID 17173)
-- Name: personal_ambulancia pam_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.personal_ambulancia ALTER COLUMN pam_id SET DEFAULT nextval('public.personal_ambulancia_pam_id_seq'::regclass);


--
-- TOC entry 5359 (class 2604 OID 17600)
-- Name: personas per_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.personas ALTER COLUMN per_id SET DEFAULT nextval('public.personas_per_id_seq'::regclass);


--
-- TOC entry 5354 (class 2604 OID 17561)
-- Name: planificaciones_medicas pln_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planificaciones_medicas ALTER COLUMN pln_id SET DEFAULT nextval('public.planificaciones_medicas_pln_id_seq'::regclass);


--
-- TOC entry 5386 (class 2604 OID 17896)
-- Name: planillas_cotizacion plc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planillas_cotizacion ALTER COLUMN plc_id SET DEFAULT nextval('public.planillas_cotizacion_plc_id_seq'::regclass);


--
-- TOC entry 5396 (class 2604 OID 17964)
-- Name: planillas_salarios pls_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planillas_salarios ALTER COLUMN pls_id SET DEFAULT nextval('public.planillas_salarios_pls_id_seq'::regclass);


--
-- TOC entry 5248 (class 2604 OID 16958)
-- Name: postoperatorio pop_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.postoperatorio ALTER COLUMN pop_id SET DEFAULT nextval('public.postoperatorio_pop_id_seq'::regclass);


--
-- TOC entry 5199 (class 2604 OID 16666)
-- Name: prescripcion_items id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.prescripcion_items ALTER COLUMN id SET DEFAULT nextval('public.prescripcion_items_id_seq'::regclass);


--
-- TOC entry 5196 (class 2604 OID 16655)
-- Name: prescripciones prs_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.prescripciones ALTER COLUMN prs_id SET DEFAULT nextval('public.prescripciones_prs_id_seq'::regclass);


--
-- TOC entry 5279 (class 2604 OID 17093)
-- Name: programacion_imagen pim_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programacion_imagen ALTER COLUMN pim_id SET DEFAULT nextval('public.programacion_imagen_pim_id_seq'::regclass);


--
-- TOC entry 5243 (class 2604 OID 16938)
-- Name: programacion_quirurgica crg_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programacion_quirurgica ALTER COLUMN crg_id SET DEFAULT nextval('public.programacion_quirurgica_crg_id_seq'::regclass);


--
-- TOC entry 5218 (class 2604 OID 16857)
-- Name: quirofanos qrf_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.quirofanos ALTER COLUMN qrf_id SET DEFAULT nextval('public.quirofanos_qrf_id_seq'::regclass);


--
-- TOC entry 5202 (class 2604 OID 16685)
-- Name: reacciones_adversas rva_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reacciones_adversas ALTER COLUMN rva_id SET DEFAULT nextval('public.reacciones_adversas_rva_id_seq'::regclass);


--
-- TOC entry 5268 (class 2604 OID 17042)
-- Name: recursos_emergencia rec_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.recursos_emergencia ALTER COLUMN rec_id SET DEFAULT nextval('public.recursos_emergencia_rec_id_seq'::regclass);


--
-- TOC entry 5366 (class 2604 OID 17623)
-- Name: relaciones_familiares rlf_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.relaciones_familiares ALTER COLUMN rlf_id SET DEFAULT nextval('public.relaciones_familiares_rlf_id_seq'::regclass);


--
-- TOC entry 5211 (class 2604 OID 16718)
-- Name: remisiones_cabecera rmc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.remisiones_cabecera ALTER COLUMN rmc_id SET DEFAULT nextval('public.remisiones_cabecera_rmc_id_seq'::regclass);


--
-- TOC entry 5215 (class 2604 OID 16730)
-- Name: remisiones_detalle rmd_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.remisiones_detalle ALTER COLUMN rmd_id SET DEFAULT nextval('public.remisiones_detalle_rmd_id_seq'::regclass);


--
-- TOC entry 5286 (class 2604 OID 17142)
-- Name: reportes_asuss rpt_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reportes_asuss ALTER COLUMN rpt_id SET DEFAULT nextval('public.reportes_asuss_rpt_id_seq'::regclass);


--
-- TOC entry 5186 (class 2604 OID 16621)
-- Name: reservas rsr_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reservas ALTER COLUMN rsr_id SET DEFAULT nextval('public.reservas_rsr_id_seq'::regclass);


--
-- TOC entry 5274 (class 2604 OID 17072)
-- Name: resultados_lab rsl_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.resultados_lab ALTER COLUMN rsl_id SET DEFAULT nextval('public.resultados_lab_rsl_id_seq'::regclass);


--
-- TOC entry 5156 (class 2604 OID 16401)
-- Name: roles rls_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles ALTER COLUMN rls_id SET DEFAULT nextval('public.roles_rls_id_seq'::regclass);


--
-- TOC entry 5411 (class 2604 OID 18011)
-- Name: sanciones_planilla spl_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sanciones_planilla ALTER COLUMN spl_id SET DEFAULT nextval('public.sanciones_planilla_spl_id_seq'::regclass);


--
-- TOC entry 5350 (class 2604 OID 17538)
-- Name: servicios_ambulancia sva_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.servicios_ambulancia ALTER COLUMN sva_id SET DEFAULT nextval('public.servicios_ambulancia_sva_id_seq'::regclass);


--
-- TOC entry 5258 (class 2604 OID 17008)
-- Name: solicitudes_alta alt_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_alta ALTER COLUMN alt_id SET DEFAULT nextval('public.solicitudes_alta_alt_id_seq'::regclass);


--
-- TOC entry 5276 (class 2604 OID 17082)
-- Name: solicitudes_imagen sim_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_imagen ALTER COLUMN sim_id SET DEFAULT nextval('public.solicitudes_imagen_sim_id_seq'::regclass);


--
-- TOC entry 5269 (class 2604 OID 17051)
-- Name: solicitudes_lab sol_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_lab ALTER COLUMN sol_id SET DEFAULT nextval('public.solicitudes_lab_sol_id_seq'::regclass);


--
-- TOC entry 5338 (class 2604 OID 17452)
-- Name: solicitudes_transfusion sot_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_transfusion ALTER COLUMN sot_id SET DEFAULT nextval('public.solicitudes_transfusion_sot_id_seq'::regclass);


--
-- TOC entry 5260 (class 2604 OID 17018)
-- Name: triaje trj_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.triaje ALTER COLUMN trj_id SET DEFAULT nextval('public.triaje_trj_id_seq'::regclass);


--
-- TOC entry 5336 (class 2604 OID 17442)
-- Name: unidades_sangre uds_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.unidades_sangre ALTER COLUMN uds_id SET DEFAULT nextval('public.unidades_sangre_uds_id_seq'::regclass);


--
-- TOC entry 5158 (class 2604 OID 16411)
-- Name: usuarios srs_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usuarios ALTER COLUMN srs_id SET DEFAULT nextval('public.usuarios_srs_id_seq'::regclass);


--
-- TOC entry 5326 (class 2604 OID 17400)
-- Name: vacunas vac_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.vacunas ALTER COLUMN vac_id SET DEFAULT nextval('public.vacunas_vac_id_seq'::regclass);


--
-- TOC entry 5372 (class 2604 OID 17645)
-- Name: validaciones_identidad vld_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.validaciones_identidad ALTER COLUMN vld_id SET DEFAULT nextval('public.validaciones_identidad_vld_id_seq'::regclass);


--
-- TOC entry 5965 (class 0 OID 16388)
-- Dependencies: 217
-- Data for Name: _prisma_migrations; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public._prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count) FROM stdin;
e31cad47-b7a3-44d7-8b81-c619fb317415	3b52378920b0ec8034586431979b967e8b6fa5c90de46aa77f8c9e64e7d81e5a	2026-10-20 14:02:34.768083-04	20260913141637_planificacion_medica	\N	\N	2026-10-20 14:02:34.651437-04	1
2776e702-18e8-4af6-ae25-d11ae1000fec	46a3fe96936f2b1c627f8f510b6072b532e6a10d5754d2a149138cc189695bf2	2026-10-20 14:02:32.39765-04	20260911180053_fase0_fundaciones	\N	\N	2026-10-20 14:02:32.218815-04	1
28b20402-c866-461c-b28f-027a23aad849	b602601f7e6dfb0efda2c38612a33983466bad12b2b483a7eea2a8f823bb8c61	2026-10-20 14:02:33.870622-04	20260912033628_medico_linkage	\N	\N	2026-10-20 14:02:33.863732-04	1
367daf6b-37cb-4cb1-912f-132109973434	079ad7a4cb17fa8312ab770b2e510b8707b660fc332ed754729160f741d8fc12	2026-10-20 14:02:32.641987-04	20260911180921_fase1_catalogos_base	\N	\N	2026-10-20 14:02:32.42104-04	1
3b60f52c-0cb5-4de4-9186-8f29d396f975	002da0094785dbe1444a1d0953148ebcd2182427116d49ba30046b70713b9f32	2026-10-20 14:02:32.903733-04	20260911181802_fase2_reservas_farmacia_almacenes	\N	\N	2026-10-20 14:02:32.660007-04	1
b548a6b6-f690-44e7-a04c-52a3e5bc4fee	349608c3ee7659e514eefc94795214553c4a961f617f566d4ae52cf3e172e37e	2026-10-20 14:02:34.277479-04	20260912140511_dicom_stow_wado	\N	\N	2026-10-20 14:02:34.231657-04	1
ac21e519-2c8b-49c5-910e-d20e5fcb6ae5	970d5e027a811527517d46de25acfc95344c0b14bf2fa93127d5e6810a648224	2026-10-20 14:02:33.338617-04	20260911184716_fase3_internacion_emergencias_quirurgico_lab_imagen_uti	\N	\N	2026-10-20 14:02:32.920935-04	1
2b2badf5-dd79-4109-84ea-a7ce08d6c2b0	49579835cef9ecac3ef84fdf91fd5a73a6fac9f199b97916a4fb97670c305aad	2026-10-20 14:02:33.896248-04	20260912041426_quirurgico_nota_operatoria	\N	\N	2026-10-20 14:02:33.89021-04	1
fb3ea97a-61fe-429e-98d7-cd3f7db7362c	20379395c0b43a1bd1e30c66f798b407861b84df0378faa9f10557c4168e137d	2026-10-20 14:02:33.4859-04	20260911185830_fase4_asuss_seguridad_adjuntos	\N	\N	2026-10-20 14:02:33.356461-04	1
af2877d2-e1b4-4ede-aad0-fd1be7482048	e402eb138d924a78eb7b3bddd6161202ceed134f05183d0c50174625039eeafa	2026-10-20 14:02:33.505445-04	20260911194953_fase5_grupo_modulo_split_imagenologia	\N	\N	2026-10-20 14:02:33.499527-04	1
09bf7300-fe5c-4f94-9613-b27917a955a4	ec91b8ddee65a609c92d29746d4d38fc7eba1ca11a4fe9c6e3291b34dc3a5b89	2026-10-20 14:02:33.58026-04	20260911202422_fase6_ambulancias_hl7	\N	\N	2026-10-20 14:02:33.522627-04	1
eb5024b2-82f6-43b5-bde5-4731139cd7aa	ada7ab9be127af78202dee65c3a5ba5e7ba7ad773951ee23999a1d09272d1bed	2026-10-20 14:02:33.991021-04	20260912100000_atencion_emergencia_fields	\N	\N	2026-10-20 14:02:33.987535-04	1
971a84a9-54e9-4d22-b6a6-1a3dc6003b3e	8daa15a90c43a9f4629f34cd3d8ec60e81663d37b27f3c9e2e29e375ac386ce9	2026-10-20 14:02:33.596993-04	20260911231333_ambulancias_gps	\N	\N	2026-10-20 14:02:33.592475-04	1
88225554-35f0-43c9-a480-f7e50f85c1ef	aeab89f376fd5fd651a4d1e4db7dd27605349cb089e571d39fc527139e49a6d5	2026-10-20 14:02:33.618741-04	20260911232907_coherencia_fixes	\N	\N	2026-10-20 14:02:33.611939-04	1
bef1f611-fe49-4e72-a445-c436f84b90a7	071b58c95a8bbb5939fbd12d22b9bab5e9bf5832b6d5fe7eb4c8571c12fbf0ba	2026-10-20 14:02:33.671512-04	20260911234138_trabajo_social	\N	\N	2026-10-20 14:02:33.630968-04	1
5baab1d9-1b5b-4f40-8e83-aabbd007eb30	be6aab4b08e0875503b75b4419a3e976c867dc4bbe8977f788a3e1db8b090549	2026-10-20 14:02:34.035004-04	20260912123443_relaciones_medico_almacen_fks	\N	\N	2026-10-20 14:02:34.007119-04	1
8786c019-2a08-49a3-bf15-394ab3148dae	6129ac0e31d0d27be5d878d70151b66f0994027b6d943a510e525e1c4aaab763	2026-10-20 14:02:33.731472-04	20260912000303_dicom_hie	\N	\N	2026-10-20 14:02:33.689245-04	1
bc353fce-94a2-436b-9d28-5ee9b7e241ff	71215f783822f800325101dc43b8e624ab98e0305494b78994469a28486d0671	2026-10-20 14:02:33.826694-04	20260912001730_pipelines_lab_imagen_farmacia	\N	\N	2026-10-20 14:02:33.819866-04	1
a2622ec9-cf5c-4b79-a75e-e3108c19fe0f	2712d6d092119337d8cef3d7de1403b3ca0e318ccf9830e1336b7373d082aa9b	2026-10-20 14:02:34.312655-04	20260912142823_eventos_dicom	\N	\N	2026-10-20 14:02:34.296671-04	1
7b18dfe7-efca-468a-89f5-5cf58b06733f	48956561d0f0c168370a94c8cc1814978df4c7dbf2caf6f3f80d39f3d86bb041	2026-10-20 14:02:33.852038-04	20260912003328_remision_farmacia_destino	\N	\N	2026-10-20 14:02:33.845294-04	1
46b0389f-1b56-4efd-84c5-ced89ab7a308	f433d99baca9c823f69e0dafe509a410ec75b78c26c83e60603b0746a4755114	2026-10-20 14:02:34.061927-04	20260912123500_notas_consulta	\N	\N	2026-10-20 14:02:34.049508-04	1
084e7c44-b7b2-4366-9365-99d083c9e2f6	7b30ba7e9d639e6da34346a5b9675706aa4a751eed76804379a4f9ee28f12ef3	2026-10-20 14:02:34.169358-04	20260912125810_reserva_unique_medico_fecha_hora	\N	\N	2026-10-20 14:02:34.160552-04	1
ab963957-134e-4ad5-b439-47339c9e86d6	3303a26235b074ab35b0842463ce7cebf60200c7a8ce789ebce8ba5e2f415ed3	2026-10-20 14:02:35.390734-04	20260925170002_planillas_cotizacion	\N	\N	2026-10-20 14:02:35.268821-04	1
4bf46c69-84bd-411e-9014-9b5e24dd8502	fcb75a126d1eb1442da7feff99d331ac32b93da320de8dccb10674212f269885	2026-10-20 14:02:34.204902-04	20260912133423_hl7_mllp_config	\N	\N	2026-10-20 14:02:34.187213-04	1
e71938e3-5458-4de1-8006-a098e4097c72	b9d03bc3a477f6a8c85f3be58d0799bf0f5309b7423083e33ab749a4bfec1212	2026-10-20 14:02:34.565938-04	20260912150410_otros_modulos_emr	\N	\N	2026-10-20 14:02:34.333509-04	1
bf314f38-387f-4d1d-9989-e9d228bfc25c	e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855	2026-10-20 14:02:34.209812-04	20260912140506_dicom_stow_wado	\N	\N	2026-10-20 14:02:34.206516-04	1
d72f8186-8b1e-4013-bc47-e1cae46855fe	1b39f01962a6225193584de54be6e473985870398591f4f94a9e2d2b19b48411	2026-10-20 14:02:34.961645-04	20260922160043_afiliacion_normativa_asuss	\N	\N	2026-10-20 14:02:34.786445-04	1
55b59178-b3e8-48d7-a9a8-1f7b500fa457	dddb91b84d9aef721464bc9095068be2ba6413316b28e4dea81decea10589105	2026-10-20 14:02:34.612098-04	20260912180931_servicios_ambulancia	\N	\N	2026-10-20 14:02:34.583337-04	1
bd2281c9-107e-40cd-91c7-3f6a1339bd3d	895d2b90d87bc4fa263d595fe65bae8d33c7b328a730928197e319a4e5ca5077	2026-10-20 14:02:34.63188-04	20260913131829_ci_complemento	\N	\N	2026-10-20 14:02:34.627597-04	1
c20ae5b4-898e-4434-acb8-e5cc254aa4bd	8b41bf67c18b54ca6c1913fab5c2ae9862394574b9adc966779b62a6e75b396b	2026-10-20 14:02:35.21036-04	20260922231304_fichas_especialidad	\N	\N	2026-10-20 14:02:35.039833-04	1
61cc2c5d-10fb-454e-9a3c-4dc1412801b7	20c41ef6d402aae1caf147a16c6b70071950a09f9cd0fbff5d5b6a1193d06682	2026-10-20 14:02:34.990956-04	20260922214233_especialidad_codigo	\N	\N	2026-10-20 14:02:34.977656-04	1
9531e09b-dd6d-4d47-9195-2980bd6f415f	2282696ec90666cb9d908de4928a103f62195905c8525f57eb6dad5fa3bf372c	2026-10-20 14:02:35.252963-04	20260925163342_empresa_licencia_representante	\N	\N	2026-10-20 14:02:35.246868-04	1
0531461a-efa6-4c88-afe8-f4161c54134e	0a9442ed13cd9ea4930f0d8c23c72f84b05d4e6d8fb332c14d88187f5d820926	2026-10-20 14:02:35.019433-04	20260922214537_odontologia_vinculo_atencion	\N	\N	2026-10-20 14:02:35.004713-04	1
d18e6f9c-9840-440a-be69-fb3d97239ff2	c6a9247a900e96a8894e6f87679b4272e7b8d58fac67c06f2a0b453b3fba7669	2026-10-20 14:02:35.229681-04	20260924195029_matricula_asegurado	\N	\N	2026-10-20 14:02:35.223382-04	1
97638c19-294d-40c6-9574-2269a911d3fe	374c8d694d2f43445a884a080c1ea484c763596bc912989917bc58ca5aff772b	2026-10-20 14:02:35.407046-04	20260925200811_persona_telefono_movil	\N	\N	2026-10-20 14:02:35.403019-04	1
32a1a1c3-7536-4e20-b20d-b5065b95f830	4a1350edb2f025246e08678cd309377f4818b20a6e00b322c08a9968c4177e69	2026-10-20 14:02:35.427311-04	20260925202112_afiliacion_condicion_detalle	\N	\N	2026-10-20 14:02:35.423166-04	1
3daf24da-4f7f-4d06-b689-e7f5085cf9a0	cf6a1b9558dcbaeca1d6f581b06772dba84ab1395d1f1f21cb8ec025046d2efa	2026-10-20 14:02:35.446871-04	20260925204818_afiliacion_total_ganado	\N	\N	2026-10-20 14:02:35.442439-04	1
43d115ac-0c1e-4536-bdbb-c8d82f20ff2c	83fdc16b6dd192be879f65d8cbed0009f2128e31cd6bf4cd841f2abc2c800a81	2026-10-20 14:02:35.512872-04	20260928155136_bajas	\N	\N	2026-10-20 14:02:35.470148-04	1
86d259fc-c98a-49cd-842a-df4abab8770b	f034f630fc2edcc6a9bf3b9c757293fe8a62ec24a7c229f6a1c50fcdc6288ce9	2026-10-20 14:02:35.81176-04	20261019164200_add_cotizaciones_mora_csc	\N	\N	2026-10-20 14:02:35.51467-04	1
\.


--
-- TOC entry 6126 (class 0 OID 17609)
-- Dependencies: 378
-- Data for Name: afiliaciones; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.afiliaciones (afl_id, afl_persona_id, afl_ente_gestor, afl_empleador_id, afl_condicion, afl_numero_patronal, afl_cargo, afl_regional, afl_fecha_inicio, afl_fecha_fin, afl_estado, afl_motivo, afl_creado_en, afl_condicion_detalle, afl_total_ganado, afl_cesantia_hasta) FROM stdin;
1	1	CNS	1	TRABAJADOR	CNS-001-2020	Operador de planta	La Paz	2020-03-01	\N	ACTIVA	\N	2026-10-21 03:49:34.527	\N	\N	\N
2	2	CNS	2	TRABAJADOR	CNS-002-2019	Supervisora de producción	Cochabamba	2019-06-15	\N	ACTIVA	\N	2026-10-21 03:49:34.536	\N	\N	\N
3	3	CNS	3	TRABAJADOR	CNS-003-2018	Analista	Santa Cruz	2018-01-10	2021-04-04	INACTIVA	Cambio de entidad empleadora	2026-10-21 03:49:34.539	\N	\N	\N
4	3	CNS	4	TRABAJADOR	CNS-003-2021	Desarrollador de software	Santa Cruz	2021-04-05	\N	ACTIVA	\N	2026-10-21 03:49:34.542	\N	\N	\N
5	7	CNS	1	TRABAJADOR	CNS-007-2022	Auxiliar administrativa	La Paz	2022-02-14	\N	ACTIVA	\N	2026-10-21 03:49:34.546	\N	\N	\N
6	8	CNS	\N	RENTISTA	\N	\N	Santa Cruz	2023-05-01	\N	ACTIVA	\N	2026-10-21 03:49:34.55	\N	\N	\N
7	9	CNS	2	TRABAJADOR	CNS-009-2017	Costurera	Cochabamba	2017-03-20	2026-06-30	DESAFILIADA	Retiro de la entidad empleadora	2026-10-21 03:49:34.553	\N	\N	\N
\.


--
-- TOC entry 5990 (class 0 OID 16539)
-- Dependencies: 242
-- Data for Name: almacenes; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.almacenes (alm_id, alm_codigo, alm_nombre, alm_ubicacion, alm_tipo, alm_activo) FROM stdin;
1	ALM-001	Almacén Central	Planta Baja, Bloque A	central	t
2	ALM-002	Almacén Quirófano	Piso 2, Área Quirúrgica	quirofano	t
3	ALM-003	Almacén UTI	Piso 3, Unidad de Terapia Intensiva	uti	t
4	ALM-004	Almacén Ala Pediátrica	Piso 1, Ala Norte	ala	t
5	ALM-005	Dispensación Externa	Planta Baja, Farmacia Ext.	dispensacion	t
6	ALM-006	Botiquín Público	Recepción Principal	publico	f
\.


--
-- TOC entry 6080 (class 0 OID 17180)
-- Dependencies: 332
-- Data for Name: ambulancia_programacion; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ambulancia_programacion (apg_id, apg_ambulancia_id, apg_dia_semana, apg_hora_inicio, apg_hora_fin, apg_personal_ids, apg_activo) FROM stdin;
1	1	lunes	07:00	19:00	{1,2}	t
2	1	martes	07:00	19:00	{1,2}	t
3	1	sabado	19:00	07:00	{3}	t
4	2	lunes	19:00	07:00	{3}	t
5	2	domingo	07:00	19:00	{4}	t
\.


--
-- TOC entry 6076 (class 0 OID 17158)
-- Dependencies: 328
-- Data for Name: ambulancias; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ambulancias (amb_id, amb_placa, amb_marca, amb_modelo, amb_anio, amb_tipo, amb_establecimiento_id, amb_estado, amb_numero_chasis, amb_numero_motor, amb_capacidad_pacientes, amb_equipamiento, amb_kilometraje, amb_fecha_adquisicion, amb_fecha_ultimo_mantenimiento, amb_fecha_proximo_mantenimiento, amb_ubicacion_actualizada_en, amb_ubicacion_lat, amb_ubicacion_lng) FROM stdin;
1	1234-ABC	Mercedes-Benz	Sprinter 415	2022	avanzada	1	disponible	WDB9066571S123456	OM651-9988	2	{Desfibrilador,"Monitor multiparamétrico","Ventilador de transporte","Camilla rígida","Oxígeno portátil"}	18500	2022-03-10	2026-05-01	2026-11-01	2026-10-21 03:49:36.033	-16.5	-68.15
2	5678-DEF	Nissan	Urvan NV350	2020	basica	1	en_servicio	JN1BVAE26U0654321	YD25-4471	1	{"Botiquín de primeros auxilios","Camilla plegable","Oxígeno portátil"}	62300	2020-07-15	2026-04-12	2026-10-12	2026-10-21 03:49:36.033	-16.5121	-68.1367
3	9012-GHI	Toyota	Hiace	2019	basica	3	mantenimiento	JTFSS22P900112233	2KD-7789	1	{"Botiquín de primeros auxilios","Camilla plegable"}	88950	2019-01-20	2026-06-01	2026-07-01	\N	\N	\N
\.


--
-- TOC entry 6104 (class 0 OID 17407)
-- Dependencies: 356
-- Data for Name: aplicaciones_vacuna; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.aplicaciones_vacuna (apv_id, apv_ci, apv_paciente, apv_vacuna_id, apv_dosis_numero, apv_fecha_aplicacion, apv_lote, apv_sitio_aplicacion, apv_establecimiento_id, apv_aplicado_por, apv_reaccion_adversa, apv_estado, apv_persona_id) FROM stdin;
\.


--
-- TOC entry 6074 (class 0 OID 17148)
-- Dependencies: 326
-- Data for Name: archivos_adjuntos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.archivos_adjuntos (adj_id, adj_entidad_tipo, adj_entidad_id, adj_nombre, adj_ruta, adj_mime, adj_tamano, adj_subido_por, adj_subido_en) FROM stdin;
\.


--
-- TOC entry 6042 (class 0 OID 16986)
-- Dependencies: 294
-- Data for Name: asignaciones_dieta; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.asignaciones_dieta (dta_id, dta_nombre, dta_cama, dta_dieta, dta_restricciones, dta_desde, dta_historial) FROM stdin;
1	Mamani Quispe, Juan Carlos	101-B	Blanda hipocalórica	Sin sal, sin grasa	2026-06-08	[{"hora": "08:00", "fecha": "2026-06-08", "detalle": "Asignación inicial: 'Blanda hipocalórica' (Sin sal, sin grasa)", "usuario": "Dr. Mendoza"}]
2	Condori Apaza, Rosa Elvira	UTI-01	Nutrición parenteral	NPO	2026-06-09	[{"hora": "08:00", "fecha": "2026-06-09", "detalle": "Asignación inicial: 'Nutrición parenteral' (NPO)", "usuario": "Dr. Alvarado"}]
3	Gutierrez Vda. de Lima	101-A	Diabética 1800 kcal	Sin azúcar, sin carbohidratos simples	2026-06-07	[{"hora": "08:00", "fecha": "2026-06-07", "detalle": "Asignación inicial: 'Diabética 1800 kcal' (Sin azúcar, sin carbohidratos simples)", "usuario": "Dra. Rojas"}]
\.


--
-- TOC entry 6134 (class 0 OID 17652)
-- Dependencies: 386
-- Data for Name: auditoria_afiliacion; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.auditoria_afiliacion (ada_id, ada_fecha_hora, ada_usuario_id, ada_usuario, ada_operacion, ada_entidad, ada_entidad_id, ada_campo, ada_valor_anterior, ada_valor_nuevo, ada_motivo, ada_documento_respaldo_id) FROM stdin;
2	2026-10-29 12:59:58.827	1	admin	VALIDACION_IDENTIDAD	persona	7	estadoIdentidad	OBSERVADO	OBSERVADO	Contrastación con SEGIP: NO_COINCIDE	\N
3	2026-10-29 13:08:01.433	1	admin	VALIDACION_IDENTIDAD	persona	9	estadoIdentidad	NO_VALIDADO	NO_VALIDADO	Contrastación con SEGIP: NO_ENCONTRADO	\N
4	2026-10-29 13:08:05.259	1	admin	VALIDACION_IDENTIDAD	persona	9	estadoIdentidad	NO_VALIDADO	NO_VALIDADO	Contrastación con SEGIP: NO_ENCONTRADO	\N
5	2026-10-29 13:08:06.516	1	admin	VALIDACION_IDENTIDAD	persona	7	estadoIdentidad	OBSERVADO	OBSERVADO	Contrastación con SEGIP: NO_COINCIDE	\N
6	2026-10-29 13:08:07.87	1	admin	VALIDACION_IDENTIDAD	persona	10	estadoIdentidad	PENDIENTE	NO_VALIDADO	Contrastación con SEGIP: NO_ENCONTRADO	\N
7	2026-10-29 16:24:06.683	1	admin	VALIDACION_IDENTIDAD	persona	7	estadoIdentidad	OBSERVADO	OBSERVADO	Contrastación con SEGIP: NO_COINCIDE	\N
\.


--
-- TOC entry 5996 (class 0 OID 16631)
-- Dependencies: 248
-- Data for Name: ausencias; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ausencias (aus_id, aus_medico_id, aus_fecha_desde, aus_fecha_hasta, aus_tipo, aus_motivo) FROM stdin;
1	1	2026-06-18	2026-06-20	permiso	Vacaciones anuales
2	2	2026-06-19	2026-06-19	capacitacion	Congreso médico internacional
3	3	2026-06-16	2026-06-16	enfermedad	Consulta médica personal
\.


--
-- TOC entry 6148 (class 0 OID 17927)
-- Dependencies: 400
-- Data for Name: bajas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.bajas (baj_id, baj_persona_id, baj_tipo, baj_causal, baj_causal_detalle, baj_fecha_hecho_generador, baj_fecha_presentacion, baj_empresa_id, baj_afiliacion_id, baj_relacion_id, baj_meses_cotizados, baj_cesantia_hasta, baj_baja_origen_id, baj_estado, baj_observacion, baj_usuario_id, baj_creado_en) FROM stdin;
\.


--
-- TOC entry 6170 (class 0 OID 18076)
-- Dependencies: 422
-- Data for Name: bloqueos_mora; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.bloqueos_mora (blm_id, blm_empresa_id, blm_fecha_inicio, blm_fecha_fin, blm_estado, blm_solo_emergencias, blm_motivo_bloqueo, blm_motivo_levantamiento, blm_usuario_activa_id, blm_usuario_levanta_id, blm_creado_en, blm_actualizado_en) FROM stdin;
\.


--
-- TOC entry 6016 (class 0 OID 16844)
-- Dependencies: 268
-- Data for Name: camas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.camas (cms_id, cms_numero, cms_servicio, cms_tipo, cms_establecimiento_id, cms_piso, cms_sala, cms_estado) FROM stdin;
1	101-A	Medicina Interna	basica	1	1	Sala 101	disponible
2	101-B	Medicina Interna	basica	1	1	Sala 101	ocupada
3	102-A	Pediatría	pediatrica	1	1	Sala 102	disponible
4	201-A	Cirugía	intermedia	1	2	Sala 201	disponible
5	UTI-01	UTI Adultos	critica	1	3	UTI	ocupada
6	UTI-02	UTI Adultos	critica	1	3	UTI	disponible
7	103-A	Ginecología	basica	1	1	Sala 103	mantenimiento
\.


--
-- TOC entry 6026 (class 0 OID 16896)
-- Dependencies: 278
-- Data for Name: camas_uti; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.camas_uti (cut_id, cut_numero, cut_sector, cut_paciente, cut_ci, cut_diagnostico, cut_medico, cut_dias_internado, cut_estado, cut_pa, cut_spo2, cut_fc, cut_temp, cut_fr, cut_eliminado) FROM stdin;
1	UTI-01	Adultos	Condori Apaza, Rosa	6789012	Sepsis urinaria severa	Dr. Alvarado	2	ocupada	95/60	92	108	38.9	24	f
2	UTI-02	Adultos	\N	\N	\N	\N	0	disponible	-	0	0	0	0	f
3	UTI-03	Adultos	Romero Chávez, Andrés	3412890	Insuficiencia respiratoria + EPOC	Dr. Alvarado	5	aislamiento	130/85	88	96	37.4	28	f
4	UTI-04	Adultos	\N	\N	\N	\N	0	mantenimiento	-	0	0	0	0	f
5	NEO-01	Neonatal	RN Quispe (37 sem)	\N	Prematurez moderada + SDR	Dra. Rojas	3	ocupada	55/35	94	148	36.8	52	f
6	NEO-02	Neonatal	\N	\N	\N	\N	0	disponible	-	0	0	0	0	f
\.


--
-- TOC entry 6088 (class 0 OID 17239)
-- Dependencies: 340
-- Data for Name: caso_social_derivaciones; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.caso_social_derivaciones (csd_id, csd_caso_id, csd_institucion, csd_motivo, csd_fecha, csd_estado) FROM stdin;
1	1	SLIM - Gobierno Autónomo Municipal	Evaluación de riesgo y seguimiento social	2026-10-21	pendiente
\.


--
-- TOC entry 6086 (class 0 OID 17229)
-- Dependencies: 338
-- Data for Name: caso_social_seguimientos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.caso_social_seguimientos (css_id, css_caso_id, css_fecha, css_nota, css_trabajador_social) FROM stdin;
1	1	2026-10-21	Primera visita domiciliaria realizada, se coordina apoyo alimentario.	Lic. Rosario Fernández
\.


--
-- TOC entry 6084 (class 0 OID 17218)
-- Dependencies: 336
-- Data for Name: casos_sociales; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.casos_sociales (cst_id, cst_establecimiento_id, cst_fecha_apertura, cst_motivo, cst_tipo_vulnerabilidad, cst_valoracion_socioeconomica, cst_valoracion_familiar, cst_trabajador_social, cst_estado, cst_fecha_cierre, cst_persona_id) FROM stdin;
1	1	2026-10-21	Situación de abandono familiar detectada durante internación	abandono	Ingreso familiar insuficiente, sin red de apoyo cercana.	Paciente vive solo, hijos residen en otro departamento.	Lic. Rosario Fernández	en_seguimiento	\N	1
2	1	2026-10-21	Solicitud de apoyo por discapacidad sobreviniente	discapacidad	\N	\N	Lic. Rosario Fernández	abierto	\N	2
\.


--
-- TOC entry 6034 (class 0 OID 16946)
-- Dependencies: 286
-- Data for Name: checklist_preoperatorio; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.checklist_preoperatorio (pre_id, pre_paciente, pre_ci, pre_cirugia, pre_fecha, pre_items) FROM stdin;
1	Vargas Ríos, Pedro	3245678	Apendicectomía	2026-06-11	[{"completado": true, "descripcion": "Ayuno mínimo 6 horas"}, {"completado": true, "descripcion": "Consentimiento informado firmado"}, {"completado": true, "descripcion": "Laboratorios preoperatorios"}, {"completado": false, "descripcion": "Electrocardiograma"}, {"completado": false, "descripcion": "Valoración anestesiológica"}, {"completado": false, "descripcion": "Premedicación administrada"}, {"completado": true, "descripcion": "Vía venosa permeable"}, {"completado": false, "descripcion": "Zona operatoria preparada"}]
2	Condori Apaza, Rosa	8901234	Cesárea	2026-06-12	[{"completado": false, "descripcion": "Ayuno mínimo 6 horas"}, {"completado": true, "descripcion": "Consentimiento informado firmado"}, {"completado": true, "descripcion": "Laboratorios preoperatorios"}, {"completado": true, "descripcion": "Grupo sanguíneo y factor Rh"}, {"completado": true, "descripcion": "Valoración anestesiológica"}, {"completado": false, "descripcion": "Vía venosa permeable"}, {"completado": true, "descripcion": "Monitoreo fetal"}]
\.


--
-- TOC entry 6096 (class 0 OID 17353)
-- Dependencies: 348
-- Data for Name: configuracion_interoperabilidad; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.configuracion_interoperabilidad (cfi_id, cfi_hl7_habilitado, cfi_hl7_host, cfi_hl7_puerto, cfi_hl7_timeout_ms, cfi_actualizado_en, cfi_actualizado_por, cfi_dicom_ae_title_local, cfi_dicom_habilitado) FROM stdin;
\.


--
-- TOC entry 6092 (class 0 OID 17280)
-- Dependencies: 344
-- Data for Name: consentimientos_acceso; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.consentimientos_acceso (cac_id, cac_otorgado_por, cac_alcance, cac_expiracion, cac_estado, cac_creado_en, cac_persona_id) FROM stdin;
\.


--
-- TOC entry 6118 (class 0 OID 17482)
-- Dependencies: 370
-- Data for Name: consentimientos_procedimiento; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.consentimientos_procedimiento (cop_id, cop_ci, cop_paciente, cop_origen_tipo, cop_origen_id, cop_procedimiento_descripcion, cop_riesgos_explicados, cop_medico_id, cop_ci_confirmacion, cop_estado, cop_fecha_otorgado, cop_creado_en, cop_persona_id) FROM stdin;
\.


--
-- TOC entry 6106 (class 0 OID 17417)
-- Dependencies: 358
-- Data for Name: consultas_odontologicas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.consultas_odontologicas (cod_id, cod_ci, cod_paciente, cod_odontologo_id, cod_fecha, cod_motivo, cod_diagnostico, cod_procedimientos_realizados, cod_odontograma, cod_estado, cod_persona_id, cod_nota_consulta_id, cod_reserva_id) FROM stdin;
\.


--
-- TOC entry 5980 (class 0 OID 16489)
-- Dependencies: 232
-- Data for Name: consultorios; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.consultorios (cns_id, cns_nombre, cns_establecimiento_id, cns_especialidad_id, cns_piso, cns_numero, cns_activo) FROM stdin;
1	Consultorio 101	1	4	1	101	t
2	Consultorio 102	1	2	1	102	t
3	Consultorio 201	1	1	2	201	t
4	Consultorio 202	1	5	2	202	t
5	Consultorio 301	2	3	3	301	t
6	Consultorio Odontología	1	15	1	106	t
\.


--
-- TOC entry 6166 (class 0 OID 18052)
-- Dependencies: 418
-- Data for Name: convenios_pago; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.convenios_pago (cvp_id, cvp_empresa_id, cvp_numero_convenio, cvp_fecha_suscripcion, cvp_monto_total, cvp_cuota_inicial, cvp_saldo_insoluto, cvp_numero_cuotas, cvp_tasa_interes_mensual, cvp_estado, cvp_cuotas_incumplidas, cvp_aportes_corrientes_al_dia, cvp_observaciones, cvp_usuario_id, cvp_creado_en, cvp_actualizado_en) FROM stdin;
\.


--
-- TOC entry 6168 (class 0 OID 18066)
-- Dependencies: 420
-- Data for Name: cuotas_convenio; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.cuotas_convenio (cuc_id, cuc_convenio_id, cuc_numero_cuota, cuc_fecha_vencimiento, cuc_saldo_inicial_cuota, cuc_interes_cuota, cuc_capital_cuota, cuc_total_cuota, cuc_estado, cuc_fecha_pago, cuc_monto_pagado, cuc_observaciones) FROM stdin;
\.


--
-- TOC entry 6152 (class 0 OID 17973)
-- Dependencies: 404
-- Data for Name: detalles_aporte; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.detalles_aporte (dap_id, dap_planilla_id, dap_ci_trabajador, dap_nombre_trabajador, dap_total_ganado, dap_haber_basico, dap_smn_vigente, dap_es_planilla_diferencia, dap_base_calculo, dap_porcentaje_aporte, dap_monto_aporte, dap_cargo, dap_observacion) FROM stdin;
1	1	5493210 LP	JUAN CARLOS PEREZ MAMANI	2500.00	2500.00	3300.00	t	800.00	10.00	80.00	AUXILIAR DE ALMACEN	\N
2	1	6821430 CB	MARIA ELENA ROCHA FLORES	4500.00	4500.00	3300.00	f	4500.00	10.00	450.00	ANALISTA CONTABLE	\N
3	1	4729104 SC	ROBERTO GOMEZ QUISPE	7200.00	7200.00	3300.00	f	7200.00	10.00	720.00	JEFE DE OPERACIONES	\N
4	5	Nº IDENTIFICADOR DEL EMPLEADOR ANTE EL MINISTERIO DE TRABAJO	Nº IDENTIFICADOR DEL EMPLEADOR ANTE EL MINISTERIO DE TRABAJO	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
5	5	PLANILLA DE SUELDOS Y SALARIOS	PLANILLA DE SUELDOS Y SALARIOS	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
6	5	(En Bolivianos)	(En Bolivianos)	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
7	5	Nº	Nº	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
8	5	1	1	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
9	5	2	2	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
10	5	3	3	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
11	5	4	4	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
12	5	5	5	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
13	5	6	6	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
14	5	7	7	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
15	5	8	8	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
16	5	9	9	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
17	5	10	10	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
18	5	11	11	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
19	5	12	12	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
20	5	13	13	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
21	5	14	14	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
22	5	15	15	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
23	5	16	16	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
24	5	17	17	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
25	5	18	18	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
26	5	19	19	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
27	5	20	20	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
28	5	TOTALES	TOTALES	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
29	5	Personas con discapacidad	Personas con discapacidad	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
30	5	N°	N°	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
31	5	1	1	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
32	5	2	2	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
33	5	3	3	0.00	0.00	3300.00	t	3300.00	10.00	330.00	Empleado	\N
34	10	4829102 LP	MAMANI CHOQUE JUAN CARLOS	9300.00	7500.00	3300.00	f	9300.00	10.00	930.00	JEFE DE OPERACIONES	Sexo: V | Días: 30 | Ingreso: 02/01/2015
35	10	6124589 SC	QUISPE FLORES MARIA ELENA	6224.20	5200.00	3300.00	f	6224.20	10.00	622.42	CONTADORA GENERAL	Sexo: M | Días: 30 | Ingreso: 15/03/2019
36	10	3491823 CB	TORREZ VARGAS CARLOS ALBERTO	4618.00	3800.00	3300.00	f	4618.00	10.00	461.80	TECNICO DE MANTENIMIENTO	Sexo: V | Días: 30 | Ingreso: 10/06/2018
37	10	7821940 OR	CONDORI ROJAS LUCIA	2500.00	2500.00	3300.00	t	800.00	10.00	80.00	AUXILIAR DE LIMPIEZA	Sexo: M | Días: 30 | Ingreso: 01/02/2023
38	11	4829102 LP	MAMANI CHOQUE JUAN CARLOS	9300.00	7500.00	3300.00	f	9300.00	10.00	930.00	JEFE DE OPERACIONES	Sexo: V | Días: 30 | Ingreso: 02/01/2015
39	11	6124589 SC	QUISPE FLORES MARIA ELENA	6224.20	5200.00	3300.00	f	6224.20	10.00	622.42	CONTADORA GENERAL	Sexo: M | Días: 30 | Ingreso: 15/03/2019
40	11	3491823 CB	TORREZ VARGAS CARLOS ALBERTO	4618.00	3800.00	3300.00	f	4618.00	10.00	461.80	TECNICO DE MANTENIMIENTO	Sexo: V | Días: 30 | Ingreso: 10/06/2018
41	11	7821940 OR	CONDORI ROJAS LUCIA	2500.00	2500.00	3300.00	t	800.00	10.00	80.00	AUXILIAR DE LIMPIEZA	Sexo: M | Días: 30 | Ingreso: 01/02/2023
42	27	4829102 LP	MAMANI CHOQUE JUAN CARLOS	9300.00	7500.00	3300.00	f	9300.00	10.00	930.00	JEFE DE OPERACIONES	Sexo: V | Días: 30 | Ingreso: 02/01/2015
43	27	6124589 SC	QUISPE FLORES MARIA ELENA	6224.20	5200.00	3300.00	f	6224.20	10.00	622.42	CONTADORA GENERAL	Sexo: M | Días: 30 | Ingreso: 15/03/2019
44	27	3491823 CB	TORREZ VARGAS CARLOS ALBERTO	4618.00	3800.00	3300.00	f	4618.00	10.00	461.80	TECNICO DE MANTENIMIENTO	Sexo: V | Días: 30 | Ingreso: 10/06/2018
45	27	7821940 OR	CONDORI ROJAS LUCIA	2500.00	2500.00	3300.00	t	800.00	10.00	80.00	AUXILIAR DE LIMPIEZA	Sexo: M | Días: 30 | Ingreso: 01/02/2023
50	37	4829102 LP	MAMANI CHOQUE JUAN CARLOS	9300.00	7500.00	3300.00	f	9300.00	10.00	930.00	JEFE DE OPERACIONES	Sexo: V | Días: 30 | Ingreso: 02/01/2015
51	37	6124589 SC	QUISPE FLORES MARIA ELENA	6224.20	5200.00	3300.00	f	6224.20	10.00	622.42	CONTADORA GENERAL	Sexo: M | Días: 30 | Ingreso: 15/03/2019
52	37	3491823 CB	TORREZ VARGAS CARLOS ALBERTO	4618.00	3800.00	3300.00	f	4618.00	10.00	461.80	TECNICO DE MANTENIMIENTO	Sexo: V | Días: 30 | Ingreso: 10/06/2018
53	37	7821940 OR	CONDORI ROJAS LUCIA	2500.00	2500.00	3300.00	t	800.00	10.00	80.00	AUXILIAR DE LIMPIEZA	Sexo: M | Días: 30 | Ingreso: 01/02/2023
54	36	4829102 LP	MAMANI CHOQUE JUAN CARLOS	9300.00	7500.00	3300.00	f	9300.00	10.00	930.00	JEFE DE OPERACIONES	Días: 30 | Sexo: V | Ingreso: 01/02/2022
55	36	6124589 SC	QUISPE FLORES MARIA ELENA	6224.20	5200.00	3300.00	f	6224.20	10.00	622.42	CONTADORA GENERAL	Días: 30 | Sexo: V | Ingreso: 01/02/2022
56	36	3491823 CB	TORREZ VARGAS CARLOS ALBERTO	4618.00	3800.00	3300.00	f	4618.00	10.00	461.80	TECNICO DE MANTENIMIENTO	Días: 30 | Sexo: V | Ingreso: 01/02/2022
57	36	7821940 OR	CONDORI ROJAS LUCIA	2625.00	2500.00	3300.00	t	675.00	10.00	330.00	AUXILIAR DE LIMPIEZA	Días: 30 | Sexo: V | Ingreso: 01/02/2022 | Aplica Art. 7 (< SMN)
58	38	4829102 LP	MAMANI CHOQUE JUAN CARLOS	9300.00	7500.00	3300.00	f	9300.00	10.00	930.00	JEFE DE OPERACIONES	Sexo: V | Días: 30 | Ingreso: 02/01/2015
59	38	6124589 SC	QUISPE FLORES MARIA ELENA	6224.20	5200.00	3300.00	f	6224.20	10.00	622.42	CONTADORA GENERAL	Sexo: M | Días: 30 | Ingreso: 15/03/2019
60	38	3491823 CB	TORREZ VARGAS CARLOS ALBERTO	4618.00	3800.00	3300.00	f	4618.00	10.00	461.80	TECNICO DE MANTENIMIENTO	Sexo: V | Días: 30 | Ingreso: 10/06/2018
61	38	7821940 OR	CONDORI ROJAS LUCIA	2500.00	2500.00	3300.00	t	800.00	10.00	80.00	AUXILIAR DE LIMPIEZA	Sexo: M | Días: 30 | Ingreso: 01/02/2023
\.


--
-- TOC entry 6146 (class 0 OID 17901)
-- Dependencies: 398
-- Data for Name: detalles_planilla_cotizacion; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.detalles_planilla_cotizacion (dpc_id, dpc_planilla_id, dpc_tipo_asegurado, dpc_cantidad_titulares, dpc_cantidad_beneficiarios, dpc_monto_titulares, dpc_monto_beneficiarios) FROM stdin;
1	1	TRABAJADOR	42	61	52400.00	18300.50
2	1	RENTISTA	6	4	5200.00	1150.00
3	2	TRABAJADOR	44	63	54800.00	19120.75
4	2	RENTISTA	6	4	5200.00	1150.00
5	3	TRABAJADOR	21	29	24150.00	8700.25
6	3	OTROS	2	1	1800.00	320.00
7	4	TRABAJADOR	9	11	11700.00	3410.00
\.


--
-- TOC entry 5986 (class 0 OID 16519)
-- Dependencies: 238
-- Data for Name: diagnosticos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.diagnosticos (dgn_id, dgn_codigo_cie10, dgn_nombre, dgn_categoria, dgn_activo) FROM stdin;
1	I10	Hipertensión esencial (primaria)	Enfermedades del sistema circulatorio	t
2	E11	Diabetes mellitus tipo 2	Enfermedades endocrinas	t
3	J06	Infección aguda de las vías respiratorias superiores	Enfermedades respiratorias	t
4	K29	Gastritis y duodenitis	Enfermedades digestivas	t
5	M54	Dorsalgia	Enfermedades musculoesqueléticas	t
6	J45	Asma	Enfermedades respiratorias	t
7	N39	Infección de vías urinarias	Enfermedades genitourinarias	t
8	A09	Gastroenteritis	Enfermedades infecciosas	t
\.


--
-- TOC entry 6130 (class 0 OID 17631)
-- Dependencies: 382
-- Data for Name: documentos_respaldo; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.documentos_respaldo (dcr_id, dcr_persona_id, dcr_tipo_documento, dcr_numero_documento, dcr_fecha_emision, dcr_entidad_emisora, dcr_estado_validacion, dcr_observacion, dcr_usuario_registro, dcr_fecha_registro, dcr_baja_id) FROM stdin;
1	4	CERTIFICADO_MATRIMONIO	MAT-2019-004512	2019-02-20	SERECI La Paz	VALIDADO	\N	1	2026-10-21 03:49:34.57	\N
2	5	CERTIFICADO_NACIMIENTO	NAC-2010-118822	2010-10-04	SERECI La Paz	VALIDADO	\N	1	2026-10-21 03:49:34.576	\N
3	6	CERTIFICADO_NACIMIENTO	NAC-2015-337401	2015-03-02	SERECI Cochabamba	VALIDADO	\N	1	2026-10-21 03:49:34.579	\N
\.


--
-- TOC entry 6108 (class 0 OID 17429)
-- Dependencies: 360
-- Data for Name: donantes_sangre; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.donantes_sangre (dsg_id, dsg_ci, dsg_nombre, dsg_tipo_sangre, dsg_telefono, dsg_fecha_ultima_donacion, dsg_apto) FROM stdin;
\.


--
-- TOC entry 5992 (class 0 OID 16549)
-- Dependencies: 244
-- Data for Name: empresas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.empresas (mpr_id, mpr_razon_social, mpr_nit, mpr_direccion, mpr_telefono, mpr_sector, mpr_estado, mpr_fecha_afiliacion, mpr_tipo_empleador, mpr_fecha_emision_licencia, mpr_nro_resolucion_asuss, mpr_representante_legal) FROM stdin;
1	Empresa Minera Nacional S.A.	1023456789	Av. Camacho 1234, La Paz	22112233	MINERIA	activo	2015-02-01 00:00:00	PRIVADO	\N	\N	\N
2	Industrias Textiles Bolivia S.R.L.	2034567890	Av. Blanco Galindo km 4, Cochabamba	44223344	MANUFACTURA	activo	2017-08-15 00:00:00	PRIVADO	\N	\N	\N
3	Agropecuaria Oriental S.A.	3045678901	Av. Cañoto 890, Santa Cruz	33441122	AGROPECUARIO	activo	2018-11-30 00:00:00	PRIVADO	\N	\N	\N
4	ABC Software SRL	4056789012	Calle 1-A No. 10	S/N	SERVICIOS	activo	2021-04-05 00:00:00	PRIVADO	\N	\N	\N
\.


--
-- TOC entry 6114 (class 0 OID 17461)
-- Dependencies: 366
-- Data for Name: enfermedades_notificables; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.enfermedades_notificables (enn_id, enn_codigo_cie10, enn_nombre, enn_tipo_notificacion, enn_activo) FROM stdin;
\.


--
-- TOC entry 5984 (class 0 OID 16509)
-- Dependencies: 236
-- Data for Name: enfermeras; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.enfermeras (enf_id, enf_ci, enf_nombre, enf_apellido_paterno, enf_apellido_materno, enf_registro_profesional, enf_area, enf_establecimiento_id, enf_telefono, enf_email, enf_usuario_id, enf_estado) FROM stdin;
1	7890123	Ana María	Flores	Salinas	RE-10001	Consulta Externa	1	76789012	aflores@integra.gob.bo	3	activo
2	8901234	Patricia	Condori	Quispe	RE-10002	Emergencias	1	77890123	pcondori@integra.gob.bo	\N	activo
3	9012345	Carmen Rosa	Vargas	Torres	RE-10003	Internación	1	78901234	cvargas@integra.gob.bo	\N	activo
4	1234567	Rosa Elena	Mamani	Choque	RE-10004	UTI	1	79012345	rmamani@integra.gob.bo	\N	activo
5	2345679	Silvia	Apaza	Limachi	RE-10005	Quirúrgico	2	70123456	sapaza@integra.gob.bo	\N	inactivo
\.


--
-- TOC entry 6020 (class 0 OID 16866)
-- Dependencies: 272
-- Data for Name: equipos_imagen; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.equipos_imagen (eqp_id, eqp_nombre, eqp_tipo, eqp_marca, eqp_modelo, eqp_sala, eqp_estado) FROM stdin;
1	Equipo de Rayos X Digital	radiografia	Siemens	MULTIX Select DR	Sala Rx-1	operativo
2	Ultrasonido General	ecografia	Mindray	DC-60 Pro	Sala Eco-1	operativo
3	Ultrasonido Obstétrico	ecografia	GE	Voluson E10	Sala Eco-2	operativo
4	Tomógrafo Computarizado 64 Cortes	tomografia	Philips	Brilliance CT 64-Ch	Sala TAC	operativo
5	Resonancia Magnética 1.5T	resonancia	GE	SIGNA Creator 1.5T	Sala RMN	mantenimiento
6	Mamógrafo Digital	mamografia	Hologic	Selenia Dimensions	Sala Mamo	operativo
7	Fluoroscopio	fluoroscopia	Shimadzu	RADspeed Pro	Sala Rx-2	fuera_servicio
\.


--
-- TOC entry 6022 (class 0 OID 16876)
-- Dependencies: 274
-- Data for Name: equipos_lab; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.equipos_lab (eql_id, eql_codigo, eql_nombre, eql_marca, eql_modelo, eql_serie, eql_categoria, eql_ubicacion, eql_fecha_adquisicion, eql_fecha_ultimo_mantenimiento, eql_fecha_proximo_mantenimiento, eql_estado) FROM stdin;
1	LAB-EQ-001	Analizador Hematológico	Sysmex	XN-1000	SN20240101	hematologia	Área Hematología	2022-03-15	2024-01-10	2024-07-10	operativo
2	LAB-EQ-002	Analizador Bioquímico	Roche	Cobas c311	SN20230825	bioquimica	Área Bioquímica	2023-08-20	2024-02-05	2024-08-05	operativo
3	LAB-EQ-003	Microscopio Binocular	Olympus	CX23	SN20210610	microbiologia	Área Microbiología	2021-06-10	2023-12-01	2024-06-01	mantenimiento
4	LAB-EQ-004	Centrífuga de Mesa	Hettich	EBA 21	SN20200305	general	Área de Procesamiento	2020-03-05	2024-01-20	2024-07-20	operativo
5	LAB-EQ-005	Analizador de Orina	DIRUI	H-800	SN20221115	uroanalis	Área Uroanálisis	2022-11-15	2024-02-20	2024-08-20	operativo
6	LAB-EQ-006	Termociclador PCR	Bio-Rad	T100	SN20230401	biologia_molecular	Área Biología Molecular	2023-04-01	2024-03-01	2024-09-01	operativo
7	LAB-EQ-007	Balanza Analítica	Mettler Toledo	ME204	SN20190720	general	Área de Reactivos	2019-07-20	2023-11-15	2024-05-15	fuera_servicio
8	LAB-EQ-008	Autoclave de Laboratorio	Tuttnauer	2540E	SN20210930	esterilizacion	Área de Esterilización	2021-09-30	2024-01-05	2024-07-05	operativo
\.


--
-- TOC entry 6028 (class 0 OID 16913)
-- Dependencies: 280
-- Data for Name: equipos_uti; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.equipos_uti (equ_id, equ_nombre, equ_tipo, equ_marca, equ_cama, equ_estado, equ_cantidad, equ_numero_serie, equ_eliminado) FROM stdin;
1	Ventilador mecánico adulto	Ventilación	Dräger Evita V300	UTI-03	en_uso	1	DRG-EV300-0417	f
2	Ventilador mecánico adulto	Ventilación	Hamilton C6	\N	operativo	1	HAM-C6-1029	f
3	Ventilador neonatal	Ventilación	SLE5000	NEO-01	en_uso	1	SLE-5000-2288	f
4	Monitor multiparamétrico	Monitoreo	Philips IntelliVue MX700	UTI-01	en_uso	1	PHI-MX700-5541	f
5	Monitor multiparamétrico	Monitoreo	Nihon Kohden BSM-6301	UTI-03	en_uso	1	NKD-6301-3312	f
6	Bomba de infusión	Infusión	B.Braun Infusomat	UTI-01	en_uso	2	BBR-INF-7701	f
7	Bomba de infusión	Infusión	B.Braun Infusomat	\N	operativo	3	BBR-INF-7702	f
8	Desfibrilador bifásico	Emergencia	Zoll R Series	\N	operativo	1	ZOL-RSER-9081	f
9	Incubadora neonatal	Neonatal	Dräger Caleo	NEO-01	en_uso	1	DRG-CALEO-6650	f
10	Carro de paro	Emergencia	Skytron	\N	operativo	1	SKY-CARRO-4423	f
\.


--
-- TOC entry 5978 (class 0 OID 16479)
-- Dependencies: 230
-- Data for Name: especialidades; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.especialidades (spc_id, spc_nombre, spc_descripcion, spc_duracion_consulta, spc_fichas_virtuales, spc_fichas_presenciales, spc_activa, spc_codigo) FROM stdin;
1	Medicina General	Atención médica general	15	10	20	t	MG
2	Pediatría	Atención médica pediátrica	20	8	15	t	PED
3	Ginecología	Salud reproductiva femenina	25	6	12	t	GIN
4	Cardiología	Enfermedades cardiovasculares	30	5	10	t	CAR
5	Neurología	Enfermedades del sistema nervioso	40	4	8	t	NEU
6	Traumatología	Lesiones del sistema músculo-esquelético	25	5	10	t	TRA
7	Oftalmología	Enfermedades oculares	20	6	10	t	OFT
8	Dermatología	Enfermedades de la piel	20	5	10	t	DER
9	Endocrinología	Trastornos hormonales y metabólicos	30	4	8	t	END
10	Nefrología	Enfermedades renales	30	3	7	t	NEF
11	Oncología	Diagnóstico y tratamiento del cáncer	40	4	6	t	ONC
12	Cirugía General	Procedimientos quirúrgicos generales	30	3	8	t	CIR
13	Medicina Familiar	Atención integral familiar	20	8	15	t	MF
14	Obstetricia	Control prenatal y parto	25	6	12	t	OBS
15	Odontología	Atención odontológica y salud bucal	30	0	12	t	ODO
\.


--
-- TOC entry 5976 (class 0 OID 16469)
-- Dependencies: 228
-- Data for Name: establecimientos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.establecimientos (stb_id, stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion, stb_telefono, stb_nivel, stb_ente_gestor, stb_estado, stb_admin_usuario_id) FROM stdin;
1	Hospital Central CNS La Paz	hospital	La Paz	La Paz	Av. Brasil 239	22421919	tercer nivel	CNS	activo	\N
2	Policlínico CNS Sopocachi	policlinico	La Paz	La Paz	Av. 6 de Agosto 2874	22412050	segundo nivel	CNS	activo	\N
3	Hospital Obrero Cochabamba	hospital	Cochabamba	Cochabamba	Av. Aniceto Arce 0-1	44221234	tercer nivel	CNS	activo	\N
4	Clínica CNS Santa Cruz	clinica	Santa Cruz	Santa Cruz de la Sierra	Av. Cristo Redentor 1234	33451122	segundo nivel	CNS	activo	\N
5	Clínica CNS Sucre	clinica	Chuquisaca	Sucre	Calle España 456	64453322	segundo nivel	CNS	activo	\N
\.


--
-- TOC entry 6090 (class 0 OID 17270)
-- Dependencies: 342
-- Data for Name: estudios_dicom; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.estudios_dicom (edc_id, edc_solicitud_imagen_id, edc_study_instance_uid, edc_accession_number, edc_modality, edc_patient_id, edc_study_date, edc_study_description, edc_creado_en) FROM stdin;
\.


--
-- TOC entry 6024 (class 0 OID 16886)
-- Dependencies: 276
-- Data for Name: estudios_lab; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.estudios_lab (est_id, est_codigo, est_nombre, est_categoria, est_muestra, est_tiempo_horas, est_activo) FROM stdin;
1	HMG	Hemograma completo	Hematología	sangre	2	t
2	GLU	Glucosa en ayunas	Bioquímica	sangre	1	t
3	GLU2	Glucosa postprandial	Bioquímica	sangre	1	t
4	HBA1	Hemoglobina glicosilada HbA1c	Bioquímica	sangre	4	t
5	UREA	Urea	Función renal	sangre	2	t
6	CREA	Creatinina	Función renal	sangre	2	t
7	TGO	Transaminasa GOT/AST	Función hepática	sangre	3	t
8	TGP	Transaminasa GPT/ALT	Función hepática	sangre	3	t
9	COL	Colesterol total	Lípidos	sangre	2	t
10	TGL	Triglicéridos	Lípidos	sangre	2	t
11	EGO	Examen general de orina	Uroanálisis	orina	1	t
12	UCX	Urocultivo	Microbiología	orina	48	t
13	HCX	Hemocultivo	Microbiología	sangre	72	t
14	PCR	Proteína C reactiva	Inmunología	sangre	2	t
15	TSH	TSH (hormona estimulante tiroides)	Endocrinología	sangre	4	t
\.


--
-- TOC entry 6070 (class 0 OID 17130)
-- Dependencies: 322
-- Data for Name: eventos_auditoria; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.eventos_auditoria (aud_id, aud_fecha, aud_hora, aud_usuario, aud_tipo, aud_modulo, aud_descripcion, aud_resultado) FROM stdin;
1	2026-06-11	08:00	admin	acceso	Seguridad	Inicio de sesión exitoso	exitoso
2	2026-06-11	08:35	cmendoza	modificacion	Historia Clínica	Actualización de diagnóstico HC-000001	exitoso
3	2026-06-11	09:10	desconocido	acceso	Login	Intento de acceso con credenciales inválidas	fallido
4	2026-06-11	09:45	rvargas	exportacion	Farmacia	Exportación de inventario a Excel	exitoso
5	2026-06-11	10:20	admin	modificacion	Seguridad	Restablecimiento de contraseña: aflores	exitoso
6	2026-06-10	16:00	asuss	exportacion	ASUSS	Descarga reporte mensual Junio 2026	exitoso
7	2026-06-10	23:45	sistema	error	Laboratorio	Error en sincronización de resultados batch	fallido
\.


--
-- TOC entry 6100 (class 0 OID 17386)
-- Dependencies: 352
-- Data for Name: eventos_dicom; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.eventos_dicom (evd_id, evd_study_instance_uid, evd_sop_instance_uid, evd_estado, evd_emparejado, evd_motivo, evd_creado_en) FROM stdin;
\.


--
-- TOC entry 6066 (class 0 OID 17110)
-- Dependencies: 318
-- Data for Name: eventos_trazabilidad; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.eventos_trazabilidad (trz_id, trz_fecha, trz_hora, trz_usuario, trz_tipo, trz_accion, trz_modulo, trz_detalle, trz_ip) FROM stdin;
1	2026-06-11	08:15	cmendoza	acceso	LECTURA	Historia Clínica	Visualización HC-000001 — Mamani Quispe	192.168.1.10
2	2026-06-11	08:30	cmendoza	modificacion	ESCRITURA	Consulta Externa	Registro de consulta — Diagnóstico I10	192.168.1.10
3	2026-06-11	09:00	aflores	modificacion	ESCRITURA	Signos Vitales	Registro signos HC-000002 — Flores Salinas	192.168.1.15
4	2026-06-11	09:45	rvargas	acceso	LECTURA	Prescripción	Consulta prescripción RX-2026-0023	192.168.1.20
5	2026-06-11	10:20	admin	modificacion	MODIFICACION	Seguridad	Cambio de contraseña usuario aflores	192.168.1.5
6	2026-06-10	14:30	cmendoza	modificacion	ESCRITURA	Internación	Evolución médica HC-000001 — Día 3	192.168.1.10
7	2026-06-10	15:00	asuss	exportacion	LECTURA	ASUSS	Descarga reporte mensual Junio 2026	10.0.0.50
8	2026-10-21	23:50	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
9	2026-10-21	00:47	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
10	2026-10-21	09:07	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
11	2026-10-21	16:17	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
12	2026-10-22	09:08	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
13	2026-10-22	10:14	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
14	2026-10-22	15:53	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
15	2026-10-22	16:02	Administrador Sistema	modificacion	POST /api/empresas/1/cotizaciones/planillas/importar	empresas	Modificación de datos	::1
16	2026-10-22	16:03	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
17	2026-10-22	16:14	Administrador Sistema	modificacion	POST /api/empresas/2/cotizaciones/planillas/importar	empresas	Modificación de datos	::1
18	2026-10-23	09:04	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
19	2026-10-23	09:07	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
20	2026-10-23	09:10	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
21	2026-10-23	09:10	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
22	2026-10-23	14:51	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
23	2026-10-23	14:51	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
24	2026-10-23	14:51	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
25	2026-10-23	16:29	Administrador Sistema	modificacion	POST /api/empresas/3/cotizaciones/planillas/importar	empresas	Modificación de datos	::1
26	2026-10-23	16:38	Administrador Sistema	modificacion	POST /api/empresas/4/cotizaciones/planillas/importar	empresas	Modificación de datos	::1
27	2026-10-23	16:49	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
28	2026-10-26	13:17	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
29	2026-10-26	13:18	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
30	2026-10-26	13:48	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
31	2026-10-26	13:48	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
32	2026-10-26	13:48	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
33	2026-10-26	14:08	Administrador Sistema	modificacion	POST /api/empresas/4/cotizaciones/planillas/importar	empresas	Modificación de datos	::1
34	2026-10-26	14:44	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
35	2026-10-26	14:54	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
36	2026-10-26	16:05	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
37	2026-10-26	16:05	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
38	2026-10-26	16:06	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
39	2026-10-26	16:06	anónimo	modificacion	POST /api/portal-empleador/auth	portal-empleador	Modificación de datos	::1
40	2026-10-26	16:09	anónimo	modificacion	POST /api/portal-empleador/empresas/1/pre-declarar-excel	portal-empleador	Modificación de datos	::1
41	2026-10-26	16:16	anónimo	modificacion	POST /api/portal-empleador/auth	portal-empleador	Modificación de datos	::1
42	2026-10-26	16:17	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
43	2026-10-26	16:20	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
44	2026-10-26	16:23	anónimo	modificacion	POST /api/portal-empleador/empresas/1/pre-declarar-excel	portal-empleador	Modificación de datos	::1
45	2026-10-26	16:25	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
46	2026-10-27	15:06	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
47	2026-10-27	15:06	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
48	2026-10-27	15:57	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
49	2026-10-27	15:59	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
50	2026-10-27	16:00	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
51	2026-10-27	16:01	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
52	2026-10-27	16:01	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
53	2026-10-27	16:29	anónimo	modificacion	POST /api/portal-empleador/auth	portal-empleador	Modificación de datos	::1
54	2026-10-29	08:59	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
55	2026-10-29	08:59	Administrador Sistema	modificacion	POST /api/validacion-identidad/persona/7	validacion-identidad	Modificación de datos	::1
56	2026-10-29	09:08	Administrador Sistema	modificacion	POST /api/validacion-identidad/persona/9	validacion-identidad	Modificación de datos	::1
57	2026-10-29	09:08	Administrador Sistema	modificacion	POST /api/validacion-identidad/persona/9	validacion-identidad	Modificación de datos	::1
58	2026-10-29	09:08	Administrador Sistema	modificacion	POST /api/validacion-identidad/persona/7	validacion-identidad	Modificación de datos	::1
59	2026-10-29	09:08	Administrador Sistema	modificacion	POST /api/validacion-identidad/persona/10	validacion-identidad	Modificación de datos	::1
60	2026-10-29	09:09	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
61	2026-10-29	11:30	anónimo	modificacion	POST /api/portal-empleador/empresas/1/declarar-en-linea	portal-empleador	Modificación de datos	::1
62	2026-10-29	11:32	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
63	2026-10-29	11:34	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
64	2026-10-29	11:34	anónimo	modificacion	POST /api/portal-empleador/auth	portal-empleador	Modificación de datos	::1
65	2026-10-29	11:51	Administrador Sistema	modificacion	POST /api/cotizaciones/calcular-aporte	cotizaciones	Modificación de datos	::1
66	2026-10-29	11:57	anónimo	modificacion	POST /api/portal-empleador/empresas/1/pre-declarar-excel	portal-empleador	Modificación de datos	::1
67	2026-10-29	12:24	Administrador Sistema	modificacion	POST /api/validacion-identidad/persona/7	validacion-identidad	Modificación de datos	::1
68	2026-10-29	13:49	anónimo	modificacion	POST /api/auth/login	auth	Modificación de datos	::1
\.


--
-- TOC entry 6040 (class 0 OID 16977)
-- Dependencies: 292
-- Data for Name: evoluciones_medicas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.evoluciones_medicas (vlc_id, vlc_paciente_id, vlc_fecha, vlc_hora, vlc_medico, vlc_subjetivo, vlc_objetivo, vlc_plan) FROM stdin;
1	1	2026-06-08	08:00	Dr. Mendoza	Paciente refiere mejora de disnea, persiste tos productiva.	FR 18 rpm, SpO2 95%, T° 37.8°C, PA 120/80.	Continuar antibioticoterapia. Control Rx tórax mañana.
2	1	2026-06-09	08:30	Dr. Mendoza	Paciente más tranquilo, tos disminuida.	FR 16 rpm, SpO2 97%, T° 37.2°C, PA 118/76.	Buena evolución. Considerar alta en 48h.
3	3	2026-06-07	09:00	Dra. Rojas	Paciente con glicemia 380 mg/dL al ingreso. Refiere poliuria y polidipsia.	Consciente, orientada. Mucosas secas. Glicemia capilar 320 mg/dL.	Hidratación IV, insulinoterapia. Control glicémico c/4h.
4	3	2026-06-08	08:00	Dra. Rojas	Paciente refiere mejoría. Diuresis conservada.	Glicemia capilar 185 mg/dL. TA 130/85.	Ajuste de dosis de insulina. Dieta diabética estricta. Valorar alta en 24h.
\.


--
-- TOC entry 6136 (class 0 OID 17782)
-- Dependencies: 388
-- Data for Name: fichas_ginecologicas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.fichas_ginecologicas (fgi_id, fgi_persona_id, fgi_reserva_id, fgi_nota_consulta_id, fgi_ci, fgi_paciente, fgi_fecha, fgi_menarquia_edad, fgi_fum, fgi_ciclo_duracion_dias, fgi_ciclo_frecuencia_dias, fgi_ciclo_regular, fgi_caracteristicas_sangrado, fgi_dismenorrea, fgi_menopausia, fgi_edad_menopausia, fgi_metodo_anticonceptivo, fgi_antecedentes_ginecologicos, fgi_antecedentes_its, fgi_inspeccion_genital, fgi_especuloscopia, fgi_cuello_uterino, fgi_flujo_vaginal, fgi_tacto_vaginal, fgi_utero_anexos, fgi_hallazgos, fgi_pap_fecha, fgi_pap_resultado, fgi_hpv_fecha, fgi_hpv_resultado, fgi_mamografia_fecha, fgi_mamografia_resultado, fgi_procedimientos) FROM stdin;
\.


--
-- TOC entry 6138 (class 0 OID 17792)
-- Dependencies: 390
-- Data for Name: fichas_obstetricas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.fichas_obstetricas (fob_id, fob_persona_id, fob_reserva_id, fob_nota_consulta_id, fob_ci, fob_paciente, fob_fecha, fob_gestaciones, fob_partos, fob_cesareas, fob_abortos, fob_hijos_vivos, fob_complicaciones_previas, fob_fum, fob_eg_semanas, fob_eg_dias, fob_fpp, fob_tipo_embarazo, fob_embarazo_riesgo, fob_motivo_riesgo, fob_numero_controles, fob_peso, fob_presion_arterial, fob_altura_uterina, fob_fcf, fob_movimientos_fetales, fob_presentacion_fetal, fob_edema, fob_sangrado, fob_contracciones, fob_signos_alarma, fob_grupo_rh, fob_laboratorios, fob_ecografia, fob_tamizajes) FROM stdin;
\.


--
-- TOC entry 6142 (class 0 OID 17812)
-- Dependencies: 394
-- Data for Name: fichas_oftalmologicas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.fichas_oftalmologicas (fof_id, fof_persona_id, fof_reserva_id, fof_nota_consulta_id, fof_ci, fof_paciente, fof_fecha, fof_av_sc_od, fof_av_sc_oi, fof_av_cc_od, fof_av_cc_oi, fof_esfera_od, fof_cilindro_od, fof_eje_od, fof_adicion_od, fof_esfera_oi, fof_cilindro_oi, fof_eje_oi, fof_adicion_oi, fof_distancia_pupilar, fof_examen_od, fof_examen_oi, fof_pio_od, fof_pio_oi, fof_pio_metodo, fof_movimientos_oculares, fof_alineacion, fof_diplopia, fof_campos_visuales, fof_diagnostico_lateralidad, fof_diagnostico_detalle) FROM stdin;
\.


--
-- TOC entry 6140 (class 0 OID 17802)
-- Dependencies: 392
-- Data for Name: fichas_pediatricas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.fichas_pediatricas (fpe_id, fpe_persona_id, fpe_reserva_id, fpe_nota_consulta_id, fpe_ci, fpe_paciente, fpe_fecha, fpe_desarrollo_motor, fpe_desarrollo_lenguaje, fpe_desarrollo_social, fpe_desarrollo_cognitivo, fpe_hitos_alcanzados, fpe_lactancia, fpe_alimentacion_complementaria, fpe_alimentacion_actual, fpe_evaluacion_nutricional, fpe_prematuridad, fpe_semanas_gestacion_nacer, fpe_peso_nacer, fpe_complicaciones_neonatales, fpe_hospitalizaciones, fpe_responsable_nombre, fpe_responsable_parentesco) FROM stdin;
\.


--
-- TOC entry 6082 (class 0 OID 17191)
-- Dependencies: 334
-- Data for Name: hl7_mensajes; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.hl7_mensajes (hl7_id, hl7_tipo, hl7_entidad_tipo, hl7_entidad_id, hl7_contenido, hl7_creado_en, hl7_enviado_en, hl7_estado, hl7_intentos, hl7_ultimo_error) FROM stdin;
\.


--
-- TOC entry 6068 (class 0 OID 17121)
-- Dependencies: 320
-- Data for Name: indicadores_asuss; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.indicadores_asuss (ind_id, ind_nombre, ind_valor, ind_meta, ind_unidad, ind_tendencia, ind_categoria, ind_descripcion, ind_cumple) FROM stdin;
1	Consultas externas / día	287	300	consultas	up	Producción	Promedio diario del mes en curso	f
2	Tasa de ocupación hospitalaria	78	85	%	stable	Internación	Porcentaje de camas ocupadas	f
3	Estancia media	4.2	5	días	down	Internación	Promedio de días de internación	t
4	Tasa de cirugías electivas	92	90	%	up	Quirúrgico	Cirugías realizadas vs programadas	t
5	Prescripciones dispensadas	1840	1800	recetas	up	Farmacia	Total del mes en curso	t
6	Tiempo promedio de espera	38	30	minutos	down	Calidad	Espera en consulta externa	f
7	Índice de satisfacción	87	85	%	up	Calidad	Encuestas de satisfacción	t
8	Estudios de lab. entregados a tiempo	94	95	%	stable	Laboratorio	Resultados entregados en tiempo estándar	f
\.


--
-- TOC entry 6164 (class 0 OID 18041)
-- Dependencies: 416
-- Data for Name: informes_coactivos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.informes_coactivos (ipc_id, ipc_empresa_id, ipc_nota_cargo_id, ipc_numero_informe, ipc_fecha_emision, ipc_monto_coactivo, ipc_estado_proceso, ipc_detalle_periodos, ipc_observaciones, ipc_abogado_id, ipc_usuario_id, ipc_creado_en, ipc_actualizado_en) FROM stdin;
\.


--
-- TOC entry 6064 (class 0 OID 17100)
-- Dependencies: 316
-- Data for Name: informes_imagen; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.informes_imagen (inf_id, inf_paciente, inf_ci, inf_estudio, inf_fecha, inf_radiologo, inf_hallazgos, inf_conclusion, inf_estado, inf_solicitud_id) FROM stdin;
1	Quispe Lima, Pedro	5901234	RMN de columna lumbar	2026-06-10	Dr. Ramírez	Se observa protrusión discal L4-L5 con leve compresión radicular. Sin signos de fractura. Médula espinal de morfología normal.	Hernia discal L4-L5 leve. Correlacionar con clínica.	firmado	\N
2	Vargas Pinto, Carmen	3245678	Radiografía de tórax	2026-06-09	Dr. Ramírez	Índice cardiotorácico dentro de límites normales. Hilios pulmonares de aspecto normal. Sin infiltrados ni consolidaciones.	Radiografía de tórax sin alteraciones significativas.	firmado	\N
\.


--
-- TOC entry 6008 (class 0 OID 16694)
-- Dependencies: 260
-- Data for Name: ingresos_cabecera; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ingresos_cabecera (igc_id, igc_codigo, igc_almacen_id, igc_tipo, igc_fecha, igc_proveedor, igc_observaciones, igc_estado) FROM stdin;
1	ING-2026-001	1	compra	2026-01-15	Droguería Nacional S.R.L.	Compra mensual de medicamentos esenciales	confirmado
2	ING-2026-002	2	traspaso	2026-02-03	Almacén Central	Traspaso desde central a quirófano	confirmado
3	ING-2026-003	3	compra	2026-03-10	Farmacéutica del Sur Ltda.	Reposición de stock UTI	pendiente
4	ING-2026-004	1	devolucion	2026-04-05	Servicio de Internación	Devolución de medicamentos no utilizados	pendiente
\.


--
-- TOC entry 6010 (class 0 OID 16706)
-- Dependencies: 262
-- Data for Name: ingresos_detalle; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ingresos_detalle (igd_id, igd_cabecera_id, igd_medicamento_id, igd_cantidad, igd_lote, igd_fecha_vencimiento) FROM stdin;
1	1	1	500	LC2026-001	2028-01-10
2	1	2	200	LC2026-002	2027-06-15
3	1	3	100	LC2026-003	2027-12-01
4	2	4	50	LC2026-001	2028-01-10
5	2	5	30	LC2026-004	2027-09-20
6	3	1	150	LC2026-005	2028-03-10
7	3	6	80	LC2026-006	2027-11-05
8	4	2	25	LC2025-088	2027-04-15
9	4	3	10	LC2025-091	2027-01-20
\.


--
-- TOC entry 6098 (class 0 OID 17365)
-- Dependencies: 350
-- Data for Name: instancias_dicom; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.instancias_dicom (ind_id, ind_estudio_dicom_id, ind_series_instance_uid, ind_sop_instance_uid, ind_ruta_archivo, ind_tamanio_bytes, ind_creado_en) FROM stdin;
\.


--
-- TOC entry 5998 (class 0 OID 16640)
-- Dependencies: 250
-- Data for Name: interconsultas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.interconsultas (itc_id, itc_paciente_id, itc_paciente_nombre, itc_medico_solicitante, itc_especialidad_id, itc_motivo, itc_urgente, itc_estado, itc_fecha_solicitud, itc_fecha_respuesta, itc_respuesta, itc_reserva_id, itc_medico_id) FROM stdin;
1	1	Mamani Quispe, Juan	Dr. Mendoza	4	Evaluación por dolor torácico atípico	t	pendiente	2026-06-10	\N	\N	\N	\N
2	2	Flores Lima, Carmen	Dra. Rojas	5	Cefalea recurrente sin respuesta a tratamiento	f	resuelta	2026-06-08	2026-06-09	Se descarta causa estructural. TAC craneal normal. Manejo con amitriptilina 10mg nocturno y control en 4 semanas.	\N	\N
3	3	Condori Apaza, Luis	Dr. Alvarado	6	Fractura de tobillo — evaluación quirúrgica	f	aceptada	2026-06-11	2026-06-11	\N	\N	\N
\.


--
-- TOC entry 6004 (class 0 OID 16672)
-- Dependencies: 256
-- Data for Name: inventarios; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.inventarios (nvn_id, nvn_medicamento_id, nvn_farmacia_id, nvn_existencia, nvn_stock_minimo, nvn_stock_maximo, nvn_lote, nvn_fecha_vencimiento, nvn_proveedor, nvn_actualizado_en) FROM stdin;
1	1	1	500	100	1000	LOT-2026-001	2027-12-31	BoliPharma S.A.	2026-06-01 12:00:00
2	2	1	350	50	500	LOT-2026-002	2027-06-30	MediBolivia S.R.L.	2026-06-01 12:00:00
3	3	1	80	100	400	LOT-2026-003	2027-03-31	BoliPharma S.A.	2026-06-01 12:00:00
4	4	1	600	200	800	LOT-2026-004	2028-01-31	FarmaAndes S.A.	2026-06-01 12:00:00
5	5	1	420	100	600	LOT-2026-005	2027-09-30	MediBolivia S.R.L.	2026-06-01 12:00:00
\.


--
-- TOC entry 6044 (class 0 OID 16996)
-- Dependencies: 296
-- Data for Name: kardex_pacientes; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.kardex_pacientes (kdx_id, kdx_nombre, kdx_cama, kdx_diagnostico, kdx_medicamentos) FROM stdin;
1	Mamani Quispe, Juan Carlos	101-B	Neumonía	[{"via": "IV", "dosis": "1g", "noche": true, "tarde": false, "manana": true, "historial": [{"hora": "08:00", "fecha": "2026-06-08", "detalle": "Indicación inicial: 1g IV, mañana y noche", "usuario": "Dr. Mendoza"}], "medicamento": "Amoxicilina-Clavulánico 1g IV", "observaciones": "Diluir en 100mL SF"}, {"via": "IV", "dosis": "1g", "noche": true, "tarde": true, "manana": true, "historial": [{"hora": "08:00", "fecha": "2026-06-08", "detalle": "Indicación inicial: 1g IV, cada turno", "usuario": "Dr. Mendoza"}], "medicamento": "Paracetamol 1g IV", "observaciones": "Si T° > 38°C"}, {"via": "nebulización", "dosis": "2.5mg", "noche": false, "tarde": true, "manana": true, "historial": [{"hora": "08:00", "fecha": "2026-06-08", "detalle": "Indicación inicial: 2.5mg nebulización, mañana y tarde", "usuario": "Dr. Mendoza"}], "medicamento": "Salbutamol NBZ", "observaciones": ""}]
2	Gutierrez Vda. de Lima	101-A	DM tipo 2	[{"via": "SC", "dosis": "20 UI SC", "noche": true, "tarde": false, "manana": true, "historial": [{"hora": "09:00", "fecha": "2026-06-07", "detalle": "Indicación inicial: 20 UI SC, mañana y noche", "usuario": "Dra. Rojas"}], "medicamento": "Insulina NPH", "observaciones": "Rotar sitio de inyección"}, {"via": "VO", "dosis": "850mg", "noche": false, "tarde": true, "manana": false, "historial": [{"hora": "09:00", "fecha": "2026-06-07", "detalle": "Indicación inicial: 850mg VO, tarde", "usuario": "Dra. Rojas"}], "medicamento": "Metformina 850mg VO", "observaciones": "Con alimentos"}, {"via": "VO", "dosis": "5mg", "noche": false, "tarde": false, "manana": true, "historial": [{"hora": "09:00", "fecha": "2026-06-07", "detalle": "Indicación inicial: 5mg VO, mañana", "usuario": "Dra. Rojas"}], "medicamento": "Enalapril 5mg VO", "observaciones": ""}]
\.


--
-- TOC entry 6156 (class 0 OID 17996)
-- Dependencies: 408
-- Data for Name: liquidaciones_mora; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.liquidaciones_mora (lqm_id, lqm_planilla_salarios_id, lqm_fecha_liquidacion, lqm_ufv_vencimiento, lqm_ufv_liquidacion, lqm_factor_ufv, lqm_monto_original, lqm_monto_actualizado_ufv, lqm_dias_mora, lqm_tasa_interes_bcb, lqm_intereses_mora, lqm_multa_sobre_intereses, lqm_total_liquidado, lqm_estado, lqm_observaciones, lqm_usuario_id, lqm_creado_en) FROM stdin;
\.


--
-- TOC entry 6154 (class 0 OID 17984)
-- Dependencies: 406
-- Data for Name: matriz_control_aportes; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.matriz_control_aportes (mca_id, mca_empresa_id, mca_periodo_gestion, mca_periodo_mes, mca_estado_aporte, mca_fecha_vencimiento, mca_fecha_pago, mca_planilla_salarios_id, mca_monto_adeudado, mca_observaciones, mca_creado_en, mca_actualizado_en) FROM stdin;
1	1	2026	10	PENDIENTE	2026-11-30	\N	1	1250.00	Declarada mediante Planilla #1	2026-10-22 20:02:11.442	2026-10-22 20:02:11.442
2	2	2026	10	PENDIENTE	2026-11-30	\N	5	9900.00	Declarada mediante Planilla #5	2026-10-22 20:14:54.401	2026-10-22 20:14:54.401
3	3	2026	10	PENDIENTE	2026-11-30	\N	10	2094.22	Declarada mediante Planilla #10	2026-10-23 20:29:47.697	2026-10-23 20:29:47.697
4	4	2026	10	PENDIENTE	2026-11-30	\N	11	2094.22	Declarada mediante Planilla #11	2026-10-23 20:38:18.08	2026-10-23 20:38:18.08
5	4	2026	9	PENDIENTE	2026-10-31	\N	27	2094.22	Declarada mediante Planilla #27	2026-10-26 18:08:22.063	2026-10-26 18:08:22.063
6	1	2026	4	PENDIENTE	2026-05-31	\N	36	2094.22	Declarada mediante Planilla #36	2026-10-26 20:09:08.377	2026-10-26 20:09:08.377
7	1	2026	3	PENDIENTE	2026-04-30	\N	37	2094.22	Declarada mediante Planilla #37	2026-10-26 20:23:46.099	2026-10-26 20:23:46.099
8	1	2026	6	PENDIENTE	2026-07-31	\N	38	2094.22	Declarada mediante Planilla #38	2026-10-29 15:57:10.037	2026-10-29 15:57:10.037
\.


--
-- TOC entry 5988 (class 0 OID 16529)
-- Dependencies: 240
-- Data for Name: medicamentos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.medicamentos (mdm_id, mdm_codigo, mdm_nombre_comercial, mdm_principio_activo, mdm_concentracion, mdm_forma_farmaceutica, mdm_via_administracion, mdm_grupo_terapeutico, mdm_estado) FROM stdin;
1	MED-001	Paracetamol 500mg	Paracetamol	500mg	tableta	oral	analgésico/antipirético	activo
2	MED-002	Ibuprofeno 400mg	Ibuprofeno	400mg	tableta	oral	antiinflamatorio	activo
3	MED-003	Amoxicilina 500mg	Amoxicilina	500mg	cápsula	oral	antibiótico	activo
4	MED-004	Metformina 850mg	Metformina	850mg	tableta	oral	antidiabético	activo
5	MED-005	Enalapril 10mg	Enalapril	10mg	tableta	oral	antihipertensivo	activo
6	MED-006	Omeprazol 20mg	Omeprazol	20mg	cápsula	oral	inhibidor bomba protones	activo
7	MED-007	Salbutamol Inhalador	Salbutamol	100mcg/dosis	aerosol	inhalada	broncodilatador	activo
8	MED-008	Diclofenaco 75mg/3ml	Diclofenaco	75mg	ampolla	intramuscular	antiinflamatorio	activo
\.


--
-- TOC entry 5982 (class 0 OID 16499)
-- Dependencies: 234
-- Data for Name: medicos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.medicos (mdc_id, mdc_ci, mdc_nombre, mdc_apellido_paterno, mdc_apellido_materno, mdc_registro_profesional, mdc_especialidad_id, mdc_establecimiento_id, mdc_telefono, mdc_email, mdc_usuario_id, mdc_estado, mdc_costo_hora) FROM stdin;
1	4567890	Carlos Alberto	Mendoza	Quiroga	MP-12345	4	1	71234567	cmendoza@integra.gob.bo	2	activo	220
2	3456789	Lucía Patricia	Rojas	Vega	MP-23456	2	1	72345678	lrojas@integra.gob.bo	\N	activo	190
3	2345678	Roberto	Alvarado	Lima	MP-34567	1	2	73456789	ralvarado@integra.gob.bo	\N	activo	175
4	5678901	María Elena	Gutiérrez	Pardo	MP-45678	3	1	74567890	mgutierrez@integra.gob.bo	\N	activo	200
5	6789012	Jorge Luis	Quispe	Mamani	MP-56789	5	1	75678901	jquispe@integra.gob.bo	\N	inactivo	\N
6	6712345	Patricia	Céspedes	Villarroel	MP-67120	15	1	70654321	pcespedes@integra.gob.bo	\N	activo	200
\.


--
-- TOC entry 5974 (class 0 OID 16435)
-- Dependencies: 226
-- Data for Name: menus; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.menus (mns_id, mns_modulo_id, mns_nombre, mns_icono, mns_ruta, mns_padre_id, mns_orden, mns_activo, mns_grupo) FROM stdin;
101	1	Usuarios	person-outline	/seguridad/usuarios	\N	1	t	\N
102	1	Roles	key-outline	/seguridad/roles	\N	2	t	\N
103	1	Permisos	lock-closed-outline	/seguridad/permisos	\N	3	t	\N
201	2	Personas	person-outline	/afiliacion/personas	\N	1	t	\N
202	2	Relaciones familiares	people-circle-outline	/afiliacion/relaciones	\N	2	t	\N
203	2	Empresas	business-outline	/afiliacion/empresas	\N	3	t	\N
204	2	Verificar derechos	shield-checkmark-outline	/afiliacion/verificar-derechos	\N	4	t	\N
205	2	Saneamiento	construct-outline	/afiliacion/saneamiento	\N	5	t	\N
206	2	Carnets	card-outline	/afiliacion/carnets	\N	6	t	\N
207	2	Bajas	person-remove-outline	/afiliacion/bajas	\N	7	t	\N
301	3	Nueva Reserva	add-circle-outline	/reserva-fichas/nueva	\N	1	t	\N
302	3	Agenda Médica	calendar-outline	/reserva-fichas/agenda	\N	3	t	\N
303	3	Especialidades	ribbon-outline	/reserva-fichas/especialidades	\N	4	t	\N
304	3	Consultorios	home-outline	/reserva-fichas/consultorios	\N	5	t	\N
305	3	Ausencias	close-circle-outline	/reserva-fichas/ausencias	\N	6	t	\N
306	3	Indicadores	bar-chart-outline	/reserva-fichas/indicadores	\N	7	t	\N
307	3	Planificación	calendar-number-outline	/reserva-fichas/planificacion	\N	2	t	\N
401	4	Admisión	log-in-outline	/consulta-externa/admision	\N	1	t	\N
402	4	Signos Vitales	heart-outline	/consulta-externa/signos-vitales	\N	2	t	\N
403	4	Consulta Médica	medical-outline	/consulta-externa/consulta	\N	3	t	\N
404	4	Prescripción	document-outline	/consulta-externa/prescripcion	\N	4	t	\N
405	4	Interconsultas	swap-horizontal-outline	/consulta-externa/interconsultas	\N	5	t	\N
406	4	Laboratorio	flask-outline	/consulta-externa/laboratorio	\N	6	t	\N
501	5	Catálogo Medicamentos	list-outline	/farmacia/catalogo	\N	1	t	\N
502	5	Inventario	layers-outline	/farmacia/inventario	\N	2	t	\N
503	5	Dispensación	hand-right-outline	/farmacia/dispensacion	\N	3	t	\N
504	5	Farmacovigilancia	warning-outline	/farmacia/farmacovigilancia	\N	4	t	\N
505	5	Reportes	bar-chart-outline	/farmacia/reportes	\N	5	t	\N
601	6	Solicitudes	clipboard-outline	/examenes-diagnostico/laboratorio/solicitudes	\N	1	t	\N
602	6	Toma de Muestras	eyedrop-outline	/examenes-diagnostico/laboratorio/muestras	\N	2	t	\N
603	6	Resultados	stats-chart-outline	/examenes-diagnostico/laboratorio/resultados	\N	3	t	\N
604	6	Catálogo Estudios	list-circle-outline	/examenes-diagnostico/laboratorio/catalogo	\N	4	t	\N
605	6	Equipamiento	hardware-chip-outline	/examenes-diagnostico/laboratorio/equipamiento	\N	5	t	\N
701	7	Solicitudes Imagen	camera-outline	/examenes-diagnostico/imagenologia/solicitudes	\N	1	t	\N
702	7	Programación	calendar-number-outline	/examenes-diagnostico/imagenologia/programacion	\N	2	t	\N
703	7	Informes	newspaper-outline	/examenes-diagnostico/imagenologia/informes	\N	3	t	\N
704	7	Equipamiento	hardware-chip-outline	/examenes-diagnostico/imagenologia/equipamiento	\N	4	t	\N
801	8	Triaje	alert-outline	/emergencias/triaje	\N	1	t	\N
802	8	Atención	medkit-outline	/emergencias/atencion	\N	2	t	\N
803	8	Observación	eye-outline	/emergencias/observacion	\N	3	t	\N
804	8	Recursos	cube-outline	/emergencias/recursos	\N	4	t	\N
901	9	Camas	bed-outline	/internacion/camas	\N	1	t	\N
902	9	Ingresos	enter-outline	/internacion/ingresos	\N	2	t	\N
903	9	Evolución Médica	trending-up-outline	/internacion/evolucion	\N	3	t	\N
904	9	Dietas	nutrition-outline	/internacion/dietas	\N	4	t	\N
905	9	Kardex	list-circle-outline	/internacion/kardex	\N	5	t	\N
906	9	Altas	exit-outline	/internacion/altas	\N	6	t	\N
1001	10	Programación	calendar-outline	/quirurgico/programacion	\N	1	t	\N
1002	10	Quirófanos	construct-outline	/quirurgico/quirofanos	\N	2	t	\N
1003	10	Preoperatorio	create-outline	/quirurgico/preoperatorio	\N	3	t	\N
1004	10	Intraoperatorio	cut-outline	/quirurgico/intraoperatorio	\N	4	t	\N
1005	10	Postoperatorio	bandage-outline	/quirurgico/postoperatorio	\N	5	t	\N
1006	10	Consentimientos	document-text-outline	/quirurgico/consentimientos	\N	5	t	\N
1101	11	Camas UTI	pulse-outline	/uti/camas	\N	1	t	\N
1102	11	Monitoreo	analytics-outline	/uti/monitoreo	\N	2	t	\N
1103	11	Equipamiento UTI	hardware-chip-outline	/uti/equipamiento	\N	3	t	\N
1201	12	Buscar Paciente	search-outline	/historia-clinica/buscar	\N	1	t	\N
1202	12	Solicitar Autorización	qr-code-outline	/historia-clinica/solicitar-acceso	\N	2	t	\N
1203	12	Trazabilidad	git-branch-outline	/historia-clinica/trazabilidad	\N	3	t	\N
1301	13	Indicadores	bar-chart-outline	/asuss/indicadores	\N	1	t	\N
1302	13	Tablero Control	grid-outline	/asuss/tablero	\N	2	t	\N
1303	13	Auditoría	shield-outline	/asuss/auditoria	\N	3	t	\N
1304	13	Reportes	document-text-outline	/asuss/reportes	\N	4	t	\N
1501	15	Gestión de Almacenes	business-outline	/almacenes/gestion	\N	1	t	\N
1502	15	Ingresos	arrow-down-circle-outline	/almacenes/ingresos	\N	2	t	\N
1503	15	Remisiones	arrow-up-circle-outline	/almacenes/remisiones	\N	3	t	\N
1504	15	Reportes	bar-chart-outline	/almacenes/reportes	\N	4	t	\N
1601	16	Médicos	medkit-outline	/personal-salud/medicos	\N	1	t	\N
1602	16	Enfermeras	fitness-outline	/personal-salud/enfermeras	\N	2	t	\N
1701	17	Establecimientos	business-outline	/configurar/establecimientos	\N	1	t	\N
1702	17	Interoperabilidad	git-network-outline	/configurar/interoperabilidad	\N	2	t	\N
1801	18	Flota	car-outline	/ambulancias/flota	\N	1	t	\N
1802	18	Personal	people-outline	/ambulancias/personal	\N	2	t	\N
1803	18	Programación Semanal	calendar-outline	/ambulancias/programacion	\N	3	t	\N
1804	18	Servicios	list-outline	/ambulancias/servicios	\N	4	t	\N
1805	18	Rastreo	map-outline	/ambulancias/rastreo	\N	5	t	\N
1901	19	Casos Sociales	people-circle-outline	/trabajo-social/casos	\N	1	t	\N
2001	20	Catálogo de Vacunas	library-outline	/vacunacion/catalogo	\N	1	t	\N
2002	20	Aplicaciones	eyedrop-outline	/vacunacion/aplicaciones	\N	2	t	\N
2101	21	Donantes	people-outline	/banco-sangre/donantes	\N	1	t	\N
2102	21	Inventario	water-outline	/banco-sangre/inventario	\N	2	t	\N
2103	21	Solicitudes	clipboard-outline	/banco-sangre/solicitudes	\N	3	t	\N
2201	22	Enfermedades Notificables	list-outline	/epidemiologia/catalogo	\N	1	t	\N
2202	22	Notificaciones	alert-circle-outline	/epidemiologia/notificaciones	\N	2	t	\N
2301	23	Gestión de Planillas	receipt-outline	/cotizaciones/planillas	\N	1	t	\N
2302	23	Matriz de Mora y Aportes	calendar-outline	/cotizaciones/matriz	\N	2	t	\N
2303	23	Convenios y Cobranza	document-text-outline	/cotizaciones/convenios	\N	3	t	\N
\.


--
-- TOC entry 5972 (class 0 OID 16429)
-- Dependencies: 224
-- Data for Name: modulo_rol; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.modulo_rol (mdl_id, rls_id) FROM stdin;
2	1
2	2
2	6
3	1
3	2
3	6
4	1
4	2
4	3
12	1
12	2
12	3
12	4
12	7
9	1
9	2
9	3
8	1
8	2
8	3
18	1
18	2
18	3
10	1
10	2
10	3
11	1
11	2
11	3
19	1
19	2
19	3
20	1
20	2
20	3
22	1
22	2
22	3
6	1
6	2
6	7
7	1
7	2
7	7
21	1
21	2
21	3
5	1
5	4
1	1
13	1
13	5
15	1
15	4
16	1
16	2
16	3
17	1
23	1
23	2
23	5
23	6
\.


--
-- TOC entry 5971 (class 0 OID 16419)
-- Dependencies: 223
-- Data for Name: modulos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.modulos (mdl_id, mdl_nombre, mdl_descripcion, mdl_icono, mdl_ruta, mdl_orden, mdl_color, mdl_activo, mdl_grupo) FROM stdin;
2	Afiliación	Registro y gestión de asegurados y beneficiarios	people-outline	/afiliacion	1	#4CAF50	t	EMR
3	Reserva de Fichas	Programación y reserva de citas médicas	calendar-outline	/reserva-fichas	2	#FF9800	t	EMR
4	Consulta Externa	Atención ambulatoria y consulta médica	medical-outline	/consulta-externa	3	#9C27B0	t	EMR
12	Historia Clínica	Historia clínica electrónica integral	document-text-outline	/historia-clinica	4	#009688	t	EMR
9	Internación	Hospitalización, camas y evolución clínica	bed-outline	/internacion	5	#795548	t	EMR
8	Emergencias	Triaje y atención de urgencias	alert-circle-outline	/emergencias	6	#F44336	t	EMR
18	Ambulancias	Flota de ambulancias, personal y programación semanal de turnos	car-outline	/ambulancias	7	#C62828	t	EMR
10	Quirúrgico	Programación y gestión quirúrgica	cut-outline	/quirurgico	8	#FF5722	t	EMR
11	UTI	Unidad de Terapia Intensiva	pulse-outline	/uti	9	#673AB7	t	EMR
19	Trabajo Social	Casos sociales de pacientes: valoración, seguimiento y derivación a redes de apoyo	people-circle-outline	/trabajo-social	10	#5E35B1	t	EMR
20	Vacunación	Esquema de vacunación: catálogo de vacunas y registro de aplicaciones	eyedrop-outline	/vacunacion	11	#43A047	t	Salud Pública
22	Epidemiología	Vigilancia epidemiológica: enfermedades notificables y notificaciones	alert-circle-outline	/epidemiologia	12	#EF6C00	t	Salud Pública
6	Laboratorio	Laboratorio clínico: solicitudes, muestras, resultados y catálogo de estudios	flask-outline	/examenes-diagnostico/laboratorio	13	#00BCD4	t	LIS
7	Imagenología	Radiología e imagenología: solicitudes, programación, informes y equipamiento	scan-outline	/examenes-diagnostico/imagenologia	14	#5C6BC0	t	RIS / PACS
21	Banco de Sangre	Donantes, inventario de unidades y solicitudes de transfusión	water-outline	/banco-sangre	15	#C62828	t	Banco de Sangre
5	Farmacia	Dispensación, inventario y control farmacológico	medkit-outline	/farmacia	16	#E91E63	t	Farmacia
1	Seguridad	Gestión de usuarios, roles y permisos del sistema	shield-checkmark-outline	/seguridad	17	#2196F3	t	Administración
13	Supervisión ASUSS	Indicadores regulatorios y fiscalización	bar-chart-outline	/asuss	18	#3F51B5	t	Administración
15	Almacenes	Gestión de almacenes, ingresos y remisiones de materiales	archive-outline	/almacenes	19	#FF6F00	t	Administración
16	Personal de Salud	Registro general de médicos y enfermeras del establecimiento	people-circle-outline	/personal-salud	20	#00897B	t	Administración
17	Configurar	Configuración de Establecimientos de Salud por Ente Gestor	settings-outline	/configurar	21	#455A64	t	Administración
23	Cotizaciones y Mora	Gestión de planillas salariales, cálculo de aportes, matriz de mora y cobranza	calculator-outline	/cotizaciones	22	#0288D1	t	Administración
\.


--
-- TOC entry 6030 (class 0 OID 16925)
-- Dependencies: 282
-- Data for Name: monitoreo_uti; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.monitoreo_uti (mtu_id, mtu_paciente, mtu_cama, mtu_ci, mtu_pa, mtu_spo2, mtu_fc, mtu_temp, mtu_fr, mtu_vm, mtu_glasgow, mtu_diuresis, mtu_ultima_actualizacion, mtu_alertas) FROM stdin;
1	Condori Apaza, Rosa	UTI-01	6789012	95/60	92	108	38.9	24	f	14	30 mL/h	12:45	{"SpO2 < 95%",Taquicardia,Fiebre}
2	Romero Chávez, Andrés	UTI-03	3412890	130/85	88	96	37.4	28	t	10	45 mL/h	12:50	{"SpO2 crítico < 90%","VM activo",Taquipnea}
3	RN Quispe (37 sem)	NEO-01	-	55/35	94	148	36.8	52	t	15	2 mL/kg/h	12:55	{"VM neonatal activo"}
\.


--
-- TOC entry 6056 (class 0 OID 17059)
-- Dependencies: 308
-- Data for Name: muestras_lab; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.muestras_lab (mst_id, mst_solicitud_id, mst_paciente, mst_ci, mst_tipo, mst_estudio, mst_hora, mst_estado) FROM stdin;
1	1	Mamani Quispe, Juan	4512378	sangre	Hemograma completo	08:30	pendiente
2	1	Mamani Quispe, Juan	4512378	sangre	Glucosa en ayunas	08:30	tomada
3	2	Flores Salinas, Ana María	6789012	sangre	Urea	09:15	tomada
4	2	Flores Salinas, Ana María	6789012	sangre	Creatinina	09:15	pendiente
5	2	Flores Salinas, Ana María	6789012	orina	EGO	09:15	pendiente
\.


--
-- TOC entry 6160 (class 0 OID 18019)
-- Dependencies: 412
-- Data for Name: notas_aviso; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notas_aviso (nav_id, nav_empresa_id, nav_liquidacion_mora_id, nav_numero_nota, nav_fecha_emision, nav_fecha_vencimiento, nav_monto_notificado, nav_estado, nav_periodos_deudores, nav_observaciones, nav_usuario_id, nav_creado_en) FROM stdin;
\.


--
-- TOC entry 6162 (class 0 OID 18030)
-- Dependencies: 414
-- Data for Name: notas_cargo; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notas_cargo (nca_id, nca_empresa_id, nca_liquidacion_mora_id, nca_nota_aviso_id, nca_numero_nota, nca_fecha_emision, nca_monto_base, nca_recargo_3pct, nca_total_con_recargo, nca_estado, nca_observaciones, nca_usuario_id, nca_creado_en) FROM stdin;
\.


--
-- TOC entry 6094 (class 0 OID 17340)
-- Dependencies: 346
-- Data for Name: notas_consulta; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notas_consulta (ntc_id, ntc_paciente_id, ntc_reserva_id, ntc_fecha, ntc_subjetivo, ntc_objetivo, ntc_analisis, ntc_plan, ntc_diagnostico_id, ntc_diagnostico_tipo, ntc_indicaciones, ntc_peso, ntc_talla, ntc_temperatura, ntc_presion_arterial, ntc_saturacion, ntc_frecuencia_cardiaca, ntc_frecuencia_respiratoria, ntc_perimetro_cefalico) FROM stdin;
\.


--
-- TOC entry 6116 (class 0 OID 17471)
-- Dependencies: 368
-- Data for Name: notificaciones_epidemiologicas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notificaciones_epidemiologicas (noe_id, noe_ci, noe_paciente, noe_enfermedad_id, noe_fecha_diagnostico, noe_establecimiento_id, noe_medico_id, noe_origen_tipo, noe_origen_id, noe_estado, noe_observaciones, noe_creado_en, noe_persona_id) FROM stdin;
\.


--
-- TOC entry 6038 (class 0 OID 16966)
-- Dependencies: 290
-- Data for Name: pacientes_internados; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.pacientes_internados (ntr_id, ntr_nombre, ntr_ci, ntr_edad, ntr_cama, ntr_servicio, ntr_medico, ntr_diagnostico, ntr_fecha_ingreso, ntr_dias_internado, ntr_estado, ntr_cama_id, ntr_fecha_alta, ntr_observacion_id, ntr_triaje_id) FROM stdin;
1	Mamani Quispe, Juan Carlos	4512378	52	101-B	Medicina Interna	Dr. Mendoza	Neumonía adquirida en comunidad	2026-06-08	3	activa	\N	\N	\N	\N
2	Condori Apaza, Rosa Elvira	6789012	38	UTI-01	UTI Adultos	Dr. Alvarado	Sepsis urinaria severa	2026-06-09	2	activa	\N	\N	\N	\N
3	Gutierrez Vda. de Lima	2345678	67	101-A	Medicina Interna	Dra. Rojas	Diabetes mellitus descompensada	2026-06-07	4	pendiente_alta	\N	\N	\N	\N
\.


--
-- TOC entry 6050 (class 0 OID 17026)
-- Dependencies: 302
-- Data for Name: pacientes_observacion; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.pacientes_observacion (obs_id, obs_nombre, obs_ci, obs_cama, obs_diagnostico, obs_hora_ingreso, obs_medico, obs_estado, obs_horas_en_observacion, obs_historial, obs_dado_de_alta, obs_fecha_alta, obs_triaje_id) FROM stdin;
1	Quispe Mamani, Pedro	5678901	OBS-3	Crisis hipertensiva	10:20	Dr. Mendoza	estable	2	[]	f	\N	\N
2	Gutierrez Vda. de Lima	7823456	OBS-1	Gastroenteritis aguda con deshidratación	07:00	Dra. Rojas	mejorando	4	[]	f	\N	\N
3	Romero Chávez, Andrés	3412890	OBS-2	Asma bronquial severo	06:30	Dr. Alvarado	critico	5	[]	f	\N	\N
\.


--
-- TOC entry 6078 (class 0 OID 17170)
-- Dependencies: 330
-- Data for Name: personal_ambulancia; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.personal_ambulancia (pam_id, pam_ci, pam_nombre, pam_apellido_paterno, pam_apellido_materno, pam_tipo, pam_especialidad, pam_licencia_conducir, pam_telefono, pam_establecimiento_id, pam_estado) FROM stdin;
1	4501122	Freddy	Choque	Ramos	chofer	\N	LIC-A2-88231	76511223	1	activo
2	5602233	Verónica	Salazar	Nina	paramedico	Técnico en Emergencias Médicas	\N	76522334	1	activo
3	6703344	Marco Antonio	Fernández	Lima	chofer_paramedico	Enfermería	LIC-A2-90144	76533445	1	activo
4	7804455	Daniela	Ortiz	Vargas	paramedico	Medicina de Urgencias	\N	76544556	3	activo
\.


--
-- TOC entry 6124 (class 0 OID 17597)
-- Dependencies: 376
-- Data for Name: personas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.personas (per_id, per_tipo_documento, per_numero_documento, per_complemento, per_lugar_expedicion, per_nombres, per_primer_apellido, per_segundo_apellido, per_fecha_nacimiento, per_sexo, per_nacionalidad, per_estado_civil, per_fecha_defuncion, per_telefono, per_direccion, per_grupo_sanguineo, per_estado_identidad, per_creado_en, per_actualizado_en, per_matricula, per_telefono_movil) FROM stdin;
1	CI	7123456	\N	LP	Juan Carlos	Mamani	Quispe	1985-03-15	M	BOLIVIANA	CASADO	\N	77012345	Av. Montes 456, La Paz	O+	VALIDADO	2026-10-21 03:49:34.462	2026-10-21 03:49:34.462	\N	\N
2	CI	5234567	\N	CB	María Elena	García	Torrez	1990-07-22	F	BOLIVIANA	SOLTERO	\N	79123456	Calle Sucre 789, Cochabamba	A+	VALIDADO	2026-10-21 03:49:34.473	2026-10-21 03:49:34.473	\N	\N
3	CI	9896080	\N	SC	Marcelo Alejandro	Morales	Antequera	1995-08-14	M	BOLIVIANA	SOLTERO	\N	76345678	Calle 1-A No. 10	B+	VALIDADO	2026-10-21 03:49:34.478	2026-10-21 03:49:34.478	\N	\N
4	CI	8456789	\N	LP	Rosa	Mamani	Chura	1988-05-12	F	BOLIVIANA	CASADO	\N	77098765	Av. Montes 456, La Paz	O-	VALIDADO	2026-10-21 03:49:34.483	2026-10-21 03:49:34.483	\N	\N
5	CI	12345678	\N	LP	Diego Alejandro	Mamani	Chura	2010-09-25	M	BOLIVIANA	\N	\N	\N	Av. Montes 456, La Paz	O+	VALIDADO	2026-10-21 03:49:34.486	2026-10-21 03:49:34.486	\N	\N
6	CI	6789012	\N	CB	Luis Fernando	García	Torrez	2015-02-14	M	BOLIVIANA	\N	\N	\N	Calle Sucre 789, Cochabamba	A+	VALIDADO	2026-10-21 03:49:34.49	2026-10-21 03:49:34.49	\N	\N
8	CI	3312998	\N	SC	Ramiro	Vaca	Suárez	1958-04-19	M	BOLIVIANA	CASADO	\N	71223344	Barrio Equipetrol, Santa Cruz	O+	VALIDADO	2026-10-21 03:49:34.498	2026-10-21 03:49:34.498	\N	\N
9	CI	2298456	\N	CB	Elsa	Rojas	Medina	1966-01-28	F	BOLIVIANA	DIVORCIADO	\N	72334455	Av. América 1200, Cochabamba	A-	NO_VALIDADO	2026-10-21 03:49:34.502	2026-10-29 13:08:05.246	\N	\N
10	CERT_NAC	\N	\N	\N	Recién Nacido	Mamani	Chura	2026-08-30	F	BOLIVIANA	\N	\N	\N	Av. Montes 456, La Paz	\N	NO_VALIDADO	2026-10-21 03:49:34.505	2026-10-29 13:08:07.862	\N	\N
7	CI	4567123	1A	LP	Gladys	Condori	Apaza	1979-11-03	F	BOLIVIANA	VIUDO	\N	70145236	Calle Illampu 220, La Paz	AB+	OBSERVADO	2026-10-21 03:49:34.494	2026-10-29 16:24:06.665	\N	\N
\.


--
-- TOC entry 6122 (class 0 OID 17558)
-- Dependencies: 374
-- Data for Name: planificaciones_medicas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.planificaciones_medicas (pln_id, pln_establecimiento_id, pln_especialidad_id, pln_consultorio_id, pln_medico_id, pln_fecha, pln_hora_inicio, pln_hora_fin, pln_duracion_cita_minutos, pln_cupos_presenciales, pln_cupos_presenciales_ocupados, pln_cupos_virtuales, pln_cupos_virtuales_ocupados, pln_estado, pln_creado_en) FROM stdin;
1	1	4	1	1	2026-10-21	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.638
2	1	2	2	2	2026-10-21	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.644
3	2	3	5	4	2026-10-21	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.649
4	1	5	4	5	2026-10-21	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.654
5	1	15	6	6	2026-10-21	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.658
6	1	4	1	1	2026-10-22	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.664
7	1	2	2	2	2026-10-22	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.669
8	2	3	5	4	2026-10-22	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.673
9	1	5	4	5	2026-10-22	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.677
10	1	15	6	6	2026-10-22	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.682
11	1	4	1	1	2026-10-23	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.686
12	1	2	2	2	2026-10-23	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.69
13	2	3	5	4	2026-10-23	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.694
14	1	5	4	5	2026-10-23	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.699
15	1	15	6	6	2026-10-23	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.703
16	1	4	1	1	2026-10-26	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.708
17	1	2	2	2	2026-10-26	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.712
18	2	3	5	4	2026-10-26	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.717
19	1	5	4	5	2026-10-26	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.721
20	1	15	6	6	2026-10-26	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.725
21	1	4	1	1	2026-10-27	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.729
22	1	2	2	2	2026-10-27	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.734
23	2	3	5	4	2026-10-27	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.738
24	1	5	4	5	2026-10-27	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.742
25	1	15	6	6	2026-10-27	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.746
26	1	4	1	1	2026-10-28	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.751
27	1	2	2	2	2026-10-28	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.755
28	2	3	5	4	2026-10-28	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.759
29	1	5	4	5	2026-10-28	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.762
30	1	15	6	6	2026-10-28	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.767
31	1	4	1	1	2026-10-29	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.771
32	1	2	2	2	2026-10-29	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.775
33	2	3	5	4	2026-10-29	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.779
34	1	5	4	5	2026-10-29	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.784
35	1	15	6	6	2026-10-29	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.788
36	1	4	1	1	2026-10-30	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.792
37	1	2	2	2	2026-10-30	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.796
38	2	3	5	4	2026-10-30	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.801
39	1	5	4	5	2026-10-30	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.805
40	1	15	6	6	2026-10-30	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.809
41	1	4	1	1	2026-11-02	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.813
42	1	2	2	2	2026-11-02	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.817
43	2	3	5	4	2026-11-02	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.821
44	1	5	4	5	2026-11-02	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.825
45	1	15	6	6	2026-11-02	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.829
46	1	4	1	1	2026-11-03	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.834
47	1	2	2	2	2026-11-03	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.838
48	2	3	5	4	2026-11-03	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.842
49	1	5	4	5	2026-11-03	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.846
50	1	15	6	6	2026-11-03	08:00	12:00	30	6	0	2	0	activo	2026-10-21 03:49:34.851
\.


--
-- TOC entry 6144 (class 0 OID 17893)
-- Dependencies: 396
-- Data for Name: planillas_cotizacion; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.planillas_cotizacion (plc_id, plc_empresa_id, plc_periodo_gestion, plc_periodo_mes, plc_fecha_registro, plc_numero_empleados, plc_creado_en) FROM stdin;
1	1	2026	7	2026-08-05	48	2026-10-21 03:49:34.406
2	1	2026	8	2026-09-04	50	2026-10-21 03:49:34.425
3	2	2026	8	2026-09-08	23	2026-10-21 03:49:34.432
4	4	2026	8	2026-09-10	9	2026-10-21 03:49:34.439
\.


--
-- TOC entry 6150 (class 0 OID 17961)
-- Dependencies: 402
-- Data for Name: planillas_salarios; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.planillas_salarios (pls_id, pls_empresa_id, pls_periodo_gestion, pls_periodo_mes, pls_fecha_presentacion, pls_numero_empleados, pls_tipo_planilla, pls_estado, pls_total_aporte, pls_observaciones, pls_usuario_registro_id, pls_creado_en, pls_actualizado_en) FROM stdin;
1	1	2026	10	2026-10-22	3	ACTIVO_10	PRESENTADA	1250.00	Planilla importada desde archivo OVT/Excel (3 trabajadores procesados)	1	2026-10-22 20:02:11.335	2026-10-22 20:02:11.335
5	2	2026	10	2026-10-22	30	ACTIVO_10	PRESENTADA	9900.00	Planilla importada desde archivo OVT/Excel (30 trabajadores procesados)	1	2026-10-22 20:14:54.346	2026-10-22 20:14:54.346
10	3	2026	10	2026-10-23	4	ACTIVO_10	PRESENTADA	2094.22	Planilla importada desde archivo OVT/Excel (4 trabajadores procesados)	1	2026-10-23 20:29:47.631	2026-10-23 20:29:47.631
11	4	2026	10	2026-10-23	4	ACTIVO_10	PRESENTADA	2094.22	Planilla importada desde archivo OVT/Excel (4 trabajadores procesados)	1	2026-10-23 20:38:18.061	2026-10-23 20:38:18.061
27	4	2026	9	2026-10-26	4	ACTIVO_10	PRESENTADA	2094.22	Planilla importada desde archivo OVT/Excel (4 trabajadores procesados)	1	2026-10-26 18:08:22.01	2026-10-26 18:08:22.01
37	1	2026	3	2026-10-26	4	ACTIVO_10	BORRADOR	2094.22	Pre-declaración Portal Empleador | Trámite: PRE-COT-2026-1692 | Hash: 8a1814de4a1dc34a...	\N	2026-10-26 20:23:46.015	2026-10-26 20:23:46.015
36	1	2026	4	2026-10-26	4	ACTIVO_10	BORRADOR	2344.22	Declaración Digital SIAT/En Línea | Trámite: PRE-COT-2026-7183 | Hash: 8d45193a9ee06298... | 1 caso(s) < SMN 3.300 Bs	\N	2026-10-26 20:09:08.312	2026-10-29 15:30:01.902
38	1	2026	6	2026-10-29	4	ACTIVO_10	BORRADOR	2094.22	Pre-declaración Portal Empleador | Trámite: PRE-COT-2026-1203 | Hash: c1ba1480a2ab65c3...	\N	2026-10-29 15:57:10.017	2026-10-29 15:57:10.017
\.


--
-- TOC entry 6036 (class 0 OID 16955)
-- Dependencies: 288
-- Data for Name: postoperatorio; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.postoperatorio (pop_id, pop_paciente, pop_ci, pop_procedimiento, pop_cirujano, pop_hora_fin, pop_sala, pop_estado, pop_horas_postop, pop_pa, pop_spo2, pop_fc, pop_cirujano_id) FROM stdin;
1	Mamani Quispe, Juan	4512378	Colecistectomía laparoscópica	Dr. Mendoza	09:45	Recuperación 1	estable	2	120/80	98	76	\N
2	Flores Lima, Carmen	6789012	Reducción de fractura	Dr. Alvarado	12:30	Recuperación 2	recuperacion	0	100/65	95	92	\N
\.


--
-- TOC entry 6002 (class 0 OID 16663)
-- Dependencies: 254
-- Data for Name: prescripcion_items; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.prescripcion_items (id, prs_id, itp_medicamento_id, itp_medicamento_nombre, itp_dosis, itp_frecuencia, itp_duracion, itp_via) FROM stdin;
1	1	1	Amoxicilina 500mg	1 cápsula	Cada 8 horas	7 días	Oral
2	1	2	Ibuprofeno 400mg	1 tableta	Cada 8 horas	5 días	Oral
3	2	3	Metformina 850mg	1 tableta	Dos veces al día	30 días	Oral
\.


--
-- TOC entry 6000 (class 0 OID 16652)
-- Dependencies: 252
-- Data for Name: prescripciones; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.prescripciones (prs_id, prs_codigo, prs_paciente_id, prs_paciente_nombre, prs_medico_nombre, prs_diagnostico_id, prs_fecha, prs_estado) FROM stdin;
1	RX-2026-00123	1	García López, María	Dr. Mendoza C.	1	2026-07-20	emitida
2	RX-2026-00124	2	Mamani Quispe, Juan	Dr. Vargas R.	2	2026-07-21	emitida
\.


--
-- TOC entry 6062 (class 0 OID 17090)
-- Dependencies: 314
-- Data for Name: programacion_imagen; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.programacion_imagen (pim_id, pim_paciente, pim_ci, pim_estudio, pim_equipo, pim_fecha, pim_hora, pim_estado, pim_solicitud_id) FROM stdin;
1	Flores Salinas, Ana María	6789012	Ecografía abdominal	Ultrasonido General	2026-06-11	10:00	programada	\N
2	Gutierrez Mamani, Rosa	7823456	Radiografía de tórax	Equipo de Rayos X Digital	2026-06-11	10:30	programada	\N
3	Condori Apaza, Luis	2134567	Ecografía obstétrica	Ultrasonido Obstétrico	2026-06-11	11:00	en_curso	\N
4	Quispe Lima, Pedro	5901234	RMN columna lumbar	Resonancia Magnética 1.5T	2026-06-10	14:00	realizada	\N
\.


--
-- TOC entry 6032 (class 0 OID 16935)
-- Dependencies: 284
-- Data for Name: programacion_quirurgica; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.programacion_quirurgica (crg_id, crg_paciente, crg_ci, crg_quirofano, crg_cirujano, crg_procedimiento, crg_diagnostico, crg_fecha, crg_hora, crg_tipo, crg_estado, crg_eliminado, crg_cirujano_id, crg_nota_anestesia, crg_nota_duracion_min, crg_nota_hallazgos, crg_nota_incidentes, crg_nota_registrada, crg_nota_tecnica) FROM stdin;
1	Mamani Quispe, Juan	4512378	Quirófano 1 - General	Dr. Carlos Mendoza	Colecistectomía laparoscópica	Colelitiasis	2026-06-11	08:00	programada	completada	f	\N	\N	\N	\N	\N	f	\N
2	Flores Lima, Carmen	6789012	Quirófano 2 - Traumatología	Dr. Roberto Alvarado	Reducción y fijación de fractura	Fractura de fémur	2026-06-11	10:00	mayor	en_proceso	f	\N	\N	\N	\N	\N	f	\N
3	Vargas Ríos, Pedro	3245678	Quirófano 3 - Emergencias	Dr. Carlos Mendoza	Apendicectomía	Apendicitis aguda	2026-06-11	14:00	emergencia	programada	f	\N	\N	\N	\N	\N	f	\N
4	Condori Apaza, Rosa	8901234	Quirófano 4 - Ginecología	Dra. Lucía Rojas	Cesárea	Embarazo a término + DCP	2026-06-12	08:30	programada	programada	f	\N	\N	\N	\N	\N	f	\N
\.


--
-- TOC entry 6018 (class 0 OID 16854)
-- Dependencies: 270
-- Data for Name: quirofanos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.quirofanos (qrf_id, qrf_nombre, qrf_establecimiento_id, qrf_tipo_cirugia, qrf_estado, qrf_activo, eliminado) FROM stdin;
1	Quirófano 1 - General	1	Cirugía General	disponible	t	f
2	Quirófano 2 - Traumatología	1	Traumatología	en_uso	t	f
3	Quirófano 3 - Emergencias	1	Emergencias	disponible	t	f
4	Quirófano 4 - Ginecología	1	Ginecología	mantenimiento	f	f
\.


--
-- TOC entry 6006 (class 0 OID 16682)
-- Dependencies: 258
-- Data for Name: reacciones_adversas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.reacciones_adversas (rva_id, rva_paciente, rva_medicamento_id, rva_reaccion, rva_gravedad, rva_descripcion, rva_fecha, rva_estado, rva_notas_seguimiento, rva_prescripcion_id) FROM stdin;
1	García López, María	3	Urticaria generalizada	moderada	Aparición 2h post-dosis. Manejado con antihistamínico.	2026-06-09	investigando		\N
2	Quispe Mamani, Juan	2	Náuseas y vómitos	leve	Malestar gástrico post-dosis. Se indicó tomar con alimentos.	2026-06-10	cerrado	Resuelto con ajuste de horario.	\N
3	Mamani Flores, Rosa	4	Hipoglucemia severa	grave	Glucemia 38 mg/dL. Requirió glucosa IV urgente.	2026-06-11	reportado		\N
4	Condori Huanca, Pedro	5	Tos seca persistente	leve	Tos seca característica de IECA. Considerar cambio a ARA-II.	2026-06-08	investigando		\N
5	Vargas Quispe, Ana	1	Reacción alérgica leve	leve	Erupción cutánea localizada. Suspensión del fármaco.	2026-06-07	cerrado	Caso documentado y cerrado.	\N
\.


--
-- TOC entry 6052 (class 0 OID 17039)
-- Dependencies: 304
-- Data for Name: recursos_emergencia; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.recursos_emergencia (rec_id, rec_nombre, rec_categoria, rec_disponible, rec_total, rec_unidad) FROM stdin;
1	Camillas de atención	camilla	3	10	camillas
2	Camillas de observación	camilla	2	6	camillas
3	Monitor multiparamétrico	equipo	4	6	equipos
4	Desfibrilador	equipo	2	3	equipos
5	Ventilador mecánico	equipo	1	4	equipos
6	Oxígeno medicinal	equipo	8	10	balones
\.


--
-- TOC entry 6128 (class 0 OID 17620)
-- Dependencies: 380
-- Data for Name: relaciones_familiares; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.relaciones_familiares (rlf_id, rlf_titular_persona_id, rlf_beneficiario_persona_id, rlf_parentesco, rlf_fecha_inicio, rlf_fecha_fin, rlf_estado, rlf_documento_respaldo_id, rlf_observacion, rlf_creado_en, rlf_prorroga_estudios_hasta) FROM stdin;
1	1	4	CONYUGE	2019-03-10	\N	VALIDADA	1	\N	2026-10-21 03:49:34.596	\N
2	1	5	HIJO	2019-03-10	\N	VALIDADA	2	\N	2026-10-21 03:49:34.606	\N
3	2	6	HIJO	2020-06-22	\N	VALIDADA	3	\N	2026-10-21 03:49:34.609	\N
4	1	10	HIJO	2026-08-30	\N	PENDIENTE	\N	Recién nacida sin certificado de nacimiento presentado	2026-10-21 03:49:34.612	\N
\.


--
-- TOC entry 6012 (class 0 OID 16715)
-- Dependencies: 264
-- Data for Name: remisiones_cabecera; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.remisiones_cabecera (rmc_id, rmc_codigo, rmc_almacen_id, rmc_tipo, rmc_fecha, rmc_destino, rmc_observaciones, rmc_estado, rmc_farmacia_destino_id) FROM stdin;
1	REM-2026-001	1	dispensacion	2026-01-20	Farmacia Dispensación Externa	Dispensación mensual	confirmada	\N
2	REM-2026-002	2	dispensacion	2026-02-10	Quirófano 1	Para cirugías programadas de febrero	confirmada	\N
3	REM-2026-003	1	vencimiento	2026-03-01	Destrucción controlada	Medicamentos vencidos primer trimestre 2026	pendiente	\N
4	REM-2026-004	3	merma	2026-04-08	Baja por merma	Ruptura de envases en traslado	pendiente	\N
\.


--
-- TOC entry 6014 (class 0 OID 16727)
-- Dependencies: 266
-- Data for Name: remisiones_detalle; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.remisiones_detalle (rmd_id, rmd_cabecera_id, rmd_medicamento_id, rmd_cantidad, rmd_lote) FROM stdin;
1	1	1	20	LC2026-001
2	1	2	15	LC2026-002
3	1	4	8	LC2026-001
4	2	3	5	LC2026-001
5	2	5	10	LC2026-004
6	3	2	12	LC2024-002
7	3	6	6	LC2024-004
8	4	1	3	LC2026-005
9	4	3	2	LC2026-003
\.


--
-- TOC entry 6072 (class 0 OID 17139)
-- Dependencies: 324
-- Data for Name: reportes_asuss; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.reportes_asuss (rpt_id, rpt_nombre, rpt_descripcion, rpt_categoria, rpt_formato, rpt_periodicidad, rpt_ultima_generacion) FROM stdin;
1	Producción mensual de consultas	Total de consultas externas por especialidad y médico	Producción	Excel / PDF	Mensual	2026-06-01
2	Estadística de internación	Ingresos, egresos, ocupación y estancia media	Internación	Excel / PDF	Mensual	2026-06-01
3	Consumo de medicamentos	Medicamentos dispensados por servicio y diagnóstico	Farmacia	Excel	Mensual	2026-06-01
4	Indicadores de calidad ASUSS	Indicadores regulatorios de calidad y seguridad del paciente	ASUSS	PDF	Trimestral	2026-04-01
5	Actividad quirúrgica	Cirugías realizadas por tipo, especialidad y cirujano	Quirúrgico	Excel / PDF	Mensual	2026-06-01
6	Resultados de laboratorio	Exámenes solicitados y entregados por servicio	Laboratorio	Excel	Mensual	2026-06-01
7	Padrón de asegurados activos	Listado actualizado de asegurados y beneficiarios por empresa	Afiliación	Excel	Semanal	2026-06-09
8	Auditoría del sistema	Accesos, modificaciones y eventos de seguridad del sistema	Seguridad	PDF	Mensual	2026-06-01
\.


--
-- TOC entry 5994 (class 0 OID 16618)
-- Dependencies: 246
-- Data for Name: reservas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.reservas (rsr_id, rsr_medico_id, rsr_consultorio_id, rsr_especialidad_id, rsr_establecimiento_id, rsr_fecha, rsr_hora, rsr_turno, rsr_estado, rsr_canal, rsr_observaciones, rsr_creado_en, rsr_motivo_inasistencia, rsr_motivo_no_asignada, rsr_modalidad, rsr_planificacion_id, rsr_persona_id) FROM stdin;
1	1	1	4	1	2026-06-15	09:00	mañana	confirmada	web	Control de presión arterial	2026-06-09 14:00:00	\N	\N	presencial	\N	1
2	2	2	2	1	2026-06-16	10:30	mañana	pendiente	ventanilla	Control pediátrico	2026-06-09 15:00:00	\N	\N	presencial	\N	5
3	3	3	1	2	2026-06-17	14:00	tarde	pendiente	movil		2026-06-09 16:00:00	\N	\N	presencial	\N	2
4	1	1	4	1	2026-06-15	09:30	mañana	atendida	web	Control post-operatorio	2026-06-08 13:00:00	\N	\N	presencial	\N	2
5	1	1	4	1	2026-06-16	08:00	mañana	no_asistio	call_center	Primera consulta de cardiología	2026-06-08 14:00:00	no_llego	\N	presencial	\N	3
6	1	1	4	1	2026-06-16	08:30	mañana	atendida	web	Electrocardiograma de control	2026-06-08 14:30:00	\N	\N	presencial	\N	1
7	1	1	4	1	2026-06-17	10:00	mañana	cancelada	ventanilla	Paciente solicitó cancelación, no se reasignó el espacio	2026-06-08 15:00:00	\N	sin_demanda	presencial	\N	2
8	2	2	2	1	2026-06-15	14:00	tarde	atendida	web	Control de crecimiento	2026-06-08 16:00:00	\N	\N	presencial	\N	1
9	2	2	2	1	2026-06-15	14:30	tarde	no_asistio	movil	Vacuna pendiente	2026-06-08 16:30:00	no_localizado	\N	presencial	\N	6
10	2	2	2	1	2026-06-17	09:00	mañana	atendida	web	Consulta de control	2026-06-08 17:00:00	\N	\N	presencial	\N	2
11	2	2	2	1	2026-06-18	09:30	mañana	confirmada	kiosco	Control pediátrico mensual	2026-06-10 13:00:00	\N	\N	presencial	\N	5
12	3	3	1	2	2026-06-15	08:00	mañana	atendida	ventanilla	Chequeo general	2026-06-08 18:00:00	\N	\N	presencial	\N	3
13	3	3	1	2	2026-06-15	08:30	mañana	atendida	derivacion	Certificado médico	2026-06-08 18:30:00	\N	\N	presencial	\N	1
14	3	3	1	2	2026-06-16	14:00	tarde	no_asistio	web	Reprogramó por motivos laborales	2026-06-08 19:00:00	cambio_cita	\N	presencial	\N	2
15	3	3	1	2	2026-06-16	14:30	tarde	cancelada	ventanilla	Médico con permiso, espacio no cubierto	2026-06-08 19:30:00	\N	medico_ausente	presencial	\N	3
16	4	4	3	1	2026-06-15	15:00	tarde	atendida	web	Control ginecológico anual	2026-06-08 20:00:00	\N	\N	presencial	\N	1
17	4	4	3	1	2026-06-16	15:30	tarde	atendida	movil	Ecografía de control	2026-06-08 20:30:00	\N	\N	presencial	\N	2
18	4	4	3	1	2026-06-17	16:00	tarde	no_asistio	call_center		2026-06-08 21:00:00	otro	\N	presencial	\N	3
19	4	4	3	1	2026-06-18	16:30	tarde	confirmada	web	Control prenatal	2026-06-10 14:00:00	\N	\N	presencial	\N	1
20	4	4	3	1	2026-06-19	08:00	mañana	pendiente	ventanilla		2026-06-11 13:00:00	\N	\N	presencial	\N	2
\.


--
-- TOC entry 6058 (class 0 OID 17069)
-- Dependencies: 310
-- Data for Name: resultados_lab; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.resultados_lab (rsl_id, rsl_paciente, rsl_ci, rsl_estudio, rsl_fecha, rsl_valores, rsl_estado, rsl_medico_solicitante, rsl_solicitud_id, rsl_medico_id) FROM stdin;
1	Vargas Pinto, Carmen	3245678	Perfil lipídico	2026-06-11	[{"valor": "210 mg/dL", "alerta": true, "parametro": "Colesterol total", "referencia": "< 200 mg/dL"}, {"valor": "145 mg/dL", "alerta": false, "parametro": "Triglicéridos", "referencia": "< 150 mg/dL"}, {"valor": "52 mg/dL", "alerta": false, "parametro": "HDL", "referencia": "> 40 mg/dL"}, {"valor": "130 mg/dL", "alerta": true, "parametro": "LDL", "referencia": "< 100 mg/dL"}]	completo	Dra. Rojas	\N	\N
2	Quispe Lima, Pedro	5901234	Función tiroidea	2026-06-10	[{"valor": "3.2 µIU/mL", "alerta": false, "parametro": "TSH", "referencia": "0.4–4.0 µIU/mL"}, {"valor": "1.1 ng/mL", "alerta": false, "parametro": "T3", "referencia": "0.8–2.0 ng/mL"}, {"valor": "8.5 µg/dL", "alerta": false, "parametro": "T4", "referencia": "5.0–12.0 µg/dL"}]	completo	Dr. Mendoza	\N	\N
3	Mamani Quispe, Juan	4512378	Hemograma completo	2026-06-11	[{"valor": "10.2 g/dL", "alerta": true, "parametro": "Hemoglobina", "referencia": "13.5–17.5 g/dL"}, {"valor": "31%", "alerta": true, "parametro": "Hematocrito", "referencia": "41–53%"}, {"valor": "Pendiente", "alerta": false, "parametro": "Leucocitos", "referencia": "4,500–11,000/µL"}]	parcial	Dr. Mendoza	\N	\N
4	Flores Salinas, Ana María	6789012	Función renal	2026-06-11	[]	pendiente	Dr. Alvarado	\N	\N
\.


--
-- TOC entry 5967 (class 0 OID 16398)
-- Dependencies: 219
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.roles (rls_id, rls_nombre, rls_codigo, rls_descripcion, rls_estado) FROM stdin;
1	Administrador	admin	Acceso total al sistema	activo
2	Médico	medico	Profesional médico asistencial	activo
3	Enfermería	enfermeria	Personal de enfermería	activo
4	Farmacéutico	farmaceutico	Personal de farmacia hospitalaria	activo
5	Supervisor ASUSS	asuss	Supervisor regulatorio ASUSS	activo
6	Recepcionista	recepcionista	Personal de admisión y recepción	activo
7	Laboratorista	laboratorista	Técnico de laboratorio clínico	activo
\.


--
-- TOC entry 6158 (class 0 OID 18008)
-- Dependencies: 410
-- Data for Name: sanciones_planilla; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.sanciones_planilla (spl_id, spl_planilla_salarios_id, spl_fecha_limite_presentacion, spl_fecha_presentacion, spl_meses_atraso, spl_monto_base, spl_monto_multa, spl_estado, spl_observaciones, spl_creado_en) FROM stdin;
1	36	2026-05-31	2026-10-26	5	2094.22	104.71	PENDIENTE	Multa por presentación tardía (5 mes(es) de atraso - DS 25714)	2026-10-26 20:09:08.312
2	37	2026-04-30	2026-10-26	6	2094.22	125.65	PENDIENTE	Multa por presentación tardía (6 mes(es) de atraso - DS 25714)	2026-10-26 20:23:46.015
3	38	2026-07-31	2026-10-29	3	2094.22	62.83	PENDIENTE	Multa por presentación tardía (3 mes(es) de atraso - DS 25714)	2026-10-29 15:57:10.017
\.


--
-- TOC entry 6120 (class 0 OID 17535)
-- Dependencies: 372
-- Data for Name: servicios_ambulancia; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.servicios_ambulancia (sva_id, sva_ambulancia_id, sva_personal_id, sva_tipo_servicio, sva_paciente, sva_ci, sva_triaje_id, sva_origen, sva_destino, sva_fecha_salida, sva_fecha_llegada, sva_estado, sva_observaciones, sva_creado_en) FROM stdin;
\.


--
-- TOC entry 6046 (class 0 OID 17005)
-- Dependencies: 298
-- Data for Name: solicitudes_alta; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.solicitudes_alta (alt_id, alt_nombre, alt_ci, alt_cama, alt_medico, alt_diagnostico, alt_fecha_ingreso, alt_dias_internado, alt_estado_alta, alt_condicion_egreso, alt_epicrisis, alt_fecha_procesada, alt_indicaciones, alt_paciente_id, alt_tipo_alta) FROM stdin;
1	Gutierrez Vda. de Lima	2345678	101-A	Dra. Rojas	Diabetes mellitus descompensada	2026-06-07	4	pendiente	\N	\N	\N	\N	\N	\N
\.


--
-- TOC entry 6060 (class 0 OID 17079)
-- Dependencies: 312
-- Data for Name: solicitudes_imagen; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.solicitudes_imagen (sim_id, sim_paciente, sim_ci, sim_estudio, sim_tipo, sim_medico_solicitante, sim_fecha, sim_estado, sim_urgente, sim_medico_id) FROM stdin;
1	Mamani Quispe, Juan	4512378	Radiografía de tórax PA	radiografia	Dr. Mendoza	2026-06-11	pendiente	f	\N
2	Flores Salinas, Ana María	6789012	Ecografía abdominal	ecografia	Dra. Rojas	2026-06-11	programada	f	\N
3	Vargas Pinto, Carmen	3245678	TAC de cráneo sin contraste	tomografia	Dr. Alvarado	2026-06-11	pendiente	t	\N
4	Quispe Lima, Pedro	5901234	RMN de columna lumbar	resonancia	Dr. Mendoza	2026-06-10	realizada	f	\N
\.


--
-- TOC entry 6054 (class 0 OID 17048)
-- Dependencies: 306
-- Data for Name: solicitudes_lab; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.solicitudes_lab (sol_id, sol_paciente, sol_ci, sol_estudios, sol_medico_solicitante, sol_fecha, sol_hora, sol_estado, sol_urgente, sol_medico_id) FROM stdin;
1	Mamani Quispe, Juan	4512378	{"Hemograma completo","Glucosa en ayunas"}	Dr. Mendoza	2026-06-11	08:30	pendiente	f	\N
2	Flores Salinas, Ana María	6789012	{Urea,Creatinina,"Ácido úrico"}	Dr. Alvarado	2026-06-11	09:15	en_proceso	t	\N
3	Vargas Pinto, Carmen	3245678	{"Colesterol total",Triglicéridos,HDL,LDL}	Dra. Rojas	2026-06-11	10:00	completada	f	\N
4	Quispe Lima, Pedro	5901234	{TSH,T3,T4}	Dr. Mendoza	2026-06-10	14:30	completada	f	\N
\.


--
-- TOC entry 6112 (class 0 OID 17449)
-- Dependencies: 364
-- Data for Name: solicitudes_transfusion; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.solicitudes_transfusion (sot_id, sot_ci, sot_paciente, sot_medico_id, sot_tipo_sangre_requerido, sot_componente_requerido, sot_cantidad_unidades, sot_urgente, sot_estado, sot_unidad_asignada_id, sot_creado_en, sot_persona_id) FROM stdin;
\.


--
-- TOC entry 6048 (class 0 OID 17015)
-- Dependencies: 300
-- Data for Name: triaje; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.triaje (trj_id, trj_nombre, trj_ci, trj_edad, trj_genero, trj_nivel, trj_color, trj_motivo, trj_hora_ingreso, trj_estado, trj_urgente, trj_diagnostico_id, trj_estado_egreso, trj_observaciones, trj_procedimientos) FROM stdin;
1	Mamani Quispe, Juan	4512378	45	M	II	naranja	Dolor torácico irradiado al brazo	08:15	en_atencion	t	\N	\N	\N	\N
2	Flores Lima, Carmen	6789012	32	F	III	amarillo	Fiebre alta y cefalea intensa	09:00	espera	f	\N	\N	\N	\N
3	Condori Apaza, Luis	2134567	68	M	I	rojo	Paro cardiorrespiratorio	09:30	en_atencion	t	\N	\N	\N	\N
4	Vargas Ríos, María	8901234	25	F	IV	verde	Trauma en tobillo derecho	10:00	espera	f	\N	\N	\N	\N
5	Quispe Mamani, Pedro	5678901	58	M	III	amarillo	Crisis hipertensiva	10:20	observacion	f	\N	\N	\N	\N
\.


--
-- TOC entry 6110 (class 0 OID 17439)
-- Dependencies: 362
-- Data for Name: unidades_sangre; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.unidades_sangre (uds_id, uds_codigo, uds_tipo_sangre, uds_componente, uds_donante_id, uds_fecha_extraccion, uds_fecha_vencimiento, uds_estado) FROM stdin;
\.


--
-- TOC entry 5969 (class 0 OID 16408)
-- Dependencies: 221
-- Data for Name: usuarios; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.usuarios (srs_id, srs_nombre, srs_apellido, srs_email, srs_usuario, srs_password_hash, srs_rol_id, srs_establecimiento_id, srs_estado, srs_creado_en) FROM stdin;
1	Administrador	Sistema	admin@integra.gob.bo	admin	$2b$10$GqJidYHYFh0lD/Cz8Oa63e9hUcS3oP785ueVbaMocy5Bj28hNnDMm	1	1	activo	2026-01-01 04:00:00
2	Carlos Alberto	Mendoza Quiroga	cmendoza@integra.gob.bo	cmendoza	$2b$10$mHccALgta0Fh1BX8U.ZKru297pHuK5e0py5JhDkkaiFlJ3wDhjnVO	2	1	activo	2026-01-15 12:00:00
3	Ana María	Flores Salinas	aflores@integra.gob.bo	aflores	$2b$10$fUI.MWhvgajA5gpTwr7OVehlDqkRRKqVSO3snsl86c6TpLFZrRPZe	3	1	activo	2026-01-20 12:00:00
4	Roberto	Vargas Pinto	rvargas@integra.gob.bo	rvargas	$2b$10$GMR7bApxKQT2K/LxFTcBV.BTQr6cu8J2.BnUMNlH7K52aPK7G/qte	4	1	activo	2026-02-01 12:00:00
5	Supervisora	ASUSS Nacional	supervisor@asuss.gob.bo	asuss	$2b$10$BVEaw8/HW.jNJ3wgM27yfeAJRZhbbwpaYIoX62cuklhvTcEqwLYp2	5	\N	activo	2026-01-01 04:00:00
\.


--
-- TOC entry 6102 (class 0 OID 17397)
-- Dependencies: 354
-- Data for Name: vacunas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.vacunas (vac_id, vac_nombre, vac_fabricante, vac_enfermedad_prevenida, vac_dosis_requeridas, vac_estado) FROM stdin;
\.


--
-- TOC entry 6132 (class 0 OID 17642)
-- Dependencies: 384
-- Data for Name: validaciones_identidad; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.validaciones_identidad (vld_id, vld_persona_id, vld_fuente, vld_resultado, vld_estado_resultante, vld_campos_observados, vld_respuesta_cruda, vld_mensaje, vld_usuario_id, vld_fecha_consulta) FROM stdin;
2	7	SEGIP	NO_COINCIDE	OBSERVADO	["primerApellido", "fechaNacimiento"]	{"simulado": true, "consultado": "4567123", "registroCivil": {"nombres": "GLADYS", "primerApellido": "CONDORI (difiere)"}}	Los datos registrados no coinciden con el registro civil	1	2026-10-29 12:59:58.746
3	9	SEGIP	NO_ENCONTRADO	NO_VALIDADO	["numeroDocumento"]	{"simulado": true, "consultado": "2298456"}	El documento 2298456 no figura en el registro civil	1	2026-10-29 13:08:01.42
4	9	SEGIP	NO_ENCONTRADO	NO_VALIDADO	["numeroDocumento"]	{"simulado": true, "consultado": "2298456"}	El documento 2298456 no figura en el registro civil	1	2026-10-29 13:08:05.246
5	7	SEGIP	NO_COINCIDE	OBSERVADO	["primerApellido", "fechaNacimiento"]	{"simulado": true, "consultado": "4567123", "registroCivil": {"nombres": "GLADYS", "primerApellido": "CONDORI (difiere)"}}	Los datos registrados no coinciden con el registro civil	1	2026-10-29 13:08:06.504
6	10	SEGIP	NO_ENCONTRADO	NO_VALIDADO	["numeroDocumento"]	{"simulado": true}	La persona no tiene documento de identidad registrado	1	2026-10-29 13:08:07.862
7	7	SEGIP	NO_COINCIDE	OBSERVADO	["primerApellido", "fechaNacimiento"]	{"simulado": true, "consultado": "4567123", "registroCivil": {"nombres": "GLADYS", "primerApellido": "CONDORI (difiere)"}}	Los datos registrados no coinciden con el registro civil	1	2026-10-29 16:24:06.665
\.


--
-- TOC entry 6278 (class 0 OID 0)
-- Dependencies: 377
-- Name: afiliaciones_afl_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.afiliaciones_afl_id_seq', 7, true);


--
-- TOC entry 6279 (class 0 OID 0)
-- Dependencies: 241
-- Name: almacenes_alm_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.almacenes_alm_id_seq', 6, true);


--
-- TOC entry 6280 (class 0 OID 0)
-- Dependencies: 331
-- Name: ambulancia_programacion_apg_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.ambulancia_programacion_apg_id_seq', 5, true);


--
-- TOC entry 6281 (class 0 OID 0)
-- Dependencies: 327
-- Name: ambulancias_amb_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.ambulancias_amb_id_seq', 3, true);


--
-- TOC entry 6282 (class 0 OID 0)
-- Dependencies: 355
-- Name: aplicaciones_vacuna_apv_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.aplicaciones_vacuna_apv_id_seq', 1, false);


--
-- TOC entry 6283 (class 0 OID 0)
-- Dependencies: 325
-- Name: archivos_adjuntos_adj_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.archivos_adjuntos_adj_id_seq', 1, true);


--
-- TOC entry 6284 (class 0 OID 0)
-- Dependencies: 293
-- Name: asignaciones_dieta_dta_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.asignaciones_dieta_dta_id_seq', 3, true);


--
-- TOC entry 6285 (class 0 OID 0)
-- Dependencies: 385
-- Name: auditoria_afiliacion_ada_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.auditoria_afiliacion_ada_id_seq', 7, true);


--
-- TOC entry 6286 (class 0 OID 0)
-- Dependencies: 247
-- Name: ausencias_aus_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.ausencias_aus_id_seq', 3, true);


--
-- TOC entry 6287 (class 0 OID 0)
-- Dependencies: 399
-- Name: bajas_baj_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.bajas_baj_id_seq', 1, true);


--
-- TOC entry 6288 (class 0 OID 0)
-- Dependencies: 421
-- Name: bloqueos_mora_blm_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.bloqueos_mora_blm_id_seq', 1, false);


--
-- TOC entry 6289 (class 0 OID 0)
-- Dependencies: 267
-- Name: camas_cms_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.camas_cms_id_seq', 7, true);


--
-- TOC entry 6290 (class 0 OID 0)
-- Dependencies: 277
-- Name: camas_uti_cut_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.camas_uti_cut_id_seq', 6, true);


--
-- TOC entry 6291 (class 0 OID 0)
-- Dependencies: 339
-- Name: caso_social_derivaciones_csd_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.caso_social_derivaciones_csd_id_seq', 1, true);


--
-- TOC entry 6292 (class 0 OID 0)
-- Dependencies: 337
-- Name: caso_social_seguimientos_css_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.caso_social_seguimientos_css_id_seq', 1, true);


--
-- TOC entry 6293 (class 0 OID 0)
-- Dependencies: 335
-- Name: casos_sociales_cst_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.casos_sociales_cst_id_seq', 2, true);


--
-- TOC entry 6294 (class 0 OID 0)
-- Dependencies: 285
-- Name: checklist_preoperatorio_pre_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.checklist_preoperatorio_pre_id_seq', 2, true);


--
-- TOC entry 6295 (class 0 OID 0)
-- Dependencies: 347
-- Name: configuracion_interoperabilidad_cfi_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.configuracion_interoperabilidad_cfi_id_seq', 1, false);


--
-- TOC entry 6296 (class 0 OID 0)
-- Dependencies: 343
-- Name: consentimientos_acceso_cac_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.consentimientos_acceso_cac_id_seq', 1, false);


--
-- TOC entry 6297 (class 0 OID 0)
-- Dependencies: 369
-- Name: consentimientos_procedimiento_cop_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.consentimientos_procedimiento_cop_id_seq', 1, false);


--
-- TOC entry 6298 (class 0 OID 0)
-- Dependencies: 357
-- Name: consultas_odontologicas_cod_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.consultas_odontologicas_cod_id_seq', 1, false);


--
-- TOC entry 6299 (class 0 OID 0)
-- Dependencies: 231
-- Name: consultorios_cns_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.consultorios_cns_id_seq', 6, true);


--
-- TOC entry 6300 (class 0 OID 0)
-- Dependencies: 417
-- Name: convenios_pago_cvp_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.convenios_pago_cvp_id_seq', 1, false);


--
-- TOC entry 6301 (class 0 OID 0)
-- Dependencies: 419
-- Name: cuotas_convenio_cuc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.cuotas_convenio_cuc_id_seq', 1, false);


--
-- TOC entry 6302 (class 0 OID 0)
-- Dependencies: 403
-- Name: detalles_aporte_dap_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.detalles_aporte_dap_id_seq', 61, true);


--
-- TOC entry 6303 (class 0 OID 0)
-- Dependencies: 397
-- Name: detalles_planilla_cotizacion_dpc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.detalles_planilla_cotizacion_dpc_id_seq', 7, true);


--
-- TOC entry 6304 (class 0 OID 0)
-- Dependencies: 237
-- Name: diagnosticos_dgn_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.diagnosticos_dgn_id_seq', 8, true);


--
-- TOC entry 6305 (class 0 OID 0)
-- Dependencies: 381
-- Name: documentos_respaldo_dcr_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.documentos_respaldo_dcr_id_seq', 3, true);


--
-- TOC entry 6306 (class 0 OID 0)
-- Dependencies: 359
-- Name: donantes_sangre_dsg_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.donantes_sangre_dsg_id_seq', 1, false);


--
-- TOC entry 6307 (class 0 OID 0)
-- Dependencies: 243
-- Name: empresas_mpr_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.empresas_mpr_id_seq', 4, true);


--
-- TOC entry 6308 (class 0 OID 0)
-- Dependencies: 365
-- Name: enfermedades_notificables_enn_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.enfermedades_notificables_enn_id_seq', 1, false);


--
-- TOC entry 6309 (class 0 OID 0)
-- Dependencies: 235
-- Name: enfermeras_enf_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.enfermeras_enf_id_seq', 5, true);


--
-- TOC entry 6310 (class 0 OID 0)
-- Dependencies: 271
-- Name: equipos_imagen_eqp_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.equipos_imagen_eqp_id_seq', 7, true);


--
-- TOC entry 6311 (class 0 OID 0)
-- Dependencies: 273
-- Name: equipos_lab_eql_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.equipos_lab_eql_id_seq', 8, true);


--
-- TOC entry 6312 (class 0 OID 0)
-- Dependencies: 279
-- Name: equipos_uti_equ_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.equipos_uti_equ_id_seq', 10, true);


--
-- TOC entry 6313 (class 0 OID 0)
-- Dependencies: 229
-- Name: especialidades_spc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.especialidades_spc_id_seq', 15, true);


--
-- TOC entry 6314 (class 0 OID 0)
-- Dependencies: 227
-- Name: establecimientos_stb_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.establecimientos_stb_id_seq', 5, true);


--
-- TOC entry 6315 (class 0 OID 0)
-- Dependencies: 341
-- Name: estudios_dicom_edc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.estudios_dicom_edc_id_seq', 1, false);


--
-- TOC entry 6316 (class 0 OID 0)
-- Dependencies: 275
-- Name: estudios_lab_est_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.estudios_lab_est_id_seq', 15, true);


--
-- TOC entry 6317 (class 0 OID 0)
-- Dependencies: 321
-- Name: eventos_auditoria_aud_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.eventos_auditoria_aud_id_seq', 7, true);


--
-- TOC entry 6318 (class 0 OID 0)
-- Dependencies: 351
-- Name: eventos_dicom_evd_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.eventos_dicom_evd_id_seq', 1, false);


--
-- TOC entry 6319 (class 0 OID 0)
-- Dependencies: 317
-- Name: eventos_trazabilidad_trz_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.eventos_trazabilidad_trz_id_seq', 68, true);


--
-- TOC entry 6320 (class 0 OID 0)
-- Dependencies: 291
-- Name: evoluciones_medicas_vlc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.evoluciones_medicas_vlc_id_seq', 4, true);


--
-- TOC entry 6321 (class 0 OID 0)
-- Dependencies: 387
-- Name: fichas_ginecologicas_fgi_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.fichas_ginecologicas_fgi_id_seq', 1, false);


--
-- TOC entry 6322 (class 0 OID 0)
-- Dependencies: 389
-- Name: fichas_obstetricas_fob_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.fichas_obstetricas_fob_id_seq', 1, false);


--
-- TOC entry 6323 (class 0 OID 0)
-- Dependencies: 393
-- Name: fichas_oftalmologicas_fof_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.fichas_oftalmologicas_fof_id_seq', 1, false);


--
-- TOC entry 6324 (class 0 OID 0)
-- Dependencies: 391
-- Name: fichas_pediatricas_fpe_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.fichas_pediatricas_fpe_id_seq', 1, false);


--
-- TOC entry 6325 (class 0 OID 0)
-- Dependencies: 333
-- Name: hl7_mensajes_hl7_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.hl7_mensajes_hl7_id_seq', 1, true);


--
-- TOC entry 6326 (class 0 OID 0)
-- Dependencies: 319
-- Name: indicadores_asuss_ind_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.indicadores_asuss_ind_id_seq', 8, true);


--
-- TOC entry 6327 (class 0 OID 0)
-- Dependencies: 415
-- Name: informes_coactivos_ipc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.informes_coactivos_ipc_id_seq', 1, false);


--
-- TOC entry 6328 (class 0 OID 0)
-- Dependencies: 315
-- Name: informes_imagen_inf_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.informes_imagen_inf_id_seq', 2, true);


--
-- TOC entry 6329 (class 0 OID 0)
-- Dependencies: 259
-- Name: ingresos_cabecera_igc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.ingresos_cabecera_igc_id_seq', 4, true);


--
-- TOC entry 6330 (class 0 OID 0)
-- Dependencies: 261
-- Name: ingresos_detalle_igd_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.ingresos_detalle_igd_id_seq', 9, true);


--
-- TOC entry 6331 (class 0 OID 0)
-- Dependencies: 349
-- Name: instancias_dicom_ind_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.instancias_dicom_ind_id_seq', 1, false);


--
-- TOC entry 6332 (class 0 OID 0)
-- Dependencies: 249
-- Name: interconsultas_itc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.interconsultas_itc_id_seq', 3, true);


--
-- TOC entry 6333 (class 0 OID 0)
-- Dependencies: 255
-- Name: inventarios_nvn_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.inventarios_nvn_id_seq', 5, true);


--
-- TOC entry 6334 (class 0 OID 0)
-- Dependencies: 295
-- Name: kardex_pacientes_kdx_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.kardex_pacientes_kdx_id_seq', 2, true);


--
-- TOC entry 6335 (class 0 OID 0)
-- Dependencies: 407
-- Name: liquidaciones_mora_lqm_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.liquidaciones_mora_lqm_id_seq', 1, false);


--
-- TOC entry 6336 (class 0 OID 0)
-- Dependencies: 405
-- Name: matriz_control_aportes_mca_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.matriz_control_aportes_mca_id_seq', 8, true);


--
-- TOC entry 6337 (class 0 OID 0)
-- Dependencies: 239
-- Name: medicamentos_mdm_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.medicamentos_mdm_id_seq', 8, true);


--
-- TOC entry 6338 (class 0 OID 0)
-- Dependencies: 233
-- Name: medicos_mdc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.medicos_mdc_id_seq', 6, true);


--
-- TOC entry 6339 (class 0 OID 0)
-- Dependencies: 225
-- Name: menus_mns_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.menus_mns_id_seq', 2303, true);


--
-- TOC entry 6340 (class 0 OID 0)
-- Dependencies: 222
-- Name: modulos_mdl_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.modulos_mdl_id_seq', 23, true);


--
-- TOC entry 6341 (class 0 OID 0)
-- Dependencies: 281
-- Name: monitoreo_uti_mtu_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.monitoreo_uti_mtu_id_seq', 3, true);


--
-- TOC entry 6342 (class 0 OID 0)
-- Dependencies: 307
-- Name: muestras_lab_mst_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.muestras_lab_mst_id_seq', 5, true);


--
-- TOC entry 6343 (class 0 OID 0)
-- Dependencies: 411
-- Name: notas_aviso_nav_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.notas_aviso_nav_id_seq', 1, false);


--
-- TOC entry 6344 (class 0 OID 0)
-- Dependencies: 413
-- Name: notas_cargo_nca_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.notas_cargo_nca_id_seq', 1, false);


--
-- TOC entry 6345 (class 0 OID 0)
-- Dependencies: 345
-- Name: notas_consulta_ntc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.notas_consulta_ntc_id_seq', 1, false);


--
-- TOC entry 6346 (class 0 OID 0)
-- Dependencies: 367
-- Name: notificaciones_epidemiologicas_noe_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.notificaciones_epidemiologicas_noe_id_seq', 1, false);


--
-- TOC entry 6347 (class 0 OID 0)
-- Dependencies: 289
-- Name: pacientes_internados_ntr_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.pacientes_internados_ntr_id_seq', 3, true);


--
-- TOC entry 6348 (class 0 OID 0)
-- Dependencies: 301
-- Name: pacientes_observacion_obs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.pacientes_observacion_obs_id_seq', 3, true);


--
-- TOC entry 6349 (class 0 OID 0)
-- Dependencies: 329
-- Name: personal_ambulancia_pam_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.personal_ambulancia_pam_id_seq', 4, true);


--
-- TOC entry 6350 (class 0 OID 0)
-- Dependencies: 375
-- Name: personas_per_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.personas_per_id_seq', 10, true);


--
-- TOC entry 6351 (class 0 OID 0)
-- Dependencies: 373
-- Name: planificaciones_medicas_pln_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.planificaciones_medicas_pln_id_seq', 50, true);


--
-- TOC entry 6352 (class 0 OID 0)
-- Dependencies: 395
-- Name: planillas_cotizacion_plc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.planillas_cotizacion_plc_id_seq', 4, true);


--
-- TOC entry 6353 (class 0 OID 0)
-- Dependencies: 401
-- Name: planillas_salarios_pls_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.planillas_salarios_pls_id_seq', 38, true);


--
-- TOC entry 6354 (class 0 OID 0)
-- Dependencies: 287
-- Name: postoperatorio_pop_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.postoperatorio_pop_id_seq', 2, true);


--
-- TOC entry 6355 (class 0 OID 0)
-- Dependencies: 253
-- Name: prescripcion_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.prescripcion_items_id_seq', 3, true);


--
-- TOC entry 6356 (class 0 OID 0)
-- Dependencies: 251
-- Name: prescripciones_prs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.prescripciones_prs_id_seq', 2, true);


--
-- TOC entry 6357 (class 0 OID 0)
-- Dependencies: 313
-- Name: programacion_imagen_pim_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.programacion_imagen_pim_id_seq', 4, true);


--
-- TOC entry 6358 (class 0 OID 0)
-- Dependencies: 283
-- Name: programacion_quirurgica_crg_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.programacion_quirurgica_crg_id_seq', 4, true);


--
-- TOC entry 6359 (class 0 OID 0)
-- Dependencies: 269
-- Name: quirofanos_qrf_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.quirofanos_qrf_id_seq', 4, true);


--
-- TOC entry 6360 (class 0 OID 0)
-- Dependencies: 257
-- Name: reacciones_adversas_rva_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.reacciones_adversas_rva_id_seq', 5, true);


--
-- TOC entry 6361 (class 0 OID 0)
-- Dependencies: 303
-- Name: recursos_emergencia_rec_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.recursos_emergencia_rec_id_seq', 6, true);


--
-- TOC entry 6362 (class 0 OID 0)
-- Dependencies: 379
-- Name: relaciones_familiares_rlf_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.relaciones_familiares_rlf_id_seq', 4, true);


--
-- TOC entry 6363 (class 0 OID 0)
-- Dependencies: 263
-- Name: remisiones_cabecera_rmc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.remisiones_cabecera_rmc_id_seq', 4, true);


--
-- TOC entry 6364 (class 0 OID 0)
-- Dependencies: 265
-- Name: remisiones_detalle_rmd_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.remisiones_detalle_rmd_id_seq', 9, true);


--
-- TOC entry 6365 (class 0 OID 0)
-- Dependencies: 323
-- Name: reportes_asuss_rpt_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.reportes_asuss_rpt_id_seq', 8, true);


--
-- TOC entry 6366 (class 0 OID 0)
-- Dependencies: 245
-- Name: reservas_rsr_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.reservas_rsr_id_seq', 20, true);


--
-- TOC entry 6367 (class 0 OID 0)
-- Dependencies: 309
-- Name: resultados_lab_rsl_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.resultados_lab_rsl_id_seq', 4, true);


--
-- TOC entry 6368 (class 0 OID 0)
-- Dependencies: 218
-- Name: roles_rls_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.roles_rls_id_seq', 7, true);


--
-- TOC entry 6369 (class 0 OID 0)
-- Dependencies: 409
-- Name: sanciones_planilla_spl_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.sanciones_planilla_spl_id_seq', 3, true);


--
-- TOC entry 6370 (class 0 OID 0)
-- Dependencies: 371
-- Name: servicios_ambulancia_sva_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.servicios_ambulancia_sva_id_seq', 1, false);


--
-- TOC entry 6371 (class 0 OID 0)
-- Dependencies: 297
-- Name: solicitudes_alta_alt_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.solicitudes_alta_alt_id_seq', 1, true);


--
-- TOC entry 6372 (class 0 OID 0)
-- Dependencies: 311
-- Name: solicitudes_imagen_sim_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.solicitudes_imagen_sim_id_seq', 4, true);


--
-- TOC entry 6373 (class 0 OID 0)
-- Dependencies: 305
-- Name: solicitudes_lab_sol_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.solicitudes_lab_sol_id_seq', 4, true);


--
-- TOC entry 6374 (class 0 OID 0)
-- Dependencies: 363
-- Name: solicitudes_transfusion_sot_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.solicitudes_transfusion_sot_id_seq', 1, false);


--
-- TOC entry 6375 (class 0 OID 0)
-- Dependencies: 299
-- Name: triaje_trj_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.triaje_trj_id_seq', 5, true);


--
-- TOC entry 6376 (class 0 OID 0)
-- Dependencies: 361
-- Name: unidades_sangre_uds_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.unidades_sangre_uds_id_seq', 1, false);


--
-- TOC entry 6377 (class 0 OID 0)
-- Dependencies: 220
-- Name: usuarios_srs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.usuarios_srs_id_seq', 5, true);


--
-- TOC entry 6378 (class 0 OID 0)
-- Dependencies: 353
-- Name: vacunas_vac_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.vacunas_vac_id_seq', 1, false);


--
-- TOC entry 6379 (class 0 OID 0)
-- Dependencies: 383
-- Name: validaciones_identidad_vld_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.validaciones_identidad_vld_id_seq', 7, true);


--
-- TOC entry 5436 (class 2606 OID 16396)
-- Name: _prisma_migrations _prisma_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);


--
-- TOC entry 5624 (class 2606 OID 17618)
-- Name: afiliaciones afiliaciones_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.afiliaciones
    ADD CONSTRAINT afiliaciones_pkey PRIMARY KEY (afl_id);


--
-- TOC entry 5468 (class 2606 OID 16547)
-- Name: almacenes almacenes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.almacenes
    ADD CONSTRAINT almacenes_pkey PRIMARY KEY (alm_id);


--
-- TOC entry 5567 (class 2606 OID 17189)
-- Name: ambulancia_programacion ambulancia_programacion_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ambulancia_programacion
    ADD CONSTRAINT ambulancia_programacion_pkey PRIMARY KEY (apg_id);


--
-- TOC entry 5562 (class 2606 OID 17168)
-- Name: ambulancias ambulancias_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ambulancias
    ADD CONSTRAINT ambulancias_pkey PRIMARY KEY (amb_id);


--
-- TOC entry 5595 (class 2606 OID 17415)
-- Name: aplicaciones_vacuna aplicaciones_vacuna_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aplicaciones_vacuna
    ADD CONSTRAINT aplicaciones_vacuna_pkey PRIMARY KEY (apv_id);


--
-- TOC entry 5559 (class 2606 OID 17156)
-- Name: archivos_adjuntos archivos_adjuntos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.archivos_adjuntos
    ADD CONSTRAINT archivos_adjuntos_pkey PRIMARY KEY (adj_id);


--
-- TOC entry 5527 (class 2606 OID 16994)
-- Name: asignaciones_dieta asignaciones_dieta_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.asignaciones_dieta
    ADD CONSTRAINT asignaciones_dieta_pkey PRIMARY KEY (dta_id);


--
-- TOC entry 5637 (class 2606 OID 17660)
-- Name: auditoria_afiliacion auditoria_afiliacion_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.auditoria_afiliacion
    ADD CONSTRAINT auditoria_afiliacion_pkey PRIMARY KEY (ada_id);


--
-- TOC entry 5476 (class 2606 OID 16638)
-- Name: ausencias ausencias_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ausencias
    ADD CONSTRAINT ausencias_pkey PRIMARY KEY (aus_id);


--
-- TOC entry 5664 (class 2606 OID 17936)
-- Name: bajas bajas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bajas
    ADD CONSTRAINT bajas_pkey PRIMARY KEY (baj_id);


--
-- TOC entry 5707 (class 2606 OID 18086)
-- Name: bloqueos_mora bloqueos_mora_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bloqueos_mora
    ADD CONSTRAINT bloqueos_mora_pkey PRIMARY KEY (blm_id);


--
-- TOC entry 5499 (class 2606 OID 16852)
-- Name: camas camas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.camas
    ADD CONSTRAINT camas_pkey PRIMARY KEY (cms_id);


--
-- TOC entry 5511 (class 2606 OID 16911)
-- Name: camas_uti camas_uti_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.camas_uti
    ADD CONSTRAINT camas_uti_pkey PRIMARY KEY (cut_id);


--
-- TOC entry 5575 (class 2606 OID 17248)
-- Name: caso_social_derivaciones caso_social_derivaciones_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.caso_social_derivaciones
    ADD CONSTRAINT caso_social_derivaciones_pkey PRIMARY KEY (csd_id);


--
-- TOC entry 5573 (class 2606 OID 17237)
-- Name: caso_social_seguimientos caso_social_seguimientos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.caso_social_seguimientos
    ADD CONSTRAINT caso_social_seguimientos_pkey PRIMARY KEY (css_id);


--
-- TOC entry 5571 (class 2606 OID 17227)
-- Name: casos_sociales casos_sociales_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.casos_sociales
    ADD CONSTRAINT casos_sociales_pkey PRIMARY KEY (cst_id);


--
-- TOC entry 5519 (class 2606 OID 16953)
-- Name: checklist_preoperatorio checklist_preoperatorio_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.checklist_preoperatorio
    ADD CONSTRAINT checklist_preoperatorio_pkey PRIMARY KEY (pre_id);


--
-- TOC entry 5586 (class 2606 OID 17362)
-- Name: configuracion_interoperabilidad configuracion_interoperabilidad_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.configuracion_interoperabilidad
    ADD CONSTRAINT configuracion_interoperabilidad_pkey PRIMARY KEY (cfi_id);


--
-- TOC entry 5582 (class 2606 OID 17289)
-- Name: consentimientos_acceso consentimientos_acceso_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consentimientos_acceso
    ADD CONSTRAINT consentimientos_acceso_pkey PRIMARY KEY (cac_id);


--
-- TOC entry 5612 (class 2606 OID 17491)
-- Name: consentimientos_procedimiento consentimientos_procedimiento_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consentimientos_procedimiento
    ADD CONSTRAINT consentimientos_procedimiento_pkey PRIMARY KEY (cop_id);


--
-- TOC entry 5598 (class 2606 OID 17427)
-- Name: consultas_odontologicas consultas_odontologicas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultas_odontologicas
    ADD CONSTRAINT consultas_odontologicas_pkey PRIMARY KEY (cod_id);


--
-- TOC entry 5456 (class 2606 OID 16497)
-- Name: consultorios consultorios_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultorios
    ADD CONSTRAINT consultorios_pkey PRIMARY KEY (cns_id);


--
-- TOC entry 5700 (class 2606 OID 18064)
-- Name: convenios_pago convenios_pago_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.convenios_pago
    ADD CONSTRAINT convenios_pago_pkey PRIMARY KEY (cvp_id);


--
-- TOC entry 5704 (class 2606 OID 18074)
-- Name: cuotas_convenio cuotas_convenio_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cuotas_convenio
    ADD CONSTRAINT cuotas_convenio_pkey PRIMARY KEY (cuc_id);


--
-- TOC entry 5671 (class 2606 OID 17982)
-- Name: detalles_aporte detalles_aporte_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.detalles_aporte
    ADD CONSTRAINT detalles_aporte_pkey PRIMARY KEY (dap_id);


--
-- TOC entry 5660 (class 2606 OID 17912)
-- Name: detalles_planilla_cotizacion detalles_planilla_cotizacion_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.detalles_planilla_cotizacion
    ADD CONSTRAINT detalles_planilla_cotizacion_pkey PRIMARY KEY (dpc_id);


--
-- TOC entry 5462 (class 2606 OID 16527)
-- Name: diagnosticos diagnosticos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.diagnosticos
    ADD CONSTRAINT diagnosticos_pkey PRIMARY KEY (dgn_id);


--
-- TOC entry 5631 (class 2606 OID 17640)
-- Name: documentos_respaldo documentos_respaldo_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.documentos_respaldo
    ADD CONSTRAINT documentos_respaldo_pkey PRIMARY KEY (dcr_id);


--
-- TOC entry 5601 (class 2606 OID 17437)
-- Name: donantes_sangre donantes_sangre_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.donantes_sangre
    ADD CONSTRAINT donantes_sangre_pkey PRIMARY KEY (dsg_id);


--
-- TOC entry 5471 (class 2606 OID 16557)
-- Name: empresas empresas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.empresas
    ADD CONSTRAINT empresas_pkey PRIMARY KEY (mpr_id);


--
-- TOC entry 5608 (class 2606 OID 17469)
-- Name: enfermedades_notificables enfermedades_notificables_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enfermedades_notificables
    ADD CONSTRAINT enfermedades_notificables_pkey PRIMARY KEY (enn_id);


--
-- TOC entry 5460 (class 2606 OID 16517)
-- Name: enfermeras enfermeras_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enfermeras
    ADD CONSTRAINT enfermeras_pkey PRIMARY KEY (enf_id);


--
-- TOC entry 5503 (class 2606 OID 16874)
-- Name: equipos_imagen equipos_imagen_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.equipos_imagen
    ADD CONSTRAINT equipos_imagen_pkey PRIMARY KEY (eqp_id);


--
-- TOC entry 5506 (class 2606 OID 16884)
-- Name: equipos_lab equipos_lab_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.equipos_lab
    ADD CONSTRAINT equipos_lab_pkey PRIMARY KEY (eql_id);


--
-- TOC entry 5513 (class 2606 OID 16923)
-- Name: equipos_uti equipos_uti_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.equipos_uti
    ADD CONSTRAINT equipos_uti_pkey PRIMARY KEY (equ_id);


--
-- TOC entry 5453 (class 2606 OID 16487)
-- Name: especialidades especialidades_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.especialidades
    ADD CONSTRAINT especialidades_pkey PRIMARY KEY (spc_id);


--
-- TOC entry 5451 (class 2606 OID 16477)
-- Name: establecimientos establecimientos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.establecimientos
    ADD CONSTRAINT establecimientos_pkey PRIMARY KEY (stb_id);


--
-- TOC entry 5580 (class 2606 OID 17278)
-- Name: estudios_dicom estudios_dicom_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.estudios_dicom
    ADD CONSTRAINT estudios_dicom_pkey PRIMARY KEY (edc_id);


--
-- TOC entry 5509 (class 2606 OID 16894)
-- Name: estudios_lab estudios_lab_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.estudios_lab
    ADD CONSTRAINT estudios_lab_pkey PRIMARY KEY (est_id);


--
-- TOC entry 5555 (class 2606 OID 17137)
-- Name: eventos_auditoria eventos_auditoria_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.eventos_auditoria
    ADD CONSTRAINT eventos_auditoria_pkey PRIMARY KEY (aud_id);


--
-- TOC entry 5591 (class 2606 OID 17395)
-- Name: eventos_dicom eventos_dicom_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.eventos_dicom
    ADD CONSTRAINT eventos_dicom_pkey PRIMARY KEY (evd_id);


--
-- TOC entry 5551 (class 2606 OID 17117)
-- Name: eventos_trazabilidad eventos_trazabilidad_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.eventos_trazabilidad
    ADD CONSTRAINT eventos_trazabilidad_pkey PRIMARY KEY (trz_id);


--
-- TOC entry 5525 (class 2606 OID 16984)
-- Name: evoluciones_medicas evoluciones_medicas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.evoluciones_medicas
    ADD CONSTRAINT evoluciones_medicas_pkey PRIMARY KEY (vlc_id);


--
-- TOC entry 5641 (class 2606 OID 17790)
-- Name: fichas_ginecologicas fichas_ginecologicas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_ginecologicas
    ADD CONSTRAINT fichas_ginecologicas_pkey PRIMARY KEY (fgi_id);


--
-- TOC entry 5645 (class 2606 OID 17800)
-- Name: fichas_obstetricas fichas_obstetricas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_obstetricas
    ADD CONSTRAINT fichas_obstetricas_pkey PRIMARY KEY (fob_id);


--
-- TOC entry 5653 (class 2606 OID 17822)
-- Name: fichas_oftalmologicas fichas_oftalmologicas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_oftalmologicas
    ADD CONSTRAINT fichas_oftalmologicas_pkey PRIMARY KEY (fof_id);


--
-- TOC entry 5649 (class 2606 OID 17810)
-- Name: fichas_pediatricas fichas_pediatricas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_pediatricas
    ADD CONSTRAINT fichas_pediatricas_pkey PRIMARY KEY (fpe_id);


--
-- TOC entry 5569 (class 2606 OID 17199)
-- Name: hl7_mensajes hl7_mensajes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hl7_mensajes
    ADD CONSTRAINT hl7_mensajes_pkey PRIMARY KEY (hl7_id);


--
-- TOC entry 5553 (class 2606 OID 17128)
-- Name: indicadores_asuss indicadores_asuss_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.indicadores_asuss
    ADD CONSTRAINT indicadores_asuss_pkey PRIMARY KEY (ind_id);


--
-- TOC entry 5696 (class 2606 OID 18050)
-- Name: informes_coactivos informes_coactivos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.informes_coactivos
    ADD CONSTRAINT informes_coactivos_pkey PRIMARY KEY (ipc_id);


--
-- TOC entry 5549 (class 2606 OID 17108)
-- Name: informes_imagen informes_imagen_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.informes_imagen
    ADD CONSTRAINT informes_imagen_pkey PRIMARY KEY (inf_id);


--
-- TOC entry 5490 (class 2606 OID 16704)
-- Name: ingresos_cabecera ingresos_cabecera_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ingresos_cabecera
    ADD CONSTRAINT ingresos_cabecera_pkey PRIMARY KEY (igc_id);


--
-- TOC entry 5492 (class 2606 OID 16713)
-- Name: ingresos_detalle ingresos_detalle_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ingresos_detalle
    ADD CONSTRAINT ingresos_detalle_pkey PRIMARY KEY (igd_id);


--
-- TOC entry 5589 (class 2606 OID 17373)
-- Name: instancias_dicom instancias_dicom_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.instancias_dicom
    ADD CONSTRAINT instancias_dicom_pkey PRIMARY KEY (ind_id);


--
-- TOC entry 5478 (class 2606 OID 16650)
-- Name: interconsultas interconsultas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.interconsultas
    ADD CONSTRAINT interconsultas_pkey PRIMARY KEY (itc_id);


--
-- TOC entry 5485 (class 2606 OID 16680)
-- Name: inventarios inventarios_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inventarios
    ADD CONSTRAINT inventarios_pkey PRIMARY KEY (nvn_id);


--
-- TOC entry 5529 (class 2606 OID 17003)
-- Name: kardex_pacientes kardex_pacientes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.kardex_pacientes
    ADD CONSTRAINT kardex_pacientes_pkey PRIMARY KEY (kdx_id);


--
-- TOC entry 5679 (class 2606 OID 18006)
-- Name: liquidaciones_mora liquidaciones_mora_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.liquidaciones_mora
    ADD CONSTRAINT liquidaciones_mora_pkey PRIMARY KEY (lqm_id);


--
-- TOC entry 5676 (class 2606 OID 17994)
-- Name: matriz_control_aportes matriz_control_aportes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.matriz_control_aportes
    ADD CONSTRAINT matriz_control_aportes_pkey PRIMARY KEY (mca_id);


--
-- TOC entry 5465 (class 2606 OID 16537)
-- Name: medicamentos medicamentos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.medicamentos
    ADD CONSTRAINT medicamentos_pkey PRIMARY KEY (mdm_id);


--
-- TOC entry 5458 (class 2606 OID 16507)
-- Name: medicos medicos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.medicos
    ADD CONSTRAINT medicos_pkey PRIMARY KEY (mdc_id);


--
-- TOC entry 5449 (class 2606 OID 16444)
-- Name: menus menus_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.menus
    ADD CONSTRAINT menus_pkey PRIMARY KEY (mns_id);


--
-- TOC entry 5447 (class 2606 OID 16433)
-- Name: modulo_rol modulo_rol_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.modulo_rol
    ADD CONSTRAINT modulo_rol_pkey PRIMARY KEY (mdl_id, rls_id);


--
-- TOC entry 5445 (class 2606 OID 16428)
-- Name: modulos modulos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.modulos
    ADD CONSTRAINT modulos_pkey PRIMARY KEY (mdl_id);


--
-- TOC entry 5515 (class 2606 OID 16933)
-- Name: monitoreo_uti monitoreo_uti_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monitoreo_uti
    ADD CONSTRAINT monitoreo_uti_pkey PRIMARY KEY (mtu_id);


--
-- TOC entry 5541 (class 2606 OID 17067)
-- Name: muestras_lab muestras_lab_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.muestras_lab
    ADD CONSTRAINT muestras_lab_pkey PRIMARY KEY (mst_id);


--
-- TOC entry 5686 (class 2606 OID 18028)
-- Name: notas_aviso notas_aviso_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_aviso
    ADD CONSTRAINT notas_aviso_pkey PRIMARY KEY (nav_id);


--
-- TOC entry 5691 (class 2606 OID 18039)
-- Name: notas_cargo notas_cargo_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_cargo
    ADD CONSTRAINT notas_cargo_pkey PRIMARY KEY (nca_id);


--
-- TOC entry 5584 (class 2606 OID 17348)
-- Name: notas_consulta notas_consulta_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_consulta
    ADD CONSTRAINT notas_consulta_pkey PRIMARY KEY (ntc_id);


--
-- TOC entry 5610 (class 2606 OID 17480)
-- Name: notificaciones_epidemiologicas notificaciones_epidemiologicas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones_epidemiologicas
    ADD CONSTRAINT notificaciones_epidemiologicas_pkey PRIMARY KEY (noe_id);


--
-- TOC entry 5523 (class 2606 OID 16975)
-- Name: pacientes_internados pacientes_internados_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pacientes_internados
    ADD CONSTRAINT pacientes_internados_pkey PRIMARY KEY (ntr_id);


--
-- TOC entry 5535 (class 2606 OID 17037)
-- Name: pacientes_observacion pacientes_observacion_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pacientes_observacion
    ADD CONSTRAINT pacientes_observacion_pkey PRIMARY KEY (obs_id);


--
-- TOC entry 5565 (class 2606 OID 17178)
-- Name: personal_ambulancia personal_ambulancia_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.personal_ambulancia
    ADD CONSTRAINT personal_ambulancia_pkey PRIMARY KEY (pam_id);


--
-- TOC entry 5621 (class 2606 OID 17607)
-- Name: personas personas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.personas
    ADD CONSTRAINT personas_pkey PRIMARY KEY (per_id);


--
-- TOC entry 5616 (class 2606 OID 17569)
-- Name: planificaciones_medicas planificaciones_medicas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planificaciones_medicas
    ADD CONSTRAINT planificaciones_medicas_pkey PRIMARY KEY (pln_id);


--
-- TOC entry 5655 (class 2606 OID 17899)
-- Name: planillas_cotizacion planillas_cotizacion_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planillas_cotizacion
    ADD CONSTRAINT planillas_cotizacion_pkey PRIMARY KEY (plc_id);


--
-- TOC entry 5666 (class 2606 OID 17971)
-- Name: planillas_salarios planillas_salarios_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planillas_salarios
    ADD CONSTRAINT planillas_salarios_pkey PRIMARY KEY (pls_id);


--
-- TOC entry 5521 (class 2606 OID 16964)
-- Name: postoperatorio postoperatorio_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.postoperatorio
    ADD CONSTRAINT postoperatorio_pkey PRIMARY KEY (pop_id);


--
-- TOC entry 5483 (class 2606 OID 16670)
-- Name: prescripcion_items prescripcion_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.prescripcion_items
    ADD CONSTRAINT prescripcion_items_pkey PRIMARY KEY (id);


--
-- TOC entry 5480 (class 2606 OID 16661)
-- Name: prescripciones prescripciones_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.prescripciones
    ADD CONSTRAINT prescripciones_pkey PRIMARY KEY (prs_id);


--
-- TOC entry 5547 (class 2606 OID 17098)
-- Name: programacion_imagen programacion_imagen_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programacion_imagen
    ADD CONSTRAINT programacion_imagen_pkey PRIMARY KEY (pim_id);


--
-- TOC entry 5517 (class 2606 OID 16944)
-- Name: programacion_quirurgica programacion_quirurgica_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programacion_quirurgica
    ADD CONSTRAINT programacion_quirurgica_pkey PRIMARY KEY (crg_id);


--
-- TOC entry 5501 (class 2606 OID 16864)
-- Name: quirofanos quirofanos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.quirofanos
    ADD CONSTRAINT quirofanos_pkey PRIMARY KEY (qrf_id);


--
-- TOC entry 5487 (class 2606 OID 16692)
-- Name: reacciones_adversas reacciones_adversas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reacciones_adversas
    ADD CONSTRAINT reacciones_adversas_pkey PRIMARY KEY (rva_id);


--
-- TOC entry 5537 (class 2606 OID 17046)
-- Name: recursos_emergencia recursos_emergencia_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.recursos_emergencia
    ADD CONSTRAINT recursos_emergencia_pkey PRIMARY KEY (rec_id);


--
-- TOC entry 5626 (class 2606 OID 17629)
-- Name: relaciones_familiares relaciones_familiares_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.relaciones_familiares
    ADD CONSTRAINT relaciones_familiares_pkey PRIMARY KEY (rlf_id);


--
-- TOC entry 5494 (class 2606 OID 16725)
-- Name: remisiones_cabecera remisiones_cabecera_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.remisiones_cabecera
    ADD CONSTRAINT remisiones_cabecera_pkey PRIMARY KEY (rmc_id);


--
-- TOC entry 5497 (class 2606 OID 16734)
-- Name: remisiones_detalle remisiones_detalle_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.remisiones_detalle
    ADD CONSTRAINT remisiones_detalle_pkey PRIMARY KEY (rmd_id);


--
-- TOC entry 5557 (class 2606 OID 17146)
-- Name: reportes_asuss reportes_asuss_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reportes_asuss
    ADD CONSTRAINT reportes_asuss_pkey PRIMARY KEY (rpt_id);


--
-- TOC entry 5473 (class 2606 OID 16629)
-- Name: reservas reservas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reservas
    ADD CONSTRAINT reservas_pkey PRIMARY KEY (rsr_id);


--
-- TOC entry 5543 (class 2606 OID 17077)
-- Name: resultados_lab resultados_lab_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.resultados_lab
    ADD CONSTRAINT resultados_lab_pkey PRIMARY KEY (rsl_id);


--
-- TOC entry 5438 (class 2606 OID 16406)
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (rls_id);


--
-- TOC entry 5681 (class 2606 OID 18017)
-- Name: sanciones_planilla sanciones_planilla_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sanciones_planilla
    ADD CONSTRAINT sanciones_planilla_pkey PRIMARY KEY (spl_id);


--
-- TOC entry 5614 (class 2606 OID 17545)
-- Name: servicios_ambulancia servicios_ambulancia_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.servicios_ambulancia
    ADD CONSTRAINT servicios_ambulancia_pkey PRIMARY KEY (sva_id);


--
-- TOC entry 5531 (class 2606 OID 17013)
-- Name: solicitudes_alta solicitudes_alta_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_alta
    ADD CONSTRAINT solicitudes_alta_pkey PRIMARY KEY (alt_id);


--
-- TOC entry 5545 (class 2606 OID 17088)
-- Name: solicitudes_imagen solicitudes_imagen_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_imagen
    ADD CONSTRAINT solicitudes_imagen_pkey PRIMARY KEY (sim_id);


--
-- TOC entry 5539 (class 2606 OID 17057)
-- Name: solicitudes_lab solicitudes_lab_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_lab
    ADD CONSTRAINT solicitudes_lab_pkey PRIMARY KEY (sol_id);


--
-- TOC entry 5606 (class 2606 OID 17459)
-- Name: solicitudes_transfusion solicitudes_transfusion_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_transfusion
    ADD CONSTRAINT solicitudes_transfusion_pkey PRIMARY KEY (sot_id);


--
-- TOC entry 5533 (class 2606 OID 17024)
-- Name: triaje triaje_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.triaje
    ADD CONSTRAINT triaje_pkey PRIMARY KEY (trj_id);


--
-- TOC entry 5603 (class 2606 OID 17447)
-- Name: unidades_sangre unidades_sangre_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.unidades_sangre
    ADD CONSTRAINT unidades_sangre_pkey PRIMARY KEY (uds_id);


--
-- TOC entry 5441 (class 2606 OID 16417)
-- Name: usuarios usuarios_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_pkey PRIMARY KEY (srs_id);


--
-- TOC entry 5593 (class 2606 OID 17405)
-- Name: vacunas vacunas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.vacunas
    ADD CONSTRAINT vacunas_pkey PRIMARY KEY (vac_id);


--
-- TOC entry 5633 (class 2606 OID 17650)
-- Name: validaciones_identidad validaciones_identidad_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.validaciones_identidad
    ADD CONSTRAINT validaciones_identidad_pkey PRIMARY KEY (vld_id);


--
-- TOC entry 5622 (class 1259 OID 17663)
-- Name: afiliaciones_afl_persona_id_afl_fecha_fin_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX afiliaciones_afl_persona_id_afl_fecha_fin_idx ON public.afiliaciones USING btree (afl_persona_id, afl_fecha_fin);


--
-- TOC entry 5466 (class 1259 OID 16579)
-- Name: almacenes_alm_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX almacenes_alm_codigo_key ON public.almacenes USING btree (alm_codigo);


--
-- TOC entry 5560 (class 1259 OID 17200)
-- Name: ambulancias_amb_placa_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ambulancias_amb_placa_key ON public.ambulancias USING btree (amb_placa);


--
-- TOC entry 5635 (class 1259 OID 17667)
-- Name: auditoria_afiliacion_ada_entidad_ada_entidad_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX auditoria_afiliacion_ada_entidad_ada_entidad_id_idx ON public.auditoria_afiliacion USING btree (ada_entidad, ada_entidad_id);


--
-- TOC entry 5661 (class 1259 OID 17938)
-- Name: bajas_baj_estado_baj_fecha_presentacion_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX bajas_baj_estado_baj_fecha_presentacion_idx ON public.bajas USING btree (baj_estado, baj_fecha_presentacion);


--
-- TOC entry 5662 (class 1259 OID 17937)
-- Name: bajas_baj_persona_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX bajas_baj_persona_id_idx ON public.bajas USING btree (baj_persona_id);


--
-- TOC entry 5705 (class 1259 OID 18107)
-- Name: bloqueos_mora_blm_empresa_id_blm_estado_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX bloqueos_mora_blm_empresa_id_blm_estado_idx ON public.bloqueos_mora USING btree (blm_empresa_id, blm_estado);


--
-- TOC entry 5596 (class 1259 OID 17770)
-- Name: consultas_odontologicas_cod_nota_consulta_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX consultas_odontologicas_cod_nota_consulta_id_key ON public.consultas_odontologicas USING btree (cod_nota_consulta_id);


--
-- TOC entry 5697 (class 1259 OID 18104)
-- Name: convenios_pago_cvp_empresa_id_cvp_estado_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX convenios_pago_cvp_empresa_id_cvp_estado_idx ON public.convenios_pago USING btree (cvp_empresa_id, cvp_estado);


--
-- TOC entry 5698 (class 1259 OID 18103)
-- Name: convenios_pago_cvp_numero_convenio_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX convenios_pago_cvp_numero_convenio_key ON public.convenios_pago USING btree (cvp_numero_convenio);


--
-- TOC entry 5701 (class 1259 OID 18105)
-- Name: cuotas_convenio_cuc_convenio_id_cuc_estado_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX cuotas_convenio_cuc_convenio_id_cuc_estado_idx ON public.cuotas_convenio USING btree (cuc_convenio_id, cuc_estado);


--
-- TOC entry 5702 (class 1259 OID 18106)
-- Name: cuotas_convenio_cuc_convenio_id_cuc_numero_cuota_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX cuotas_convenio_cuc_convenio_id_cuc_numero_cuota_key ON public.cuotas_convenio USING btree (cuc_convenio_id, cuc_numero_cuota);


--
-- TOC entry 5669 (class 1259 OID 18089)
-- Name: detalles_aporte_dap_planilla_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX detalles_aporte_dap_planilla_id_idx ON public.detalles_aporte USING btree (dap_planilla_id);


--
-- TOC entry 5658 (class 1259 OID 17915)
-- Name: detalles_planilla_cotizacion_dpc_planilla_id_dpc_tipo_asegu_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX detalles_planilla_cotizacion_dpc_planilla_id_dpc_tipo_asegu_key ON public.detalles_planilla_cotizacion USING btree (dpc_planilla_id, dpc_tipo_asegurado);


--
-- TOC entry 5629 (class 1259 OID 17939)
-- Name: documentos_respaldo_dcr_baja_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX documentos_respaldo_dcr_baja_id_idx ON public.documentos_respaldo USING btree (dcr_baja_id);


--
-- TOC entry 5599 (class 1259 OID 17492)
-- Name: donantes_sangre_dsg_ci_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX donantes_sangre_dsg_ci_key ON public.donantes_sangre USING btree (dsg_ci);


--
-- TOC entry 5469 (class 1259 OID 17668)
-- Name: empresas_mpr_nit_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX empresas_mpr_nit_key ON public.empresas USING btree (mpr_nit);


--
-- TOC entry 5504 (class 1259 OID 17118)
-- Name: equipos_lab_eql_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX equipos_lab_eql_codigo_key ON public.equipos_lab USING btree (eql_codigo);


--
-- TOC entry 5454 (class 1259 OID 17769)
-- Name: especialidades_spc_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX especialidades_spc_codigo_key ON public.especialidades USING btree (spc_codigo);


--
-- TOC entry 5576 (class 1259 OID 17292)
-- Name: estudios_dicom_edc_accession_number_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX estudios_dicom_edc_accession_number_key ON public.estudios_dicom USING btree (edc_accession_number);


--
-- TOC entry 5577 (class 1259 OID 17290)
-- Name: estudios_dicom_edc_solicitud_imagen_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX estudios_dicom_edc_solicitud_imagen_id_key ON public.estudios_dicom USING btree (edc_solicitud_imagen_id);


--
-- TOC entry 5578 (class 1259 OID 17291)
-- Name: estudios_dicom_edc_study_instance_uid_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX estudios_dicom_edc_study_instance_uid_key ON public.estudios_dicom USING btree (edc_study_instance_uid);


--
-- TOC entry 5507 (class 1259 OID 17119)
-- Name: estudios_lab_est_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX estudios_lab_est_codigo_key ON public.estudios_lab USING btree (est_codigo);


--
-- TOC entry 5638 (class 1259 OID 17823)
-- Name: fichas_ginecologicas_fgi_nota_consulta_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX fichas_ginecologicas_fgi_nota_consulta_id_key ON public.fichas_ginecologicas USING btree (fgi_nota_consulta_id);


--
-- TOC entry 5639 (class 1259 OID 17824)
-- Name: fichas_ginecologicas_fgi_persona_id_fgi_fecha_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX fichas_ginecologicas_fgi_persona_id_fgi_fecha_idx ON public.fichas_ginecologicas USING btree (fgi_persona_id, fgi_fecha);


--
-- TOC entry 5642 (class 1259 OID 17825)
-- Name: fichas_obstetricas_fob_nota_consulta_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX fichas_obstetricas_fob_nota_consulta_id_key ON public.fichas_obstetricas USING btree (fob_nota_consulta_id);


--
-- TOC entry 5643 (class 1259 OID 17826)
-- Name: fichas_obstetricas_fob_persona_id_fob_fecha_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX fichas_obstetricas_fob_persona_id_fob_fecha_idx ON public.fichas_obstetricas USING btree (fob_persona_id, fob_fecha);


--
-- TOC entry 5650 (class 1259 OID 17829)
-- Name: fichas_oftalmologicas_fof_nota_consulta_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX fichas_oftalmologicas_fof_nota_consulta_id_key ON public.fichas_oftalmologicas USING btree (fof_nota_consulta_id);


--
-- TOC entry 5651 (class 1259 OID 17830)
-- Name: fichas_oftalmologicas_fof_persona_id_fof_fecha_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX fichas_oftalmologicas_fof_persona_id_fof_fecha_idx ON public.fichas_oftalmologicas USING btree (fof_persona_id, fof_fecha);


--
-- TOC entry 5646 (class 1259 OID 17827)
-- Name: fichas_pediatricas_fpe_nota_consulta_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX fichas_pediatricas_fpe_nota_consulta_id_key ON public.fichas_pediatricas USING btree (fpe_nota_consulta_id);


--
-- TOC entry 5647 (class 1259 OID 17828)
-- Name: fichas_pediatricas_fpe_persona_id_fpe_fecha_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX fichas_pediatricas_fpe_persona_id_fpe_fecha_idx ON public.fichas_pediatricas USING btree (fpe_persona_id, fpe_fecha);


--
-- TOC entry 5692 (class 1259 OID 18102)
-- Name: informes_coactivos_ipc_empresa_id_ipc_estado_proceso_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX informes_coactivos_ipc_empresa_id_ipc_estado_proceso_idx ON public.informes_coactivos USING btree (ipc_empresa_id, ipc_estado_proceso);


--
-- TOC entry 5693 (class 1259 OID 18100)
-- Name: informes_coactivos_ipc_nota_cargo_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX informes_coactivos_ipc_nota_cargo_id_key ON public.informes_coactivos USING btree (ipc_nota_cargo_id);


--
-- TOC entry 5694 (class 1259 OID 18101)
-- Name: informes_coactivos_ipc_numero_informe_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX informes_coactivos_ipc_numero_informe_key ON public.informes_coactivos USING btree (ipc_numero_informe);


--
-- TOC entry 5488 (class 1259 OID 16736)
-- Name: ingresos_cabecera_igc_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ingresos_cabecera_igc_codigo_key ON public.ingresos_cabecera USING btree (igc_codigo);


--
-- TOC entry 5587 (class 1259 OID 17374)
-- Name: instancias_dicom_ind_sop_instance_uid_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX instancias_dicom_ind_sop_instance_uid_key ON public.instancias_dicom USING btree (ind_sop_instance_uid);


--
-- TOC entry 5677 (class 1259 OID 18093)
-- Name: liquidaciones_mora_lqm_planilla_salarios_id_lqm_estado_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX liquidaciones_mora_lqm_planilla_salarios_id_lqm_estado_idx ON public.liquidaciones_mora USING btree (lqm_planilla_salarios_id, lqm_estado);


--
-- TOC entry 5672 (class 1259 OID 18091)
-- Name: matriz_control_aportes_mca_empresa_id_mca_estado_aporte_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX matriz_control_aportes_mca_empresa_id_mca_estado_aporte_idx ON public.matriz_control_aportes USING btree (mca_empresa_id, mca_estado_aporte);


--
-- TOC entry 5673 (class 1259 OID 18092)
-- Name: matriz_control_aportes_mca_empresa_id_mca_periodo_gestion_m_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX matriz_control_aportes_mca_empresa_id_mca_periodo_gestion_m_key ON public.matriz_control_aportes USING btree (mca_empresa_id, mca_periodo_gestion, mca_periodo_mes);


--
-- TOC entry 5674 (class 1259 OID 18090)
-- Name: matriz_control_aportes_mca_planilla_salarios_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX matriz_control_aportes_mca_planilla_salarios_id_key ON public.matriz_control_aportes USING btree (mca_planilla_salarios_id);


--
-- TOC entry 5463 (class 1259 OID 16578)
-- Name: medicamentos_mdm_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX medicamentos_mdm_codigo_key ON public.medicamentos USING btree (mdm_codigo);


--
-- TOC entry 5683 (class 1259 OID 18096)
-- Name: notas_aviso_nav_empresa_id_nav_estado_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX notas_aviso_nav_empresa_id_nav_estado_idx ON public.notas_aviso USING btree (nav_empresa_id, nav_estado);


--
-- TOC entry 5684 (class 1259 OID 18095)
-- Name: notas_aviso_nav_numero_nota_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX notas_aviso_nav_numero_nota_key ON public.notas_aviso USING btree (nav_numero_nota);


--
-- TOC entry 5687 (class 1259 OID 18099)
-- Name: notas_cargo_nca_empresa_id_nca_estado_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX notas_cargo_nca_empresa_id_nca_estado_idx ON public.notas_cargo USING btree (nca_empresa_id, nca_estado);


--
-- TOC entry 5688 (class 1259 OID 18097)
-- Name: notas_cargo_nca_nota_aviso_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX notas_cargo_nca_nota_aviso_id_key ON public.notas_cargo USING btree (nca_nota_aviso_id);


--
-- TOC entry 5689 (class 1259 OID 18098)
-- Name: notas_cargo_nca_numero_nota_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX notas_cargo_nca_numero_nota_key ON public.notas_cargo USING btree (nca_numero_nota);


--
-- TOC entry 5563 (class 1259 OID 17201)
-- Name: personal_ambulancia_pam_ci_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX personal_ambulancia_pam_ci_key ON public.personal_ambulancia USING btree (pam_ci);


--
-- TOC entry 5617 (class 1259 OID 17891)
-- Name: personas_per_matricula_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX personas_per_matricula_key ON public.personas USING btree (per_matricula);


--
-- TOC entry 5618 (class 1259 OID 17661)
-- Name: personas_per_primer_apellido_per_nombres_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX personas_per_primer_apellido_per_nombres_idx ON public.personas USING btree (per_primer_apellido, per_nombres);


--
-- TOC entry 5619 (class 1259 OID 17662)
-- Name: personas_per_tipo_documento_per_numero_documento_per_comple_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX personas_per_tipo_documento_per_numero_documento_per_comple_key ON public.personas USING btree (per_tipo_documento, per_numero_documento, per_complemento);


--
-- TOC entry 5656 (class 1259 OID 17913)
-- Name: planillas_cotizacion_plc_empresa_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX planillas_cotizacion_plc_empresa_id_idx ON public.planillas_cotizacion USING btree (plc_empresa_id);


--
-- TOC entry 5657 (class 1259 OID 17914)
-- Name: planillas_cotizacion_plc_empresa_id_plc_periodo_gestion_plc_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX planillas_cotizacion_plc_empresa_id_plc_periodo_gestion_plc_key ON public.planillas_cotizacion USING btree (plc_empresa_id, plc_periodo_gestion, plc_periodo_mes);


--
-- TOC entry 5667 (class 1259 OID 18087)
-- Name: planillas_salarios_pls_empresa_id_pls_estado_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX planillas_salarios_pls_empresa_id_pls_estado_idx ON public.planillas_salarios USING btree (pls_empresa_id, pls_estado);


--
-- TOC entry 5668 (class 1259 OID 18088)
-- Name: planillas_salarios_pls_empresa_id_pls_periodo_gestion_pls_p_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX planillas_salarios_pls_empresa_id_pls_periodo_gestion_pls_p_key ON public.planillas_salarios USING btree (pls_empresa_id, pls_periodo_gestion, pls_periodo_mes);


--
-- TOC entry 5481 (class 1259 OID 16735)
-- Name: prescripciones_prs_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX prescripciones_prs_codigo_key ON public.prescripciones USING btree (prs_codigo);


--
-- TOC entry 5627 (class 1259 OID 17665)
-- Name: relaciones_familiares_rlf_beneficiario_persona_id_rlf_fecha_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX relaciones_familiares_rlf_beneficiario_persona_id_rlf_fecha_idx ON public.relaciones_familiares USING btree (rlf_beneficiario_persona_id, rlf_fecha_fin);


--
-- TOC entry 5628 (class 1259 OID 17664)
-- Name: relaciones_familiares_rlf_titular_persona_id_rlf_fecha_fin_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX relaciones_familiares_rlf_titular_persona_id_rlf_fecha_fin_idx ON public.relaciones_familiares USING btree (rlf_titular_persona_id, rlf_fecha_fin);


--
-- TOC entry 5495 (class 1259 OID 16737)
-- Name: remisiones_cabecera_rmc_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX remisiones_cabecera_rmc_codigo_key ON public.remisiones_cabecera USING btree (rmc_codigo);


--
-- TOC entry 5474 (class 1259 OID 17349)
-- Name: reservas_rsr_medico_id_rsr_fecha_rsr_hora_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX reservas_rsr_medico_id_rsr_fecha_rsr_hora_key ON public.reservas USING btree (rsr_medico_id, rsr_fecha, rsr_hora);


--
-- TOC entry 5439 (class 1259 OID 16445)
-- Name: roles_rls_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX roles_rls_codigo_key ON public.roles USING btree (rls_codigo);


--
-- TOC entry 5682 (class 1259 OID 18094)
-- Name: sanciones_planilla_spl_planilla_salarios_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX sanciones_planilla_spl_planilla_salarios_id_key ON public.sanciones_planilla USING btree (spl_planilla_salarios_id);


--
-- TOC entry 5604 (class 1259 OID 17493)
-- Name: unidades_sangre_uds_codigo_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX unidades_sangre_uds_codigo_key ON public.unidades_sangre USING btree (uds_codigo);


--
-- TOC entry 5442 (class 1259 OID 16446)
-- Name: usuarios_srs_email_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX usuarios_srs_email_key ON public.usuarios USING btree (srs_email);


--
-- TOC entry 5443 (class 1259 OID 16447)
-- Name: usuarios_srs_usuario_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX usuarios_srs_usuario_key ON public.usuarios USING btree (srs_usuario);


--
-- TOC entry 5634 (class 1259 OID 17666)
-- Name: validaciones_identidad_vld_persona_id_vld_fecha_consulta_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX validaciones_identidad_vld_persona_id_vld_fecha_consulta_idx ON public.validaciones_identidad USING btree (vld_persona_id, vld_fecha_consulta);


--
-- TOC entry 5779 (class 2606 OID 17674)
-- Name: afiliaciones afiliaciones_afl_empleador_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.afiliaciones
    ADD CONSTRAINT afiliaciones_afl_empleador_id_fkey FOREIGN KEY (afl_empleador_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5780 (class 2606 OID 17669)
-- Name: afiliaciones afiliaciones_afl_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.afiliaciones
    ADD CONSTRAINT afiliaciones_afl_persona_id_fkey FOREIGN KEY (afl_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5749 (class 2606 OID 17212)
-- Name: ambulancia_programacion ambulancia_programacion_apg_ambulancia_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ambulancia_programacion
    ADD CONSTRAINT ambulancia_programacion_apg_ambulancia_id_fkey FOREIGN KEY (apg_ambulancia_id) REFERENCES public.ambulancias(amb_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5747 (class 2606 OID 17202)
-- Name: ambulancias ambulancias_amb_establecimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ambulancias
    ADD CONSTRAINT ambulancias_amb_establecimiento_id_fkey FOREIGN KEY (amb_establecimiento_id) REFERENCES public.establecimientos(stb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5758 (class 2606 OID 17744)
-- Name: aplicaciones_vacuna aplicaciones_vacuna_apv_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aplicaciones_vacuna
    ADD CONSTRAINT aplicaciones_vacuna_apv_persona_id_fkey FOREIGN KEY (apv_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5759 (class 2606 OID 17494)
-- Name: aplicaciones_vacuna aplicaciones_vacuna_apv_vacuna_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aplicaciones_vacuna
    ADD CONSTRAINT aplicaciones_vacuna_apv_vacuna_id_fkey FOREIGN KEY (apv_vacuna_id) REFERENCES public.vacunas(vac_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5723 (class 2606 OID 16768)
-- Name: ausencias ausencias_aus_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ausencias
    ADD CONSTRAINT ausencias_aus_medico_id_fkey FOREIGN KEY (aus_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5801 (class 2606 OID 17955)
-- Name: bajas bajas_baj_baja_origen_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bajas
    ADD CONSTRAINT bajas_baj_baja_origen_id_fkey FOREIGN KEY (baj_baja_origen_id) REFERENCES public.bajas(baj_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5802 (class 2606 OID 17950)
-- Name: bajas bajas_baj_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bajas
    ADD CONSTRAINT bajas_baj_empresa_id_fkey FOREIGN KEY (baj_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5803 (class 2606 OID 17945)
-- Name: bajas bajas_baj_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bajas
    ADD CONSTRAINT bajas_baj_persona_id_fkey FOREIGN KEY (baj_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5819 (class 2606 OID 18183)
-- Name: bloqueos_mora bloqueos_mora_blm_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bloqueos_mora
    ADD CONSTRAINT bloqueos_mora_blm_empresa_id_fkey FOREIGN KEY (blm_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5753 (class 2606 OID 17264)
-- Name: caso_social_derivaciones caso_social_derivaciones_csd_caso_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.caso_social_derivaciones
    ADD CONSTRAINT caso_social_derivaciones_csd_caso_id_fkey FOREIGN KEY (csd_caso_id) REFERENCES public.casos_sociales(cst_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5752 (class 2606 OID 17259)
-- Name: caso_social_seguimientos caso_social_seguimientos_css_caso_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.caso_social_seguimientos
    ADD CONSTRAINT caso_social_seguimientos_css_caso_id_fkey FOREIGN KEY (css_caso_id) REFERENCES public.casos_sociales(cst_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5750 (class 2606 OID 17254)
-- Name: casos_sociales casos_sociales_cst_establecimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.casos_sociales
    ADD CONSTRAINT casos_sociales_cst_establecimiento_id_fkey FOREIGN KEY (cst_establecimiento_id) REFERENCES public.establecimientos(stb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5751 (class 2606 OID 17729)
-- Name: casos_sociales casos_sociales_cst_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.casos_sociales
    ADD CONSTRAINT casos_sociales_cst_persona_id_fkey FOREIGN KEY (cst_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5755 (class 2606 OID 17734)
-- Name: consentimientos_acceso consentimientos_acceso_cac_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consentimientos_acceso
    ADD CONSTRAINT consentimientos_acceso_cac_persona_id_fkey FOREIGN KEY (cac_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5771 (class 2606 OID 17529)
-- Name: consentimientos_procedimiento consentimientos_procedimiento_cop_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consentimientos_procedimiento
    ADD CONSTRAINT consentimientos_procedimiento_cop_medico_id_fkey FOREIGN KEY (cop_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5772 (class 2606 OID 17764)
-- Name: consentimientos_procedimiento consentimientos_procedimiento_cop_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consentimientos_procedimiento
    ADD CONSTRAINT consentimientos_procedimiento_cop_persona_id_fkey FOREIGN KEY (cop_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5760 (class 2606 OID 17776)
-- Name: consultas_odontologicas consultas_odontologicas_cod_nota_consulta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultas_odontologicas
    ADD CONSTRAINT consultas_odontologicas_cod_nota_consulta_id_fkey FOREIGN KEY (cod_nota_consulta_id) REFERENCES public.notas_consulta(ntc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5761 (class 2606 OID 17499)
-- Name: consultas_odontologicas consultas_odontologicas_cod_odontologo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultas_odontologicas
    ADD CONSTRAINT consultas_odontologicas_cod_odontologo_id_fkey FOREIGN KEY (cod_odontologo_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5762 (class 2606 OID 17749)
-- Name: consultas_odontologicas consultas_odontologicas_cod_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultas_odontologicas
    ADD CONSTRAINT consultas_odontologicas_cod_persona_id_fkey FOREIGN KEY (cod_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5763 (class 2606 OID 17771)
-- Name: consultas_odontologicas consultas_odontologicas_cod_reserva_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultas_odontologicas
    ADD CONSTRAINT consultas_odontologicas_cod_reserva_id_fkey FOREIGN KEY (cod_reserva_id) REFERENCES public.reservas(rsr_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5712 (class 2606 OID 16587)
-- Name: consultorios consultorios_cns_especialidad_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultorios
    ADD CONSTRAINT consultorios_cns_especialidad_id_fkey FOREIGN KEY (cns_especialidad_id) REFERENCES public.especialidades(spc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5713 (class 2606 OID 16582)
-- Name: consultorios consultorios_cns_establecimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.consultorios
    ADD CONSTRAINT consultorios_cns_establecimiento_id_fkey FOREIGN KEY (cns_establecimiento_id) REFERENCES public.establecimientos(stb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5817 (class 2606 OID 18173)
-- Name: convenios_pago convenios_pago_cvp_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.convenios_pago
    ADD CONSTRAINT convenios_pago_cvp_empresa_id_fkey FOREIGN KEY (cvp_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5818 (class 2606 OID 18178)
-- Name: cuotas_convenio cuotas_convenio_cuc_convenio_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cuotas_convenio
    ADD CONSTRAINT cuotas_convenio_cuc_convenio_id_fkey FOREIGN KEY (cuc_convenio_id) REFERENCES public.convenios_pago(cvp_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5805 (class 2606 OID 18113)
-- Name: detalles_aporte detalles_aporte_dap_planilla_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.detalles_aporte
    ADD CONSTRAINT detalles_aporte_dap_planilla_id_fkey FOREIGN KEY (dap_planilla_id) REFERENCES public.planillas_salarios(pls_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5800 (class 2606 OID 17921)
-- Name: detalles_planilla_cotizacion detalles_planilla_cotizacion_dpc_planilla_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.detalles_planilla_cotizacion
    ADD CONSTRAINT detalles_planilla_cotizacion_dpc_planilla_id_fkey FOREIGN KEY (dpc_planilla_id) REFERENCES public.planillas_cotizacion(plc_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5784 (class 2606 OID 17940)
-- Name: documentos_respaldo documentos_respaldo_dcr_baja_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.documentos_respaldo
    ADD CONSTRAINT documentos_respaldo_dcr_baja_id_fkey FOREIGN KEY (dcr_baja_id) REFERENCES public.bajas(baj_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5785 (class 2606 OID 17694)
-- Name: documentos_respaldo documentos_respaldo_dcr_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.documentos_respaldo
    ADD CONSTRAINT documentos_respaldo_dcr_persona_id_fkey FOREIGN KEY (dcr_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5716 (class 2606 OID 16602)
-- Name: enfermeras enfermeras_enf_establecimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enfermeras
    ADD CONSTRAINT enfermeras_enf_establecimiento_id_fkey FOREIGN KEY (enf_establecimiento_id) REFERENCES public.establecimientos(stb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5754 (class 2606 OID 17375)
-- Name: estudios_dicom estudios_dicom_edc_solicitud_imagen_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.estudios_dicom
    ADD CONSTRAINT estudios_dicom_edc_solicitud_imagen_id_fkey FOREIGN KEY (edc_solicitud_imagen_id) REFERENCES public.solicitudes_imagen(sim_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5742 (class 2606 OID 17719)
-- Name: evoluciones_medicas evoluciones_medicas_vlc_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.evoluciones_medicas
    ADD CONSTRAINT evoluciones_medicas_vlc_paciente_id_fkey FOREIGN KEY (vlc_paciente_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5787 (class 2606 OID 17841)
-- Name: fichas_ginecologicas fichas_ginecologicas_fgi_nota_consulta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_ginecologicas
    ADD CONSTRAINT fichas_ginecologicas_fgi_nota_consulta_id_fkey FOREIGN KEY (fgi_nota_consulta_id) REFERENCES public.notas_consulta(ntc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5788 (class 2606 OID 17831)
-- Name: fichas_ginecologicas fichas_ginecologicas_fgi_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_ginecologicas
    ADD CONSTRAINT fichas_ginecologicas_fgi_persona_id_fkey FOREIGN KEY (fgi_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5789 (class 2606 OID 17836)
-- Name: fichas_ginecologicas fichas_ginecologicas_fgi_reserva_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_ginecologicas
    ADD CONSTRAINT fichas_ginecologicas_fgi_reserva_id_fkey FOREIGN KEY (fgi_reserva_id) REFERENCES public.reservas(rsr_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5790 (class 2606 OID 17856)
-- Name: fichas_obstetricas fichas_obstetricas_fob_nota_consulta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_obstetricas
    ADD CONSTRAINT fichas_obstetricas_fob_nota_consulta_id_fkey FOREIGN KEY (fob_nota_consulta_id) REFERENCES public.notas_consulta(ntc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5791 (class 2606 OID 17846)
-- Name: fichas_obstetricas fichas_obstetricas_fob_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_obstetricas
    ADD CONSTRAINT fichas_obstetricas_fob_persona_id_fkey FOREIGN KEY (fob_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5792 (class 2606 OID 17851)
-- Name: fichas_obstetricas fichas_obstetricas_fob_reserva_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_obstetricas
    ADD CONSTRAINT fichas_obstetricas_fob_reserva_id_fkey FOREIGN KEY (fob_reserva_id) REFERENCES public.reservas(rsr_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5796 (class 2606 OID 17886)
-- Name: fichas_oftalmologicas fichas_oftalmologicas_fof_nota_consulta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_oftalmologicas
    ADD CONSTRAINT fichas_oftalmologicas_fof_nota_consulta_id_fkey FOREIGN KEY (fof_nota_consulta_id) REFERENCES public.notas_consulta(ntc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5797 (class 2606 OID 17876)
-- Name: fichas_oftalmologicas fichas_oftalmologicas_fof_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_oftalmologicas
    ADD CONSTRAINT fichas_oftalmologicas_fof_persona_id_fkey FOREIGN KEY (fof_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5798 (class 2606 OID 17881)
-- Name: fichas_oftalmologicas fichas_oftalmologicas_fof_reserva_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_oftalmologicas
    ADD CONSTRAINT fichas_oftalmologicas_fof_reserva_id_fkey FOREIGN KEY (fof_reserva_id) REFERENCES public.reservas(rsr_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5793 (class 2606 OID 17871)
-- Name: fichas_pediatricas fichas_pediatricas_fpe_nota_consulta_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_pediatricas
    ADD CONSTRAINT fichas_pediatricas_fpe_nota_consulta_id_fkey FOREIGN KEY (fpe_nota_consulta_id) REFERENCES public.notas_consulta(ntc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5794 (class 2606 OID 17861)
-- Name: fichas_pediatricas fichas_pediatricas_fpe_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_pediatricas
    ADD CONSTRAINT fichas_pediatricas_fpe_persona_id_fkey FOREIGN KEY (fpe_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5795 (class 2606 OID 17866)
-- Name: fichas_pediatricas fichas_pediatricas_fpe_reserva_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fichas_pediatricas
    ADD CONSTRAINT fichas_pediatricas_fpe_reserva_id_fkey FOREIGN KEY (fpe_reserva_id) REFERENCES public.reservas(rsr_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5815 (class 2606 OID 18163)
-- Name: informes_coactivos informes_coactivos_ipc_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.informes_coactivos
    ADD CONSTRAINT informes_coactivos_ipc_empresa_id_fkey FOREIGN KEY (ipc_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5816 (class 2606 OID 18168)
-- Name: informes_coactivos informes_coactivos_ipc_nota_cargo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.informes_coactivos
    ADD CONSTRAINT informes_coactivos_ipc_nota_cargo_id_fkey FOREIGN KEY (ipc_nota_cargo_id) REFERENCES public.notas_cargo(nca_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5733 (class 2606 OID 16813)
-- Name: ingresos_cabecera ingresos_cabecera_igc_almacen_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ingresos_cabecera
    ADD CONSTRAINT ingresos_cabecera_igc_almacen_id_fkey FOREIGN KEY (igc_almacen_id) REFERENCES public.almacenes(alm_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5734 (class 2606 OID 16818)
-- Name: ingresos_detalle ingresos_detalle_igd_cabecera_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ingresos_detalle
    ADD CONSTRAINT ingresos_detalle_igd_cabecera_id_fkey FOREIGN KEY (igd_cabecera_id) REFERENCES public.ingresos_cabecera(igc_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5735 (class 2606 OID 16823)
-- Name: ingresos_detalle ingresos_detalle_igd_medicamento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ingresos_detalle
    ADD CONSTRAINT ingresos_detalle_igd_medicamento_id_fkey FOREIGN KEY (igd_medicamento_id) REFERENCES public.medicamentos(mdm_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5757 (class 2606 OID 17380)
-- Name: instancias_dicom instancias_dicom_ind_estudio_dicom_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.instancias_dicom
    ADD CONSTRAINT instancias_dicom_ind_estudio_dicom_id_fkey FOREIGN KEY (ind_estudio_dicom_id) REFERENCES public.estudios_dicom(edc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5724 (class 2606 OID 16778)
-- Name: interconsultas interconsultas_itc_especialidad_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.interconsultas
    ADD CONSTRAINT interconsultas_itc_especialidad_id_fkey FOREIGN KEY (itc_especialidad_id) REFERENCES public.especialidades(spc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5725 (class 2606 OID 17304)
-- Name: interconsultas interconsultas_itc_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.interconsultas
    ADD CONSTRAINT interconsultas_itc_medico_id_fkey FOREIGN KEY (itc_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5726 (class 2606 OID 17709)
-- Name: interconsultas interconsultas_itc_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.interconsultas
    ADD CONSTRAINT interconsultas_itc_paciente_id_fkey FOREIGN KEY (itc_paciente_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5731 (class 2606 OID 16803)
-- Name: inventarios inventarios_nvn_medicamento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inventarios
    ADD CONSTRAINT inventarios_nvn_medicamento_id_fkey FOREIGN KEY (nvn_medicamento_id) REFERENCES public.medicamentos(mdm_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5808 (class 2606 OID 18128)
-- Name: liquidaciones_mora liquidaciones_mora_lqm_planilla_salarios_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.liquidaciones_mora
    ADD CONSTRAINT liquidaciones_mora_lqm_planilla_salarios_id_fkey FOREIGN KEY (lqm_planilla_salarios_id) REFERENCES public.planillas_salarios(pls_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5806 (class 2606 OID 18118)
-- Name: matriz_control_aportes matriz_control_aportes_mca_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.matriz_control_aportes
    ADD CONSTRAINT matriz_control_aportes_mca_empresa_id_fkey FOREIGN KEY (mca_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5807 (class 2606 OID 18123)
-- Name: matriz_control_aportes matriz_control_aportes_mca_planilla_salarios_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.matriz_control_aportes
    ADD CONSTRAINT matriz_control_aportes_mca_planilla_salarios_id_fkey FOREIGN KEY (mca_planilla_salarios_id) REFERENCES public.planillas_salarios(pls_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5714 (class 2606 OID 16592)
-- Name: medicos medicos_mdc_especialidad_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.medicos
    ADD CONSTRAINT medicos_mdc_especialidad_id_fkey FOREIGN KEY (mdc_especialidad_id) REFERENCES public.especialidades(spc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5715 (class 2606 OID 16597)
-- Name: medicos medicos_mdc_establecimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.medicos
    ADD CONSTRAINT medicos_mdc_establecimiento_id_fkey FOREIGN KEY (mdc_establecimiento_id) REFERENCES public.establecimientos(stb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5711 (class 2606 OID 16463)
-- Name: menus menus_mns_modulo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.menus
    ADD CONSTRAINT menus_mns_modulo_id_fkey FOREIGN KEY (mns_modulo_id) REFERENCES public.modulos(mdl_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5709 (class 2606 OID 16453)
-- Name: modulo_rol modulo_rol_mdl_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.modulo_rol
    ADD CONSTRAINT modulo_rol_mdl_id_fkey FOREIGN KEY (mdl_id) REFERENCES public.modulos(mdl_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5710 (class 2606 OID 16458)
-- Name: modulo_rol modulo_rol_rls_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.modulo_rol
    ADD CONSTRAINT modulo_rol_rls_id_fkey FOREIGN KEY (rls_id) REFERENCES public.roles(rls_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5810 (class 2606 OID 18138)
-- Name: notas_aviso notas_aviso_nav_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_aviso
    ADD CONSTRAINT notas_aviso_nav_empresa_id_fkey FOREIGN KEY (nav_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5811 (class 2606 OID 18143)
-- Name: notas_aviso notas_aviso_nav_liquidacion_mora_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_aviso
    ADD CONSTRAINT notas_aviso_nav_liquidacion_mora_id_fkey FOREIGN KEY (nav_liquidacion_mora_id) REFERENCES public.liquidaciones_mora(lqm_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5812 (class 2606 OID 18148)
-- Name: notas_cargo notas_cargo_nca_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_cargo
    ADD CONSTRAINT notas_cargo_nca_empresa_id_fkey FOREIGN KEY (nca_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5813 (class 2606 OID 18153)
-- Name: notas_cargo notas_cargo_nca_liquidacion_mora_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_cargo
    ADD CONSTRAINT notas_cargo_nca_liquidacion_mora_id_fkey FOREIGN KEY (nca_liquidacion_mora_id) REFERENCES public.liquidaciones_mora(lqm_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5814 (class 2606 OID 18158)
-- Name: notas_cargo notas_cargo_nca_nota_aviso_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_cargo
    ADD CONSTRAINT notas_cargo_nca_nota_aviso_id_fkey FOREIGN KEY (nca_nota_aviso_id) REFERENCES public.notas_aviso(nav_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5756 (class 2606 OID 17739)
-- Name: notas_consulta notas_consulta_ntc_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notas_consulta
    ADD CONSTRAINT notas_consulta_ntc_paciente_id_fkey FOREIGN KEY (ntc_paciente_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5768 (class 2606 OID 17519)
-- Name: notificaciones_epidemiologicas notificaciones_epidemiologicas_noe_enfermedad_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones_epidemiologicas
    ADD CONSTRAINT notificaciones_epidemiologicas_noe_enfermedad_id_fkey FOREIGN KEY (noe_enfermedad_id) REFERENCES public.enfermedades_notificables(enn_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5769 (class 2606 OID 17524)
-- Name: notificaciones_epidemiologicas notificaciones_epidemiologicas_noe_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones_epidemiologicas
    ADD CONSTRAINT notificaciones_epidemiologicas_noe_medico_id_fkey FOREIGN KEY (noe_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5770 (class 2606 OID 17759)
-- Name: notificaciones_epidemiologicas notificaciones_epidemiologicas_noe_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notificaciones_epidemiologicas
    ADD CONSTRAINT notificaciones_epidemiologicas_noe_persona_id_fkey FOREIGN KEY (noe_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5748 (class 2606 OID 17207)
-- Name: personal_ambulancia personal_ambulancia_pam_establecimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.personal_ambulancia
    ADD CONSTRAINT personal_ambulancia_pam_establecimiento_id_fkey FOREIGN KEY (pam_establecimiento_id) REFERENCES public.establecimientos(stb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5775 (class 2606 OID 17585)
-- Name: planificaciones_medicas planificaciones_medicas_pln_consultorio_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planificaciones_medicas
    ADD CONSTRAINT planificaciones_medicas_pln_consultorio_id_fkey FOREIGN KEY (pln_consultorio_id) REFERENCES public.consultorios(cns_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5776 (class 2606 OID 17580)
-- Name: planificaciones_medicas planificaciones_medicas_pln_especialidad_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planificaciones_medicas
    ADD CONSTRAINT planificaciones_medicas_pln_especialidad_id_fkey FOREIGN KEY (pln_especialidad_id) REFERENCES public.especialidades(spc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5777 (class 2606 OID 17575)
-- Name: planificaciones_medicas planificaciones_medicas_pln_establecimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planificaciones_medicas
    ADD CONSTRAINT planificaciones_medicas_pln_establecimiento_id_fkey FOREIGN KEY (pln_establecimiento_id) REFERENCES public.establecimientos(stb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5778 (class 2606 OID 17590)
-- Name: planificaciones_medicas planificaciones_medicas_pln_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planificaciones_medicas
    ADD CONSTRAINT planificaciones_medicas_pln_medico_id_fkey FOREIGN KEY (pln_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5799 (class 2606 OID 17916)
-- Name: planillas_cotizacion planillas_cotizacion_plc_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planillas_cotizacion
    ADD CONSTRAINT planillas_cotizacion_plc_empresa_id_fkey FOREIGN KEY (plc_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5804 (class 2606 OID 18108)
-- Name: planillas_salarios planillas_salarios_pls_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.planillas_salarios
    ADD CONSTRAINT planillas_salarios_pls_empresa_id_fkey FOREIGN KEY (pls_empresa_id) REFERENCES public.empresas(mpr_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5741 (class 2606 OID 17319)
-- Name: postoperatorio postoperatorio_pop_cirujano_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.postoperatorio
    ADD CONSTRAINT postoperatorio_pop_cirujano_id_fkey FOREIGN KEY (pop_cirujano_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5729 (class 2606 OID 16798)
-- Name: prescripcion_items prescripcion_items_itp_medicamento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.prescripcion_items
    ADD CONSTRAINT prescripcion_items_itp_medicamento_id_fkey FOREIGN KEY (itp_medicamento_id) REFERENCES public.medicamentos(mdm_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5730 (class 2606 OID 16793)
-- Name: prescripcion_items prescripcion_items_prs_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.prescripcion_items
    ADD CONSTRAINT prescripcion_items_prs_id_fkey FOREIGN KEY (prs_id) REFERENCES public.prescripciones(prs_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5727 (class 2606 OID 16788)
-- Name: prescripciones prescripciones_prs_diagnostico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.prescripciones
    ADD CONSTRAINT prescripciones_prs_diagnostico_id_fkey FOREIGN KEY (prs_diagnostico_id) REFERENCES public.diagnosticos(dgn_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5728 (class 2606 OID 17714)
-- Name: prescripciones prescripciones_prs_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.prescripciones
    ADD CONSTRAINT prescripciones_prs_paciente_id_fkey FOREIGN KEY (prs_paciente_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5740 (class 2606 OID 17314)
-- Name: programacion_quirurgica programacion_quirurgica_crg_cirujano_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programacion_quirurgica
    ADD CONSTRAINT programacion_quirurgica_crg_cirujano_id_fkey FOREIGN KEY (crg_cirujano_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5732 (class 2606 OID 16808)
-- Name: reacciones_adversas reacciones_adversas_rva_medicamento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reacciones_adversas
    ADD CONSTRAINT reacciones_adversas_rva_medicamento_id_fkey FOREIGN KEY (rva_medicamento_id) REFERENCES public.medicamentos(mdm_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5781 (class 2606 OID 17684)
-- Name: relaciones_familiares relaciones_familiares_rlf_beneficiario_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.relaciones_familiares
    ADD CONSTRAINT relaciones_familiares_rlf_beneficiario_persona_id_fkey FOREIGN KEY (rlf_beneficiario_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5782 (class 2606 OID 17689)
-- Name: relaciones_familiares relaciones_familiares_rlf_documento_respaldo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.relaciones_familiares
    ADD CONSTRAINT relaciones_familiares_rlf_documento_respaldo_id_fkey FOREIGN KEY (rlf_documento_respaldo_id) REFERENCES public.documentos_respaldo(dcr_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5783 (class 2606 OID 17679)
-- Name: relaciones_familiares relaciones_familiares_rlf_titular_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.relaciones_familiares
    ADD CONSTRAINT relaciones_familiares_rlf_titular_persona_id_fkey FOREIGN KEY (rlf_titular_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5736 (class 2606 OID 16828)
-- Name: remisiones_cabecera remisiones_cabecera_rmc_almacen_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.remisiones_cabecera
    ADD CONSTRAINT remisiones_cabecera_rmc_almacen_id_fkey FOREIGN KEY (rmc_almacen_id) REFERENCES public.almacenes(alm_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5737 (class 2606 OID 17309)
-- Name: remisiones_cabecera remisiones_cabecera_rmc_farmacia_destino_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.remisiones_cabecera
    ADD CONSTRAINT remisiones_cabecera_rmc_farmacia_destino_id_fkey FOREIGN KEY (rmc_farmacia_destino_id) REFERENCES public.almacenes(alm_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5738 (class 2606 OID 16833)
-- Name: remisiones_detalle remisiones_detalle_rmd_cabecera_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.remisiones_detalle
    ADD CONSTRAINT remisiones_detalle_rmd_cabecera_id_fkey FOREIGN KEY (rmd_cabecera_id) REFERENCES public.remisiones_cabecera(rmc_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- TOC entry 5739 (class 2606 OID 16838)
-- Name: remisiones_detalle remisiones_detalle_rmd_medicamento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.remisiones_detalle
    ADD CONSTRAINT remisiones_detalle_rmd_medicamento_id_fkey FOREIGN KEY (rmd_medicamento_id) REFERENCES public.medicamentos(mdm_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5717 (class 2606 OID 16753)
-- Name: reservas reservas_rsr_consultorio_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reservas
    ADD CONSTRAINT reservas_rsr_consultorio_id_fkey FOREIGN KEY (rsr_consultorio_id) REFERENCES public.consultorios(cns_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5718 (class 2606 OID 16758)
-- Name: reservas reservas_rsr_especialidad_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reservas
    ADD CONSTRAINT reservas_rsr_especialidad_id_fkey FOREIGN KEY (rsr_especialidad_id) REFERENCES public.especialidades(spc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5719 (class 2606 OID 16763)
-- Name: reservas reservas_rsr_establecimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reservas
    ADD CONSTRAINT reservas_rsr_establecimiento_id_fkey FOREIGN KEY (rsr_establecimiento_id) REFERENCES public.establecimientos(stb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5720 (class 2606 OID 16748)
-- Name: reservas reservas_rsr_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reservas
    ADD CONSTRAINT reservas_rsr_medico_id_fkey FOREIGN KEY (rsr_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5721 (class 2606 OID 17704)
-- Name: reservas reservas_rsr_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reservas
    ADD CONSTRAINT reservas_rsr_persona_id_fkey FOREIGN KEY (rsr_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5722 (class 2606 OID 17570)
-- Name: reservas reservas_rsr_planificacion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.reservas
    ADD CONSTRAINT reservas_rsr_planificacion_id_fkey FOREIGN KEY (rsr_planificacion_id) REFERENCES public.planificaciones_medicas(pln_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5745 (class 2606 OID 17329)
-- Name: resultados_lab resultados_lab_rsl_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.resultados_lab
    ADD CONSTRAINT resultados_lab_rsl_medico_id_fkey FOREIGN KEY (rsl_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5809 (class 2606 OID 18133)
-- Name: sanciones_planilla sanciones_planilla_spl_planilla_salarios_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sanciones_planilla
    ADD CONSTRAINT sanciones_planilla_spl_planilla_salarios_id_fkey FOREIGN KEY (spl_planilla_salarios_id) REFERENCES public.planillas_salarios(pls_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5773 (class 2606 OID 17546)
-- Name: servicios_ambulancia servicios_ambulancia_sva_ambulancia_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.servicios_ambulancia
    ADD CONSTRAINT servicios_ambulancia_sva_ambulancia_id_fkey FOREIGN KEY (sva_ambulancia_id) REFERENCES public.ambulancias(amb_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5774 (class 2606 OID 17551)
-- Name: servicios_ambulancia servicios_ambulancia_sva_personal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.servicios_ambulancia
    ADD CONSTRAINT servicios_ambulancia_sva_personal_id_fkey FOREIGN KEY (sva_personal_id) REFERENCES public.personal_ambulancia(pam_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5743 (class 2606 OID 17724)
-- Name: solicitudes_alta solicitudes_alta_alt_paciente_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_alta
    ADD CONSTRAINT solicitudes_alta_alt_paciente_id_fkey FOREIGN KEY (alt_paciente_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5746 (class 2606 OID 17334)
-- Name: solicitudes_imagen solicitudes_imagen_sim_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_imagen
    ADD CONSTRAINT solicitudes_imagen_sim_medico_id_fkey FOREIGN KEY (sim_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5744 (class 2606 OID 17324)
-- Name: solicitudes_lab solicitudes_lab_sol_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_lab
    ADD CONSTRAINT solicitudes_lab_sol_medico_id_fkey FOREIGN KEY (sol_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5765 (class 2606 OID 17509)
-- Name: solicitudes_transfusion solicitudes_transfusion_sot_medico_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_transfusion
    ADD CONSTRAINT solicitudes_transfusion_sot_medico_id_fkey FOREIGN KEY (sot_medico_id) REFERENCES public.medicos(mdc_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5766 (class 2606 OID 17754)
-- Name: solicitudes_transfusion solicitudes_transfusion_sot_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_transfusion
    ADD CONSTRAINT solicitudes_transfusion_sot_persona_id_fkey FOREIGN KEY (sot_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5767 (class 2606 OID 17514)
-- Name: solicitudes_transfusion solicitudes_transfusion_sot_unidad_asignada_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.solicitudes_transfusion
    ADD CONSTRAINT solicitudes_transfusion_sot_unidad_asignada_id_fkey FOREIGN KEY (sot_unidad_asignada_id) REFERENCES public.unidades_sangre(uds_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5764 (class 2606 OID 17504)
-- Name: unidades_sangre unidades_sangre_uds_donante_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.unidades_sangre
    ADD CONSTRAINT unidades_sangre_uds_donante_id_fkey FOREIGN KEY (uds_donante_id) REFERENCES public.donantes_sangre(dsg_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- TOC entry 5708 (class 2606 OID 16448)
-- Name: usuarios usuarios_srs_rol_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_srs_rol_id_fkey FOREIGN KEY (srs_rol_id) REFERENCES public.roles(rls_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- TOC entry 5786 (class 2606 OID 17699)
-- Name: validaciones_identidad validaciones_identidad_vld_persona_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.validaciones_identidad
    ADD CONSTRAINT validaciones_identidad_vld_persona_id_fkey FOREIGN KEY (vld_persona_id) REFERENCES public.personas(per_id) ON UPDATE CASCADE ON DELETE RESTRICT;


-- Completed on 2026-10-29 15:57:14

--
-- PostgreSQL database dump complete
--

\unrestrict WtRMbsGDO3a2XcAeGicLz9t1WVyaTBSFRXICD6hBqRSksPXPVcna45gxHQeVm54

