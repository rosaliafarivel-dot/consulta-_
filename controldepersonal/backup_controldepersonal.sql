--
-- PostgreSQL database dump
--

\restrict RlT3JvhUwewtNDZCjDpfOkUggjJqxvVIVHqrW8SXwFd4lcDov1ub9bEAiwyFsiE

-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.11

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

ALTER TABLE IF EXISTS ONLY public.vacaciones_movimientos DROP CONSTRAINT IF EXISTS vacaciones_movimientos_id_usuario_fkey;
ALTER TABLE IF EXISTS ONLY public.vacaciones_movimientos DROP CONSTRAINT IF EXISTS vacaciones_movimientos_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.vacaciones DROP CONSTRAINT IF EXISTS vacaciones_id_tipo_permiso_fkey;
ALTER TABLE IF EXISTS ONLY public.vacaciones DROP CONSTRAINT IF EXISTS vacaciones_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.vacaciones DROP CONSTRAINT IF EXISTS vacaciones_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.usuarios DROP CONSTRAINT IF EXISTS usuarios_id_rol_fkey;
ALTER TABLE IF EXISTS ONLY public.usuarios DROP CONSTRAINT IF EXISTS usuarios_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.usuarios DROP CONSTRAINT IF EXISTS usuarios_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.suplencias DROP CONSTRAINT IF EXISTS suplencias_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.sanciones_disciplinarias DROP CONSTRAINT IF EXISTS sanciones_disciplinarias_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.saldos_vacaciones DROP CONSTRAINT IF EXISTS saldos_vacaciones_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.movimientos_personal DROP CONSTRAINT IF EXISTS movimientos_personal_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.horarios_referencia DROP CONSTRAINT IF EXISTS horarios_referencia_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.historial_modalidades DROP CONSTRAINT IF EXISTS historial_modalidades_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.file_requisitos DROP CONSTRAINT IF EXISTS file_requisitos_id_modalidad_fkey;
ALTER TABLE IF EXISTS ONLY public.file_requisitos DROP CONSTRAINT IF EXISTS file_requisitos_id_categoria_fkey;
ALTER TABLE IF EXISTS ONLY public.file_modalidades DROP CONSTRAINT IF EXISTS file_modalidades_id_tipo_contrato_fkey;
ALTER TABLE IF EXISTS ONLY public.file_documentos DROP CONSTRAINT IF EXISTS file_documentos_id_requisito_fkey;
ALTER TABLE IF EXISTS ONLY public.file_documentos DROP CONSTRAINT IF EXISTS file_documentos_id_expediente_fkey;
ALTER TABLE IF EXISTS ONLY public.feriados DROP CONSTRAINT IF EXISTS feriados_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.expedientes_contratacion DROP CONSTRAINT IF EXISTS expedientes_contratacion_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.expedientes_contratacion DROP CONSTRAINT IF EXISTS expedientes_contratacion_id_modalidad_fkey;
ALTER TABLE IF EXISTS ONLY public.expedientes_contratacion DROP CONSTRAINT IF EXISTS expedientes_contratacion_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.empleados DROP CONSTRAINT IF EXISTS empleados_id_tipo_contrato_fkey;
ALTER TABLE IF EXISTS ONLY public.empleados DROP CONSTRAINT IF EXISTS empleados_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.documentos DROP CONSTRAINT IF EXISTS documentos_id_tipo_documento_fkey;
ALTER TABLE IF EXISTS ONLY public.documentos DROP CONSTRAINT IF EXISTS documentos_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.contratos DROP CONSTRAINT IF EXISTS contratos_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.contratos DROP CONSTRAINT IF EXISTS contratos_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.configuracion_asistencia DROP CONSTRAINT IF EXISTS configuracion_asistencia_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.bienes_rentas_cumpleanos DROP CONSTRAINT IF EXISTS bienes_rentas_cumpleanos_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.bienes_rentas_cumpleanos DROP CONSTRAINT IF EXISTS bienes_rentas_cumpleanos_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.bajas_medicas DROP CONSTRAINT IF EXISTS bajas_medicas_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.bajas_medicas DROP CONSTRAINT IF EXISTS bajas_medicas_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.auditoria DROP CONSTRAINT IF EXISTS auditoria_id_usuario_fkey;
ALTER TABLE IF EXISTS ONLY public.auditoria DROP CONSTRAINT IF EXISTS auditoria_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.asistencia DROP CONSTRAINT IF EXISTS asistencia_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.asistencia DROP CONSTRAINT IF EXISTS asistencia_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.adendas_contrato DROP CONSTRAINT IF EXISTS adendas_contrato_id_regional_fkey;
ALTER TABLE IF EXISTS ONLY public.adendas_contrato DROP CONSTRAINT IF EXISTS adendas_contrato_id_empleado_fkey;
ALTER TABLE IF EXISTS ONLY public.adendas_contrato DROP CONSTRAINT IF EXISTS adendas_contrato_id_contrato_fkey;
DROP INDEX IF EXISTS public.usuarios_nombre_usuario_key;
DROP INDEX IF EXISTS public.tipos_permiso_nombre_key;
DROP INDEX IF EXISTS public.tipos_documento_nombre_key;
DROP INDEX IF EXISTS public.tipos_contrato_nombre_key;
DROP INDEX IF EXISTS public.saldos_vacaciones_id_empleado_anio_key;
DROP INDEX IF EXISTS public.roles_nombre_key;
DROP INDEX IF EXISTS public.regionales_codigo_key;
DROP INDEX IF EXISTS public.file_modalidades_codigo_key;
DROP INDEX IF EXISTS public.file_categorias_nombre_key;
DROP INDEX IF EXISTS public.empleados_id_regional_idx;
DROP INDEX IF EXISTS public.empleados_ci_idx;
DROP INDEX IF EXISTS public.configuracion_asistencia_id_regional_key;
ALTER TABLE IF EXISTS ONLY public.vacaciones DROP CONSTRAINT IF EXISTS vacaciones_pkey;
ALTER TABLE IF EXISTS ONLY public.vacaciones_movimientos DROP CONSTRAINT IF EXISTS vacaciones_movimientos_pkey;
ALTER TABLE IF EXISTS ONLY public.usuarios DROP CONSTRAINT IF EXISTS usuarios_pkey;
ALTER TABLE IF EXISTS ONLY public.tipos_permiso DROP CONSTRAINT IF EXISTS tipos_permiso_pkey;
ALTER TABLE IF EXISTS ONLY public.tipos_documento DROP CONSTRAINT IF EXISTS tipos_documento_pkey;
ALTER TABLE IF EXISTS ONLY public.tipos_contrato DROP CONSTRAINT IF EXISTS tipos_contrato_pkey;
ALTER TABLE IF EXISTS ONLY public.suplencias DROP CONSTRAINT IF EXISTS suplencias_pkey;
ALTER TABLE IF EXISTS ONLY public.sanciones_disciplinarias DROP CONSTRAINT IF EXISTS sanciones_disciplinarias_pkey;
ALTER TABLE IF EXISTS ONLY public.saldos_vacaciones DROP CONSTRAINT IF EXISTS saldos_vacaciones_pkey;
ALTER TABLE IF EXISTS ONLY public.roles DROP CONSTRAINT IF EXISTS roles_pkey;
ALTER TABLE IF EXISTS ONLY public.regionales DROP CONSTRAINT IF EXISTS regionales_pkey;
ALTER TABLE IF EXISTS ONLY public.movimientos_personal DROP CONSTRAINT IF EXISTS movimientos_personal_pkey;
ALTER TABLE IF EXISTS ONLY public.horarios_referencia DROP CONSTRAINT IF EXISTS horarios_referencia_pkey;
ALTER TABLE IF EXISTS ONLY public.historial_modalidades DROP CONSTRAINT IF EXISTS historial_modalidades_pkey;
ALTER TABLE IF EXISTS ONLY public.file_requisitos DROP CONSTRAINT IF EXISTS file_requisitos_pkey;
ALTER TABLE IF EXISTS ONLY public.file_modalidades DROP CONSTRAINT IF EXISTS file_modalidades_pkey;
ALTER TABLE IF EXISTS ONLY public.file_documentos DROP CONSTRAINT IF EXISTS file_documentos_pkey;
ALTER TABLE IF EXISTS ONLY public.file_categorias DROP CONSTRAINT IF EXISTS file_categorias_pkey;
ALTER TABLE IF EXISTS ONLY public.feriados DROP CONSTRAINT IF EXISTS feriados_pkey;
ALTER TABLE IF EXISTS ONLY public.expedientes_contratacion DROP CONSTRAINT IF EXISTS expedientes_contratacion_pkey;
ALTER TABLE IF EXISTS ONLY public.empleados DROP CONSTRAINT IF EXISTS empleados_pkey;
ALTER TABLE IF EXISTS ONLY public.documentos DROP CONSTRAINT IF EXISTS documentos_pkey;
ALTER TABLE IF EXISTS ONLY public.contratos DROP CONSTRAINT IF EXISTS contratos_pkey;
ALTER TABLE IF EXISTS ONLY public.configuracion_asistencia DROP CONSTRAINT IF EXISTS configuracion_asistencia_pkey;
ALTER TABLE IF EXISTS ONLY public.bienes_rentas_cumpleanos DROP CONSTRAINT IF EXISTS bienes_rentas_cumpleanos_pkey;
ALTER TABLE IF EXISTS ONLY public.bajas_medicas DROP CONSTRAINT IF EXISTS bajas_medicas_pkey;
ALTER TABLE IF EXISTS ONLY public.auditoria DROP CONSTRAINT IF EXISTS auditoria_pkey;
ALTER TABLE IF EXISTS ONLY public.asistencia DROP CONSTRAINT IF EXISTS asistencia_pkey;
ALTER TABLE IF EXISTS ONLY public.adendas_contrato DROP CONSTRAINT IF EXISTS adendas_contrato_pkey;
ALTER TABLE IF EXISTS public.vacaciones_movimientos ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.vacaciones ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.usuarios ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.tipos_permiso ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.tipos_documento ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.tipos_contrato ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.suplencias ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.sanciones_disciplinarias ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.saldos_vacaciones ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.roles ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.regionales ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.movimientos_personal ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.horarios_referencia ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.historial_modalidades ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.file_requisitos ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.file_modalidades ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.file_documentos ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.file_categorias ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.feriados ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.expedientes_contratacion ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.empleados ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.documentos ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.contratos ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.configuracion_asistencia ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.bienes_rentas_cumpleanos ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.bajas_medicas ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.auditoria ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.asistencia ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.adendas_contrato ALTER COLUMN id DROP DEFAULT;
DROP SEQUENCE IF EXISTS public.vacaciones_movimientos_id_seq;
DROP TABLE IF EXISTS public.vacaciones_movimientos;
DROP SEQUENCE IF EXISTS public.vacaciones_id_seq;
DROP TABLE IF EXISTS public.vacaciones;
DROP SEQUENCE IF EXISTS public.usuarios_id_seq;
DROP TABLE IF EXISTS public.usuarios;
DROP SEQUENCE IF EXISTS public.tipos_permiso_id_seq;
DROP TABLE IF EXISTS public.tipos_permiso;
DROP SEQUENCE IF EXISTS public.tipos_documento_id_seq;
DROP TABLE IF EXISTS public.tipos_documento;
DROP SEQUENCE IF EXISTS public.tipos_contrato_id_seq;
DROP TABLE IF EXISTS public.tipos_contrato;
DROP SEQUENCE IF EXISTS public.suplencias_id_seq;
DROP TABLE IF EXISTS public.suplencias;
DROP SEQUENCE IF EXISTS public.sanciones_disciplinarias_id_seq;
DROP TABLE IF EXISTS public.sanciones_disciplinarias;
DROP SEQUENCE IF EXISTS public.saldos_vacaciones_id_seq;
DROP TABLE IF EXISTS public.saldos_vacaciones;
DROP SEQUENCE IF EXISTS public.roles_id_seq;
DROP TABLE IF EXISTS public.roles;
DROP SEQUENCE IF EXISTS public.regionales_id_seq;
DROP TABLE IF EXISTS public.regionales;
DROP SEQUENCE IF EXISTS public.movimientos_personal_id_seq;
DROP TABLE IF EXISTS public.movimientos_personal;
DROP SEQUENCE IF EXISTS public.horarios_referencia_id_seq;
DROP TABLE IF EXISTS public.horarios_referencia;
DROP SEQUENCE IF EXISTS public.historial_modalidades_id_seq;
DROP TABLE IF EXISTS public.historial_modalidades;
DROP SEQUENCE IF EXISTS public.file_requisitos_id_seq;
DROP TABLE IF EXISTS public.file_requisitos;
DROP SEQUENCE IF EXISTS public.file_modalidades_id_seq;
DROP TABLE IF EXISTS public.file_modalidades;
DROP SEQUENCE IF EXISTS public.file_documentos_id_seq;
DROP TABLE IF EXISTS public.file_documentos;
DROP SEQUENCE IF EXISTS public.file_categorias_id_seq;
DROP TABLE IF EXISTS public.file_categorias;
DROP SEQUENCE IF EXISTS public.feriados_id_seq;
DROP TABLE IF EXISTS public.feriados;
DROP SEQUENCE IF EXISTS public.expedientes_contratacion_id_seq;
DROP TABLE IF EXISTS public.expedientes_contratacion;
DROP SEQUENCE IF EXISTS public.empleados_id_seq;
DROP TABLE IF EXISTS public.empleados;
DROP SEQUENCE IF EXISTS public.documentos_id_seq;
DROP TABLE IF EXISTS public.documentos;
DROP SEQUENCE IF EXISTS public.contratos_id_seq;
DROP TABLE IF EXISTS public.contratos;
DROP SEQUENCE IF EXISTS public.configuracion_asistencia_id_seq;
DROP TABLE IF EXISTS public.configuracion_asistencia;
DROP SEQUENCE IF EXISTS public.bienes_rentas_cumpleanos_id_seq;
DROP TABLE IF EXISTS public.bienes_rentas_cumpleanos;
DROP SEQUENCE IF EXISTS public.bajas_medicas_id_seq;
DROP TABLE IF EXISTS public.bajas_medicas;
DROP SEQUENCE IF EXISTS public.auditoria_id_seq;
DROP TABLE IF EXISTS public.auditoria;
DROP SEQUENCE IF EXISTS public.asistencia_id_seq;
DROP TABLE IF EXISTS public.asistencia;
DROP SEQUENCE IF EXISTS public.adendas_contrato_id_seq;
DROP TABLE IF EXISTS public.adendas_contrato;
SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: adendas_contrato; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.adendas_contrato (
    id integer NOT NULL,
    id_contrato integer NOT NULL,
    id_empleado integer NOT NULL,
    id_regional integer,
    nro_adenda character varying(50) NOT NULL,
    fecha_inicio_ampliada date NOT NULL,
    fecha_fin_ampliada date NOT NULL,
    monto_ajustado numeric(10,2),
    objeto_adenda text NOT NULL,
    ruta_archivo character varying(255),
    estado character varying(30) DEFAULT 'Vigente'::character varying NOT NULL,
    creado_por integer,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: adendas_contrato_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.adendas_contrato_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: adendas_contrato_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.adendas_contrato_id_seq OWNED BY public.adendas_contrato.id;


--
-- Name: asistencia; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.asistencia (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_regional integer,
    fecha date NOT NULL,
    hora_entrada character varying(10),
    hora_salida character varying(10),
    minutos_retraso integer DEFAULT 0 NOT NULL,
    estado character varying(30) DEFAULT 'Presente'::character varying NOT NULL,
    observacion text,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: asistencia_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.asistencia_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: asistencia_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.asistencia_id_seq OWNED BY public.asistencia.id;


--
-- Name: auditoria; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auditoria (
    id integer NOT NULL,
    id_usuario integer,
    id_regional integer,
    accion character varying(80) NOT NULL,
    tabla_afectada character varying(80) NOT NULL,
    descripcion text NOT NULL,
    fecha timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: auditoria_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auditoria_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auditoria_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auditoria_id_seq OWNED BY public.auditoria.id;


--
-- Name: bajas_medicas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bajas_medicas (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_regional integer,
    tipo_incapacidad character varying(80) DEFAULT 'Enfermedad Común'::character varying NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date NOT NULL,
    dias integer DEFAULT 1 NOT NULL,
    nro_certificado character varying(80),
    centro_medico character varying(150),
    diagnostico text,
    ruta_archivo character varying(255),
    estado character varying(30) DEFAULT 'Vigente'::character varying NOT NULL,
    registrado_por integer,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: bajas_medicas_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bajas_medicas_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bajas_medicas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bajas_medicas_id_seq OWNED BY public.bajas_medicas.id;


--
-- Name: bienes_rentas_cumpleanos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bienes_rentas_cumpleanos (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_regional integer,
    anio integer NOT NULL,
    fecha_presentacion date,
    nro_declaracion character varying(80),
    ruta_archivo character varying(255),
    estado character varying(30) DEFAULT 'Pendiente'::character varying NOT NULL,
    observacion text,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: bienes_rentas_cumpleanos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bienes_rentas_cumpleanos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bienes_rentas_cumpleanos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bienes_rentas_cumpleanos_id_seq OWNED BY public.bienes_rentas_cumpleanos.id;


--
-- Name: configuracion_asistencia; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.configuracion_asistencia (
    id integer NOT NULL,
    id_regional integer,
    hora_entrada character varying(10) DEFAULT '08:30:00'::character varying NOT NULL,
    minutos_tolerancia integer DEFAULT 10 NOT NULL,
    hora_salida character varying(10) DEFAULT '16:30:00'::character varying NOT NULL
);


--
-- Name: configuracion_asistencia_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.configuracion_asistencia_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: configuracion_asistencia_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.configuracion_asistencia_id_seq OWNED BY public.configuracion_asistencia.id;


--
-- Name: contratos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contratos (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_regional integer,
    n_contrato character varying(80),
    cargo character varying(150),
    monto numeric(10,2) DEFAULT 0.00,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    archivo_ruta character varying(255),
    estado character varying(30) DEFAULT 'Vigente'::character varying NOT NULL,
    observaciones text,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: contratos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.contratos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: contratos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.contratos_id_seq OWNED BY public.contratos.id;


--
-- Name: documentos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.documentos (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_tipo_documento integer NOT NULL,
    nombre_archivo character varying(255) NOT NULL,
    ruta_archivo character varying(255) NOT NULL,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: documentos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.documentos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: documentos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.documentos_id_seq OWNED BY public.documentos.id;


--
-- Name: empleados; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.empleados (
    id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    apellido character varying(100) NOT NULL,
    cargo character varying(255),
    tipo_personal character varying(30),
    monto numeric(10,2) DEFAULT 0.00 NOT NULL,
    ci character varying(30) NOT NULL,
    fecha_nacimiento date,
    telefono character varying(30),
    direccion character varying(255),
    localizacion character varying(120),
    id_regional integer,
    id_tipo_contrato integer,
    fecha_ingreso date,
    fecha_baja date,
    motivo_baja character varying(120),
    no_recontratable boolean DEFAULT false NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    nro_item character varying(50),
    nro_memorandum character varying(80),
    sexo character varying(20)
);


--
-- Name: empleados_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.empleados_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: empleados_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.empleados_id_seq OWNED BY public.empleados.id;


--
-- Name: expedientes_contratacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.expedientes_contratacion (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_modalidad integer NOT NULL,
    id_regional integer,
    codigo character varying(60),
    estado character varying(40) DEFAULT 'En Proceso'::character varying NOT NULL,
    observaciones text,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: expedientes_contratacion_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.expedientes_contratacion_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: expedientes_contratacion_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.expedientes_contratacion_id_seq OWNED BY public.expedientes_contratacion.id;


--
-- Name: feriados; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.feriados (
    id integer NOT NULL,
    id_regional integer,
    fecha date NOT NULL,
    descripcion character varying(150) NOT NULL,
    nacional boolean DEFAULT true NOT NULL
);


--
-- Name: feriados_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.feriados_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: feriados_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.feriados_id_seq OWNED BY public.feriados.id;


--
-- Name: file_categorias; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.file_categorias (
    id integer NOT NULL,
    nombre character varying(120) NOT NULL,
    orden integer DEFAULT 1 NOT NULL
);


--
-- Name: file_categorias_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.file_categorias_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: file_categorias_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.file_categorias_id_seq OWNED BY public.file_categorias.id;


--
-- Name: file_documentos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.file_documentos (
    id integer NOT NULL,
    id_expediente integer NOT NULL,
    id_requisito integer NOT NULL,
    nombre_archivo character varying(255) NOT NULL,
    ruta_archivo character varying(255) NOT NULL,
    estado character varying(30) DEFAULT 'Pendiente'::character varying NOT NULL,
    observacion text,
    subido_por integer,
    revisado_por integer,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: file_documentos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.file_documentos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: file_documentos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.file_documentos_id_seq OWNED BY public.file_documentos.id;


--
-- Name: file_modalidades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.file_modalidades (
    id integer NOT NULL,
    codigo character varying(40) NOT NULL,
    nombre character varying(120) NOT NULL,
    id_tipo_contrato integer
);


--
-- Name: file_modalidades_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.file_modalidades_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: file_modalidades_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.file_modalidades_id_seq OWNED BY public.file_modalidades.id;


--
-- Name: file_requisitos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.file_requisitos (
    id integer NOT NULL,
    id_modalidad integer NOT NULL,
    id_categoria integer NOT NULL,
    nombre character varying(200) NOT NULL,
    descripcion character varying(255),
    orden integer DEFAULT 1 NOT NULL,
    obligatorio boolean DEFAULT true NOT NULL,
    activo boolean DEFAULT true NOT NULL
);


--
-- Name: file_requisitos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.file_requisitos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: file_requisitos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.file_requisitos_id_seq OWNED BY public.file_requisitos.id;


--
-- Name: historial_modalidades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.historial_modalidades (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    modalidad_anterior character varying(100),
    modalidad_nueva character varying(100) NOT NULL,
    motivo text,
    id_usuario integer,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: historial_modalidades_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.historial_modalidades_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: historial_modalidades_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.historial_modalidades_id_seq OWNED BY public.historial_modalidades.id;


--
-- Name: horarios_referencia; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.horarios_referencia (
    id integer NOT NULL,
    id_regional integer,
    nombre character varying(100) NOT NULL,
    hora_entrada character varying(10) NOT NULL,
    hora_salida character varying(10) NOT NULL,
    tolerancia_minutos integer DEFAULT 10 NOT NULL,
    activo boolean DEFAULT true NOT NULL
);


--
-- Name: horarios_referencia_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.horarios_referencia_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: horarios_referencia_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.horarios_referencia_id_seq OWNED BY public.horarios_referencia.id;


--
-- Name: movimientos_personal; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.movimientos_personal (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    tipo_movimiento character varying(50) DEFAULT 'TRASLADO_REGIONAL'::character varying NOT NULL,
    id_regional_origen integer,
    regional_origen_nombre character varying(120),
    id_regional_destino integer,
    regional_destino_nombre character varying(120),
    fecha_efectiva date NOT NULL,
    nro_memorandum character varying(80),
    motivo text,
    nuevo_cargo character varying(150),
    id_usuario_registro integer,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    nueva_unidad character varying(150)
);


--
-- Name: movimientos_personal_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.movimientos_personal_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: movimientos_personal_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.movimientos_personal_id_seq OWNED BY public.movimientos_personal.id;


--
-- Name: regionales; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.regionales (
    id integer NOT NULL,
    codigo character varying(50) NOT NULL,
    nombre character varying(120) NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp(3) without time zone NOT NULL
);


--
-- Name: regionales_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.regionales_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: regionales_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.regionales_id_seq OWNED BY public.regionales.id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.roles (
    id integer NOT NULL,
    nombre character varying(80) NOT NULL,
    descripcion text
);


--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.roles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;


--
-- Name: saldos_vacaciones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saldos_vacaciones (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    anio integer NOT NULL,
    dias_asignados numeric(4,1) DEFAULT 0.0 NOT NULL,
    dias_usados numeric(4,1) DEFAULT 0.0 NOT NULL,
    dias_anulados numeric(4,1) DEFAULT 0.0 NOT NULL,
    estado_gestion character varying(40) DEFAULT 'Vigente'::character varying NOT NULL,
    actualizado_en timestamp(3) without time zone NOT NULL
);


--
-- Name: saldos_vacaciones_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.saldos_vacaciones_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: saldos_vacaciones_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.saldos_vacaciones_id_seq OWNED BY public.saldos_vacaciones.id;


--
-- Name: sanciones_disciplinarias; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sanciones_disciplinarias (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_regional integer,
    tipo character varying(60) NOT NULL,
    articulo_ref character varying(40),
    dias_sancion integer DEFAULT 0 NOT NULL,
    nro_memorandum character varying(80),
    motivo text NOT NULL,
    fecha_sancion date NOT NULL,
    registrado_por integer,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: sanciones_disciplinarias_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sanciones_disciplinarias_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sanciones_disciplinarias_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sanciones_disciplinarias_id_seq OWNED BY public.sanciones_disciplinarias.id;


--
-- Name: suplencias; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.suplencias (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_regional integer,
    empleado_suplido character varying(150) NOT NULL,
    cargo_suplido character varying(150) NOT NULL,
    motivo_ausencia character varying(80) NOT NULL,
    diferencia_salarial numeric(10,2) DEFAULT 0.00 NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    nro_memorandum character varying(80),
    estado character varying(30) DEFAULT 'Vigente'::character varying NOT NULL,
    registrado_por integer,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: suplencias_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.suplencias_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: suplencias_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.suplencias_id_seq OWNED BY public.suplencias.id;


--
-- Name: tipos_contrato; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tipos_contrato (
    id integer NOT NULL,
    nombre character varying(80) NOT NULL,
    descripcion character varying(255)
);


--
-- Name: tipos_contrato_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tipos_contrato_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tipos_contrato_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tipos_contrato_id_seq OWNED BY public.tipos_contrato.id;


--
-- Name: tipos_documento; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tipos_documento (
    id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    descripcion character varying(255)
);


--
-- Name: tipos_documento_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tipos_documento_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tipos_documento_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tipos_documento_id_seq OWNED BY public.tipos_documento.id;


--
-- Name: tipos_permiso; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tipos_permiso (
    id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    requiere_respaldo boolean DEFAULT false NOT NULL,
    descuenta_vacacion boolean DEFAULT false NOT NULL,
    activo boolean DEFAULT true NOT NULL
);


--
-- Name: tipos_permiso_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tipos_permiso_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tipos_permiso_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tipos_permiso_id_seq OWNED BY public.tipos_permiso.id;


--
-- Name: usuarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuarios (
    id integer NOT NULL,
    nombre_usuario character varying(50) NOT NULL,
    password_hash character varying(255) NOT NULL,
    nombre_completo character varying(150) NOT NULL,
    id_rol integer NOT NULL,
    id_empleado integer,
    id_regional integer,
    activo boolean DEFAULT true NOT NULL,
    debe_cambiar_password boolean DEFAULT false NOT NULL,
    acceso_total boolean DEFAULT false NOT NULL,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: usuarios_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.usuarios_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: usuarios_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.usuarios_id_seq OWNED BY public.usuarios.id;


--
-- Name: vacaciones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vacaciones (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    id_regional integer,
    id_tipo_permiso integer,
    tipo_solicitud character varying(30) DEFAULT 'vacacion'::character varying NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date NOT NULL,
    dias_solicitados numeric(4,1) NOT NULL,
    motivo text,
    ruta_archivo character varying(255),
    estado character varying(30) DEFAULT 'pendiente'::character varying NOT NULL,
    aprobado_por integer,
    observacion text,
    creado_en timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: vacaciones_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vacaciones_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vacaciones_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vacaciones_id_seq OWNED BY public.vacaciones.id;


--
-- Name: vacaciones_movimientos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vacaciones_movimientos (
    id integer NOT NULL,
    id_empleado integer NOT NULL,
    tipo_movimiento character varying(30) NOT NULL,
    dias numeric(4,1) DEFAULT 0.0 NOT NULL,
    saldo_anterior numeric(4,1) DEFAULT 0.0 NOT NULL,
    saldo_nuevo numeric(4,1) DEFAULT 0.0 NOT NULL,
    motivo character varying(500) NOT NULL,
    id_usuario integer NOT NULL,
    fecha_movimiento timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: vacaciones_movimientos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vacaciones_movimientos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vacaciones_movimientos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vacaciones_movimientos_id_seq OWNED BY public.vacaciones_movimientos.id;


--
-- Name: adendas_contrato id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adendas_contrato ALTER COLUMN id SET DEFAULT nextval('public.adendas_contrato_id_seq'::regclass);


--
-- Name: asistencia id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asistencia ALTER COLUMN id SET DEFAULT nextval('public.asistencia_id_seq'::regclass);


--
-- Name: auditoria id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria ALTER COLUMN id SET DEFAULT nextval('public.auditoria_id_seq'::regclass);


--
-- Name: bajas_medicas id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bajas_medicas ALTER COLUMN id SET DEFAULT nextval('public.bajas_medicas_id_seq'::regclass);


--
-- Name: bienes_rentas_cumpleanos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bienes_rentas_cumpleanos ALTER COLUMN id SET DEFAULT nextval('public.bienes_rentas_cumpleanos_id_seq'::regclass);


--
-- Name: configuracion_asistencia id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.configuracion_asistencia ALTER COLUMN id SET DEFAULT nextval('public.configuracion_asistencia_id_seq'::regclass);


--
-- Name: contratos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contratos ALTER COLUMN id SET DEFAULT nextval('public.contratos_id_seq'::regclass);


--
-- Name: documentos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documentos ALTER COLUMN id SET DEFAULT nextval('public.documentos_id_seq'::regclass);


--
-- Name: empleados id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.empleados ALTER COLUMN id SET DEFAULT nextval('public.empleados_id_seq'::regclass);


--
-- Name: expedientes_contratacion id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expedientes_contratacion ALTER COLUMN id SET DEFAULT nextval('public.expedientes_contratacion_id_seq'::regclass);


--
-- Name: feriados id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feriados ALTER COLUMN id SET DEFAULT nextval('public.feriados_id_seq'::regclass);


--
-- Name: file_categorias id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_categorias ALTER COLUMN id SET DEFAULT nextval('public.file_categorias_id_seq'::regclass);


--
-- Name: file_documentos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_documentos ALTER COLUMN id SET DEFAULT nextval('public.file_documentos_id_seq'::regclass);


--
-- Name: file_modalidades id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_modalidades ALTER COLUMN id SET DEFAULT nextval('public.file_modalidades_id_seq'::regclass);


--
-- Name: file_requisitos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_requisitos ALTER COLUMN id SET DEFAULT nextval('public.file_requisitos_id_seq'::regclass);


--
-- Name: historial_modalidades id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_modalidades ALTER COLUMN id SET DEFAULT nextval('public.historial_modalidades_id_seq'::regclass);


--
-- Name: horarios_referencia id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.horarios_referencia ALTER COLUMN id SET DEFAULT nextval('public.horarios_referencia_id_seq'::regclass);


--
-- Name: movimientos_personal id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movimientos_personal ALTER COLUMN id SET DEFAULT nextval('public.movimientos_personal_id_seq'::regclass);


--
-- Name: regionales id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regionales ALTER COLUMN id SET DEFAULT nextval('public.regionales_id_seq'::regclass);


--
-- Name: roles id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);


--
-- Name: saldos_vacaciones id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saldos_vacaciones ALTER COLUMN id SET DEFAULT nextval('public.saldos_vacaciones_id_seq'::regclass);


--
-- Name: sanciones_disciplinarias id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sanciones_disciplinarias ALTER COLUMN id SET DEFAULT nextval('public.sanciones_disciplinarias_id_seq'::regclass);


--
-- Name: suplencias id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suplencias ALTER COLUMN id SET DEFAULT nextval('public.suplencias_id_seq'::regclass);


--
-- Name: tipos_contrato id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipos_contrato ALTER COLUMN id SET DEFAULT nextval('public.tipos_contrato_id_seq'::regclass);


--
-- Name: tipos_documento id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipos_documento ALTER COLUMN id SET DEFAULT nextval('public.tipos_documento_id_seq'::regclass);


--
-- Name: tipos_permiso id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipos_permiso ALTER COLUMN id SET DEFAULT nextval('public.tipos_permiso_id_seq'::regclass);


--
-- Name: usuarios id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios ALTER COLUMN id SET DEFAULT nextval('public.usuarios_id_seq'::regclass);


--
-- Name: vacaciones id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones ALTER COLUMN id SET DEFAULT nextval('public.vacaciones_id_seq'::regclass);


--
-- Name: vacaciones_movimientos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones_movimientos ALTER COLUMN id SET DEFAULT nextval('public.vacaciones_movimientos_id_seq'::regclass);


--
-- Data for Name: adendas_contrato; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.adendas_contrato (id, id_contrato, id_empleado, id_regional, nro_adenda, fecha_inicio_ampliada, fecha_fin_ampliada, monto_ajustado, objeto_adenda, ruta_archivo, estado, creado_por, creado_en) FROM stdin;
1	2	2	1	213	2026-11-13	2027-05-12	241221.00	adenda	archivos/adendas/adenda_2_20261113_171834_69b20c.pdf	Vigente	1	2026-11-13 12:18:34
\.


--
-- Data for Name: asistencia; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.asistencia (id, id_empleado, id_regional, fecha, hora_entrada, hora_salida, minutos_retraso, estado, observacion, creado_en) FROM stdin;
\.


--
-- Data for Name: auditoria; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.auditoria (id, id_usuario, id_regional, accion, tabla_afectada, descripcion, fecha) FROM stdin;
1	1	1	CREAR	empleados	Empleado creado: GABRIEL LIBER CLAVIJO FLORES (ID 7), Cargo: JEFE NACIONAL DE RECURSOS HUMANOS	2026-11-19 10:55:38
2	1	1	CREAR	empleados	Empleado creado: ABAD GUITIRREZ (ID 8), Cargo: DESARROLLADOR, Modalidad: ITEM	2026-11-19 13:50:37
3	1030	1	CAMBIAR_REGIONAL	usuarios	El usuario gestor cambió de vista a la regional Santa Cruz	2026-11-20 16:09:47
4	1030	2	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Santa Cruz	2026-11-20 16:09:47
5	1030	3	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Cochabamba	2026-11-20 16:10:03
6	1030	4	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Oruro	2026-11-20 16:10:08
7	1030	5	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Potosí	2026-11-20 16:10:13
8	1030	6	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Chuquisaca	2026-11-20 16:10:18
9	1030	7	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Tarija	2026-11-20 16:10:27
10	1030	8	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Beni	2026-11-20 16:10:33
11	1030	9	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Pando	2026-11-20 16:10:39
12	1030	10	CAMBIAR_REGIONAL	usuarios	El usuario gestor ingresó a consultar la regional Oficina Nacional	2026-11-20 16:10:47
13	1030	1	CAMBIAR_REGIONAL	usuarios	El usuario gestor cambió de vista a la regional Policonsultorio	2026-11-22 10:30:04
14	1030	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-11-23 10:58:59
15	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 00:39:52.048
16	1030	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 00:39:52.195
17	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 00:47:09.516
18	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 01:25:05
19	1	1	SUBIR_DOCUMENTO	file_documentos	Subió DOCUMENTO DE PRUEBA.pdf	2026-12-02 13:09:27.9
20	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 13:32:31.124
21	1	1	CAMBIAR_PASSWORD	usuarios	Restableció contraseña de abad.guitirrez	2026-12-02 13:32:31.279
22	1	1	CAMBIAR_PASSWORD	usuarios	Restableció contraseña de vladimir.quisbert	2026-12-02 13:32:31.363
23	1	1	CAMBIAR_PASSWORD	usuarios	Restableció contraseña de luis.cuno	2026-12-02 13:32:31.435
24	1032	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 13:41:54.282
25	1032	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 14:08:13.935
26	1024	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 14:26:56.83
27	1025	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 15:15:02.537
28	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-02 15:36:36.289
29	1030	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-03 00:44:09.781
30	1030	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-04 12:51:54.528
31	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-04 13:12:09.943
32	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-04 13:14:49.54
33	1030	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-04 13:43:23.336
34	1	1	SUBIR_DOCUMENTO	file_documentos	Subió Contrato_de_Trabajo_1796392007221.pdf	2026-12-04 13:46:47.291
35	1	1	ESTADO_BAJA	bajas_medicas	Baja #2 → Concluida	2026-12-04 20:14:50.867
36	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-07 13:26:15.801
37	1	1	ESTADO_BAJA	bajas_medicas	Baja #1 → Visto Digital	2026-12-07 14:45:21.463
38	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-14 14:24:07.835
39	1030	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-14 14:24:08.096
40	1025	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-14 14:24:08.245
41	1032	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-14 14:24:08.497
42	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-14 14:25:10.358
43	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-14 14:31:11.345
44	1	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-14 14:45:17.047
45	1030	1	LOGIN	usuarios	Inicio de sesión exitoso (La Paz)	2026-12-14 14:45:28.872
\.


--
-- Data for Name: bajas_medicas; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.bajas_medicas (id, id_empleado, id_regional, tipo_incapacidad, fecha_inicio, fecha_fin, dias, nro_certificado, centro_medico, diagnostico, ruta_archivo, estado, registrado_por, creado_en) FROM stdin;
2	3	1	Enfermedad Común (75%)	2026-11-17	2026-11-17	1	21	Caja de Salud de Caminos y R.A.	CIE-10: 21	uploads/bajas_medicas/baja_3_20261117_161802_a090fd.pdf	Concluida	1026	2026-11-17 11:18:02
1	1	1	Enfermedad Común (75%)	2026-11-13	2026-11-18	6	21	Caja de Salud de Caminos	APENDICE	uploads/bajas_medicas/baja_1_20261113_024340_239917.pdf	Visto Digital	1024	2026-11-12 21:43:40
\.


--
-- Data for Name: bienes_rentas_cumpleanos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.bienes_rentas_cumpleanos (id, id_empleado, id_regional, anio, fecha_presentacion, nro_declaracion, ruta_archivo, estado, observacion, creado_en) FROM stdin;
2	3	1	2026	\N	\N	\N	Pendiente	Anual (Administrativo)	2026-12-02 00:39:37.443
4	1	1	2026	\N	\N	\N	Pendiente	Inicio de Contrato (Administrativo)	2026-12-02 00:39:37.443
5	1	1	2026	\N	\N	\N	Pendiente	Final de Contrato (Administrativo)	2026-12-02 00:39:37.443
6	6	10	2026	\N	\N	\N	Pendiente	Anual (Médico)	2026-12-02 00:39:37.443
\.


--
-- Data for Name: configuracion_asistencia; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.configuracion_asistencia (id, id_regional, hora_entrada, minutos_tolerancia, hora_salida) FROM stdin;
1	1	08:30:00	10	16:30:00
2	20	08:30:00	10	16:30:00
3	21	08:30:00	10	16:30:00
5	23	08:30:00	10	16:30:00
\.


--
-- Data for Name: contratos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.contratos (id, id_empleado, id_regional, n_contrato, cargo, monto, fecha_inicio, fecha_fin, archivo_ruta, estado, observaciones, creado_en) FROM stdin;
1	1	1	21	DESARROLADOR	3000.00	2026-11-13	2027-11-12	\N	Vigente	\N	2026-11-12 20:49:39
2	2	1	12	DESARROLADOR	241221.00	2026-11-13	2027-05-12	archivos/contrato_2_20261116_142804_f8fb6bc8.pdf	Vigente	\N	2026-11-13 09:25:20
3	3	1	12	DESARROLADOR	241221.00	2026-11-13	2027-11-12	\N	Vigente	\N	2026-11-13 10:17:04
4	6	10	21	DOCTOR	3000.00	2026-11-16	\N	\N	Vigente	\N	2026-11-15 20:30:20
7	7	1	21	JEFE NACIONAL DE RECURSOS HUMANOS	3000.00	2026-11-19	\N	\N	Vigente	\N	2026-11-19 10:55:37
8	8	1	31	DESARROLLADOR	23211.00	2018-06-19	\N	archivos/contrato_prueba_31_abad.pdf	Vigente	\N	2026-11-19 13:50:37
\.


--
-- Data for Name: documentos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.documentos (id, id_empleado, id_tipo_documento, nombre_archivo, ruta_archivo, creado_en) FROM stdin;
\.


--
-- Data for Name: empleados; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.empleados (id, nombre, apellido, cargo, tipo_personal, monto, ci, fecha_nacimiento, telefono, direccion, localizacion, id_regional, id_tipo_contrato, fecha_ingreso, fecha_baja, motivo_baja, no_recontratable, activo, creado_en, nro_item, nro_memorandum, sexo) FROM stdin;
1	VLADIMIR LEONARDO	QUISBERT RIOS	DESARROLADOR	Administrativo	3000.00	31212	2002-07-19	67349403	ALTO LA MERCED	La Paz	1	2	2026-11-13	\N	\N	f	t	2026-11-12 20:49:39	\N	\N	\N
2	LUIS	CUNO	DESARROLADOR	Administrativo	30000.00	1234321	2000-06-06	69854971	OBRAJES	La Paz	1	3	2026-11-13	\N	\N	f	t	2026-11-13 09:25:20	\N	\N	\N
3	ROSALIA FARIVEL	HUAYHUA MAMANI	DESARROLADOR	Administrativo	241221.00	24233	2004-07-16	63168656	ZONA LA MERCED	La Paz	1	1	2026-11-13	2026-11-18	\N	f	f	2026-11-13 10:17:04	\N	\N	\N
6	RONAL	GARCIA	DOCTOR	Administrativo	3000.00	13183717	2000-06-16	68021097	OBRAJES	Oficina Nacional	10	1	2026-11-16	\N	\N	f	f	2026-11-15 20:30:20	\N	\N	\N
7	GABRIEL LIBER	CLAVIJO FLORES	JEFE NACIONAL DE RECURSOS HUMANOS	Administrativo	3000.00	7264349	\N	77403132	BATILLON COLORADOS	La Paz	1	1	2026-11-19	\N	\N	f	t	2026-11-19 10:55:37	\N	\N	\N
8	ABAD	GUITIRREZ	DESARROLLADOR	Administrativo	23211.00	12321	1996-10-16	34142112	VILLA.FATIMA	La Paz	1	1	2018-06-19	\N	\N	f	t	2026-11-19 13:50:37	\N	\N	\N
\.


--
-- Data for Name: expedientes_contratacion; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.expedientes_contratacion (id, id_empleado, id_modalidad, id_regional, codigo, estado, observaciones, creado_en) FROM stdin;
1	1	2	1	LABORAL-20261113-0001	Incompleto	Expediente inicial generado automáticamente al registrar empleado en modalidad EVENTUAL	2026-11-12 20:49:39
2	2	3	1	CONSULTOR-20261113-0002	Incompleto	Expediente inicial generado automáticamente al registrar empleado en modalidad CONSULTOR	2026-11-13 09:25:20
3	3	1	1	ITEM-20261113-0003	Incompleto	Expediente inicial generado automáticamente al registrar empleado en modalidad ITEM (Ítem N° 13)	2026-11-13 10:17:04
4	6	1	10	ITEM-20261116-0006	Observado	no tiene la ley1178	2026-11-15 20:30:20
5	7	1	1	ITEM-20261119-0007	Incompleto	Expediente inicial generado automáticamente al registrar empleado en modalidad ITEM (Ítem N° 21)	2026-11-19 10:55:37
6	8	1	1	ITEM-20261119-0008	Incompleto	Expediente inicial generado automáticamente al registrar empleado en modalidad ITEM (Ítem N° 32)	2026-11-19 13:50:37
\.


--
-- Data for Name: feriados; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.feriados (id, id_regional, fecha, descripcion, nacional) FROM stdin;
1	\N	2026-01-01	Año Nuevo	t
2	\N	2026-01-22	Día del Estado Plurinacional	t
3	\N	2026-02-16	Carnaval (Lunes)	t
4	\N	2026-02-17	Carnaval (Martes)	t
5	\N	2026-04-03	Viernes Santo	t
6	\N	2026-05-01	Día del Trabajo	t
7	\N	2026-06-04	Corpus Christi	t
8	\N	2026-06-21	Año Nuevo Andino Amazónico	t
9	1	2026-07-16	Aniversario de La Paz	f
10	\N	2026-08-06	Día de la Independencia de Bolivia	t
11	2	2026-09-24	Aniversario de Santa Cruz	f
12	\N	2026-11-02	Día de Todos los Santos	t
13	\N	2026-12-25	Navidad	t
\.


--
-- Data for Name: file_categorias; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.file_categorias (id, nombre, orden) FROM stdin;
1	1. Requisitos de Ley	1
2	2. Documentos Personales y de Filiación	2
3	3. Respaldos Académicos y Profesionales	3
4	4. Documentos Administrativos e Internos	4
5	5. Otros (Módulo de Complementos y Subsidios)	5
\.


--
-- Data for Name: file_documentos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.file_documentos (id, id_expediente, id_requisito, nombre_archivo, ruta_archivo, estado, observacion, subido_por, revisado_por, creado_en) FROM stdin;
1	1	33	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015420_9e844ba1694a4ec1642a39b5.pdf	Confirmado	\N	1	\N	2026-11-12 20:54:21
2	1	34	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015430_f31ddbe80983ebcbdd580788.pdf	Confirmado	\N	1	\N	2026-11-12 20:54:30
3	1	35	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015439_8a3b5f7155f0bb9c13897f31.pdf	Confirmado	\N	1	\N	2026-11-12 20:54:39
4	1	43	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015450_683543459740ad8067d78ae6.pdf	Confirmado	\N	1	\N	2026-11-12 20:54:50
5	1	36	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015458_07ad25aac83323b1853ae752.pdf	Confirmado	\N	1	\N	2026-11-12 20:54:58
6	1	37	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015509_317e0a74e1cf89605bfe3868.pdf	Confirmado	\N	1	\N	2026-11-12 20:55:09
7	1	40	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015523_7ba2d4d808b54ea731ea9fc2.pdf	Confirmado	\N	1	\N	2026-11-12 20:55:23
8	1	55	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015534_747576973f39667b46795015.pdf	Confirmado	\N	1	\N	2026-11-12 20:55:34
9	1	38	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015545_5899aa0eb189c6d6447a36cd.pdf	Confirmado	\N	1	\N	2026-11-12 20:55:45
10	1	41	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015554_1b72505217cd809a0c5d9d56.pdf	Confirmado	\N	1	\N	2026-11-12 20:55:54
11	1	45	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015603_9a59e7862dc766f87afe3a1d.pdf	Confirmado	\N	1	\N	2026-11-12 20:56:03
12	1	47	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015617_61d4f78e18618797649db311.pdf	Confirmado	\N	1	\N	2026-11-12 20:56:17
13	1	39	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015634_141b55b35f1ed65ac359c2cc.pdf	Confirmado	\N	1	\N	2026-11-12 20:56:34
14	1	42	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015644_f490b97dada630ebbb0115f8.pdf	Confirmado	\N	1	\N	2026-11-12 20:56:44
15	1	46	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_015738_50589bf94bbb51ad1e55b3b7.pdf	Confirmado	\N	1	\N	2026-11-12 20:57:38
16	1	44	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_020303_5a1f2774e0709492337ea68b.pdf	Confirmado	\N	1	\N	2026-11-12 21:03:03
17	1	48	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_020313_95f2df554d411c359a2dc4c0.pdf	Confirmado	\N	1	\N	2026-11-12 21:03:13
18	1	53	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_020323_ffccab9338687478c6c6d2fe.pdf	Confirmado	\N	1	\N	2026-11-12 21:03:23
19	1	49	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_020403_59407730e5a5a57fe374c59b.pdf	Confirmado	\N	1	\N	2026-11-12 21:04:03
20	1	50	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_020411_fc1a5f1cd034344f96bb02fd.pdf	Confirmado	\N	1	\N	2026-11-12 21:04:11
21	1	51	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_020420_fb8ed495eff6a6f9073e889a.pdf	Confirmado	\N	1	\N	2026-11-12 21:04:20
22	1	52	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_020430_baeefd41278f3f78a017e084.pdf	Confirmado	\N	1	\N	2026-11-12 21:04:30
23	1	54	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261113_020439_c124b39e9043d0c210044655.pdf	Confirmado	\N	1	\N	2026-11-12 21:04:39
25	2	63	DOCUMENTO DE PRUEBA (1).pdf	archivos/files/DOCUMENTO_DE_PRUEBA__1_20261116_135130_c37778281148d46b5b5cd9a3.pdf	Confirmado	\N	1025	\N	2026-11-16 08:51:30
26	2	65	DOCUMENTO DE PRUEBA (1).pdf	archivos/files/DOCUMENTO_DE_PRUEBA__1_20261116_135152_961e9c5554e757fb8a1efe24.pdf	Confirmado	\N	1025	\N	2026-11-16 08:51:52
27	2	63	DOCUMENTO DE PRUEBA (1).pdf	archivos/files/DOCUMENTO_DE_PRUEBA__1_20261116_135218_935c705287390d4ef5c37c8b.pdf	Confirmado	\N	1025	\N	2026-11-16 08:52:18
28	3	27	DOCUMENTO DE PRUEBA (1).pdf	archivos/files/DOCUMENTO_DE_PRUEBA__1_20261117_164709_cd3a528b9b34549ea74d0a2e.pdf	Confirmado	\N	1026	\N	2026-11-17 11:47:09
29	5	9	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261119_182645_b5c4f105a927a9de7b170d3c.pdf	Confirmado	\N	1	\N	2026-11-19 13:26:45
30	6	75	DOCUMENTO DE PRUEBA (1).pdf	archivos/files/DOCUMENTO_DE_PRUEBA__1_20261120_161207_941b32251ed651af77e2ce2a.pdf	Confirmado	\N	1	\N	2026-11-20 11:12:07
31	6	13	DOCUMENTO DE PRUEBA (1).pdf	archivos/files/DOCUMENTO_DE_PRUEBA__1_20261120_162747_d5af149a4f8fe065e2218ded.pdf	Confirmado	\N	1	\N	2026-11-20 11:27:47
32	6	10	DOCUMENTO DE PRUEBA (1).pdf	archivos/files/DOCUMENTO_DE_PRUEBA__1_20261120_162800_54b291cafcd7ca4a6f133ee7.pdf	Confirmado	\N	1	\N	2026-11-20 11:28:00
33	6	15	DOCUMENTO DE PRUEBA (1).pdf	archivos/files/DOCUMENTO_DE_PRUEBA__1_20261120_162831_0f5b1f55b772fa1b95b0199b.pdf	Confirmado	\N	1	\N	2026-11-20 11:28:31
34	6	16	DOCUMENTO DE PRUEBA.pdf	archivos/files/DOCUMENTO_DE_PRUEBA_20261120_162849_f52ac053186a5a9294fe67d0.pdf	Confirmado	\N	1	\N	2026-11-20 11:28:49
35	6	13	DOCUMENTO DE PRUEBA.pdf	uploads/file/file_1796216967742_yq6qyv.pdf	Aprobado	\N	1	1	2026-12-02 13:09:27.747
36	1	33	Contrato_de_Trabajo_1796392007221.pdf	uploads/file/file_1796392007259_7pc6v3.pdf	Aprobado	\N	1	1	2026-12-04 13:46:47.272
\.


--
-- Data for Name: file_modalidades; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.file_modalidades (id, codigo, nombre, id_tipo_contrato) FROM stdin;
1	ITEM	Personal por ÍTEM	1
3	CONSULTOR	Consultores	3
2	LABORAL	Laborales	2
\.


--
-- Data for Name: file_requisitos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.file_requisitos (id, id_modalidad, id_categoria, nombre, descripcion, orden, obligatorio, activo) FROM stdin;
9	1	1	Certificado de Ley N° 1178	Curso CGE o EGPP	2	t	t
10	1	1	Certificado de Responsabilidad por la Función Pública	\N	3	t	t
11	1	1	Certificado de Idioma Originario	Certificado de Idioma Nativo — Avalado por el IPELC	5	t	t
12	1	1	Declaración Jurada de No Doble Percepción	\N	6	t	t
13	1	1	Declaración Jurada de Bienes y Rentas - CGE	\N	9	t	t
14	1	1	Declaración Jurada de Incompatibilidad	\N	7	t	t
15	1	1	Certificado del CENVI	Certificado de No Violencia (CENVI) — Requerimiento de actualización anual	10	t	t
16	1	1	Certificado del REJAP	Certificado de Antecedentes Penales (REJAP) — Requerimiento de actualización anual	11	t	t
17	1	2	Cédula de Identidad	\N	1	t	t
18	1	2	Certificado de Nacimiento	\N	2	t	t
19	1	2	Libreta de Servicio Militar (Varones)	\N	3	f	t
20	1	2	Certificado del Padrón Electoral	\N	4	t	f
21	1	3	Curriculum Vitae – Formato de la Caja de Salud	\N	1	f	t
22	1	3	Título en Provisión Nacional	\N	2	f	t
23	1	3	Diploma Académico	\N	3	f	t
24	1	3	Matrícula / Carnet de Colegio Profesional	\N	4	f	t
25	1	3	Certificados de Cursos, Postgrados y Seminarios	\N	5	f	t
26	1	3	Certificados de Trabajo y Experiencia Laboral	\N	6	t	t
27	1	4	Memorándums (Designación, Transferencias, Sanciones, etc.)	\N	1	t	t
28	1	4	Formulario / Registro SIGEP	\N	2	t	t
29	1	4	Examen Médico Preocupacional	\N	3	t	t
30	1	5	Certificado de Nacimiento de Hijas/os / Dependientes	\N	1	f	t
33	2	1	Contrato de Trabajo	\N	1	t	t
34	2	1	Condiciones de Trabajo	\N	2	t	t
35	2	1	Certificado de Capacitación Ley N° 1178	Curso CGE o EGPP	4	t	t
36	2	1	Certificado de Responsabilidad por la Función Pública	\N	5	t	t
37	2	1	Certificado de Idioma Originario	Certificado de Idioma Nativo — Avalado por el IPELC	7	t	t
43	2	2	Cédula de Identidad	\N	1	t	t
44	2	2	Certificado de Nacimiento	\N	2	t	t
45	2	2	Libreta de Servicio Militar (Varones)	\N	3	t	t
46	2	2	Certificado del Padrón Electoral	\N	4	t	f
47	2	3	Curriculum Vitae – Formato de la Caja de Salud	\N	1	f	t
48	2	3	Título en Provisión Nacional	\N	2	f	t
49	2	3	Diploma Académico	\N	3	f	t
50	2	3	Matrícula / Carnet de Colegio Profesional	\N	4	f	t
51	2	3	Certificados de Cursos, Postgrados y Seminarios	\N	5	f	t
52	2	3	Certificados de Trabajo y Experiencia Laboral	\N	6	t	t
53	2	3	Contratos Laborales Previos / Respaldos de Contratación	\N	7	t	t
54	2	5	Certificado de Nacimiento de Hijas/os / Dependientes	\N	1	t	t
55	2	5	Documentos Varios / Documentación Complementaria	\N	2	f	t
56	3	3	Curriculum Vitae	CV general	1	f	t
57	3	4	Certificado POA	Certificación POA	2	t	t
58	3	4	Solicitud de Contrataciones	Nota de solicitud	3	t	t
59	3	4	Formulario Requerimiento	Formulario oficial	4	t	t
60	3	4	Términos de Referencia	TDR institucional	5	t	t
61	3	3	CV Formato Caja	Formato CSCyRA	6	f	t
62	3	3	Respaldo del CV	Títulos y certificados	7	f	t
63	3	1	Certificado de Idiomas	Certificado de Idioma Nativo — Avalado por el IPELC	8	t	t
64	3	1	Certificado Ley 1178	CENCAP / EGPP	9	t	t
65	3	1	Certificado REJAP	Certificado de Antecedentes Penales (REJAP) — Requerimiento de actualización anual	10	t	t
66	3	2	Libreta Militar	Varones	11	t	t
67	3	2	Cédula Identidad	C.I. vigente	12	t	t
68	3	2	Padrón Electoral	Certificado OEP	13	t	t
69	3	1	CUA / NUA	Gestora Pública	14	t	t
70	3	4	Cuenta Banco Unión	Registro beneficiario	15	t	t
71	3	1	Declaración Jurada	No incompatibilidad	16	t	t
72	3	1	NIT	Identificación Tributaria	17	t	t
73	3	1	Registro RUPE	Proveedores del Estado	18	t	t
74	1	1	Declaración Jurada de Veracidad	\N	8	t	t
75	1	1	Políticas Públicas	\N	1	t	t
76	1	1	Certificado en Prevención de Violencia (CGE o EGPP)	Curso CGE o EGPP	11	t	f
80	3	1	Certificado de No Violencia (CENVI)	Requerimiento de actualización anual	19	t	t
81	3	1	Declaración Jurada de Veracidad	\N	20	t	t
82	3	1	Declaración Jurada de Incompatibilidad	\N	21	t	t
83	3	1	Declaración Jurada de No Doble Percepción	\N	22	t	t
84	3	1	Certificado del curso de Políticas Públicas (CGE o EGPP)	Curso CGE o EGPP	23	t	t
85	3	1	Certificado de Responsabilidad por la Función Pública	\N	24	t	t
86	3	1	Certificado en Prevención de Violencia (CGE o EGPP)	Curso CGE o EGPP	25	t	t
88	3	1	Declaración Jurada de Bienes y Rentas (Al Iniciar Contrato)	Al iniciar el contrato	26	t	f
89	3	1	Declaración Jurada de Bienes y Rentas (Al Terminar Contrato)	Al concluir el contrato	27	t	f
78	2	1	Políticas Públicas	Curso CGE o EGPP	3	t	t
79	2	1	Prevención de la Violencia	Curso CGE o EGPP	6	t	t
38	2	1	Declaración Jurada de Bienes y Rentas - CGE	\N	8	t	t
87	2	1	Declaración Jurada de Bienes y Rentas (Al Terminar Contrato)	Al concluir el contrato	9	t	f
39	2	1	Declaración Jurada de Incompatibilidad	\N	9	t	t
40	2	1	Declaración Jurada de No Doble Percepción	\N	10	t	t
77	2	1	Declaración Jurada de Veracidad	\N	11	t	t
41	2	1	Certificado del CENVI	Certificado de No Violencia (CENVI) — Requerimiento de actualización anual	12	t	t
42	2	1	Certificado del REJAP	Certificado de Antecedentes Penales (REJAP) — Requerimiento de actualización anual	13	t	t
90	1	1	Certificado de Prevención de la Violencia	\N	4	t	t
31	1	5	Boletas de Vacaciones y Permisos	\N	2	f	f
32	1	5	Documentos Varios / Documentación Complementaria	\N	3	f	f
\.


--
-- Data for Name: historial_modalidades; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.historial_modalidades (id, id_empleado, modalidad_anterior, modalidad_nueva, motivo, id_usuario, creado_en) FROM stdin;
1	2	CONSULTOR	ITEM	Cambio de modalidad	1	2026-11-17 09:19:42
\.


--
-- Data for Name: horarios_referencia; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.horarios_referencia (id, id_regional, nombre, hora_entrada, hora_salida, tolerancia_minutos, activo) FROM stdin;
1	1	Jornada estándar	08:00:00	17:00:00	10	t
\.


--
-- Data for Name: movimientos_personal; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.movimientos_personal (id, id_empleado, tipo_movimiento, id_regional_origen, regional_origen_nombre, id_regional_destino, regional_destino_nombre, fecha_efectiva, nro_memorandum, motivo, nuevo_cargo, id_usuario_registro, creado_en, nueva_unidad) FROM stdin;
1	6	TRASLADO_REGIONAL	1	La Paz	13	Policonsultorio	2026-11-22	\N	\N	DOCTOR	1	2026-11-22 10:29:53	\N
\.


--
-- Data for Name: regionales; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.regionales (id, codigo, nombre, activo, creado_en, actualizado_en) FROM stdin;
1	LA_PAZ	Regional La Paz	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.598
2	SANTA_CRUZ	Regional Santa Cruz	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.626
3	COCHABAMBA	Regional Cochabamba	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.628
4	ORURO	Regional Oruro	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.631
5	POTOSI	Regional Potosí	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.633
6	CHUQUISACA	Regional Sucre	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.635
7	TARIJA	Regional Tarija	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.638
8	BENI	Regional Trinidad	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.641
9	PANDO	Regional Cobija	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.643
10	OFICINA_NACIONAL	Oficina Nacional	t	2026-12-02 00:39:37.375	2026-12-14 14:51:29.646
20	TUPIZA	Regional Tupiza	t	2026-12-04 09:37:49.311	2026-12-14 14:51:29.648
21	BENI_RIBERALTA	Regional Riberalta	t	2026-12-04 09:37:49.311	2026-12-14 14:51:29.65
23	TARIJA_YACUIBA	Sub Regional Yacuiba	t	2026-12-04 09:37:49.311	2026-12-14 14:51:29.652
37	HOSPITAL_LA_PAZ	Hospital La Paz	t	2026-12-14 14:51:29.655	2026-12-14 14:51:29.655
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.roles (id, nombre, descripcion) FROM stdin;
1	Administrador	Acceso total: gestión de usuarios/roles, configuración y todos los módulos
2	Recursos Humanos	Gestión de personal, contratos, adendas, vacaciones y bajas; portal personal propio
3	Supervisor	Ve a su equipo y aprueba o rechaza sus solicitudes de vacaciones y permisos
4	Empleado	Autoservicio: consulta su información y solicita vacaciones o permisos
7	Super Administrador	Acceso global a las 11 regionales con control total del sistema
8	Supervisor de Consultoría	Revisa, observa y aprueba digitalmente informes de consultoría
\.


--
-- Data for Name: saldos_vacaciones; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.saldos_vacaciones (id, id_empleado, anio, dias_asignados, dias_usados, dias_anulados, estado_gestion, actualizado_en) FROM stdin;
1	1	2026	0.0	0.0	0.0	Vigente	2026-12-02 00:39:37.435
2	2	2026	0.0	0.0	0.0	Vigente	2026-12-02 00:39:37.435
3	3	2026	0.0	0.0	0.0	Vigente	2026-12-02 00:39:37.435
6	6	2026	0.0	0.0	0.0	Sin derecho (< 1 año)	2026-12-02 00:39:37.435
7	7	2026	0.0	0.0	0.0	Sin derecho (< 1 año)	2026-12-02 00:39:37.435
8	8	2026	20.0	0.0	0.0	Vigente	2026-12-02 00:39:37.435
9	8	2024	20.0	0.0	20.0	Anulada (> 2 años)	2026-12-02 00:39:37.435
10	8	2025	20.0	0.0	0.0	Vigente	2026-12-02 00:39:37.435
\.


--
-- Data for Name: sanciones_disciplinarias; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.sanciones_disciplinarias (id, id_empleado, id_regional, tipo, articulo_ref, dias_sancion, nro_memorandum, motivo, fecha_sancion, registrado_por, creado_en) FROM stdin;
\.


--
-- Data for Name: suplencias; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.suplencias (id, id_empleado, id_regional, empleado_suplido, cargo_suplido, motivo_ausencia, diferencia_salarial, fecha_inicio, fecha_fin, nro_memorandum, estado, registrado_por, creado_en) FROM stdin;
\.


--
-- Data for Name: tipos_contrato; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.tipos_contrato (id, nombre, descripcion) FROM stdin;
1	ITEM	PERSONAL POR ÍTEM
2	LABORAL	LABORAL
3	CONSULTOR	CONSULTORÍA EN LÍNEA
\.


--
-- Data for Name: tipos_documento; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.tipos_documento (id, nombre, descripcion) FROM stdin;
1	Cédula de identidad	Cédula de identidad
2	Currículum vitae	Currículum vitae
3	Certificado de antecedentes	Certificado de antecedentes
4	Título académico	Título académico
5	Otro	Otro
\.


--
-- Data for Name: tipos_permiso; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.tipos_permiso (id, nombre, requiere_respaldo, descuenta_vacacion, activo) FROM stdin;
1	Vacación Anual	f	t	t
2	Baja Médica (Incapacidad Temporal)	t	f	t
3	Permiso por Fallecimiento (Duelo)	t	f	t
4	Permiso por Matrimonio	t	f	t
5	Permiso por Paternidad / Maternidad	t	f	t
6	Permiso Particular / Otros	f	f	t
\.


--
-- Data for Name: usuarios; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.usuarios (id, nombre_usuario, password_hash, nombre_completo, id_rol, id_empleado, id_regional, activo, debe_cambiar_password, acceso_total, creado_en) FROM stdin;
1	adminLaPaz	$2y$10$/.2s/CVW3JO7gdMCKCL1VOId8uLT392S2dMXedCL3hwjUiV120RBG	Administrador Principal	1	\N	1	t	f	t	2026-09-07 11:52:07
1026	rosalia.huayhua	$2y$10$/e0RzYb5aGby5GieSXMtg.y4/Y4e7VPXZghetmcFCdlSwUqMgTdRi	ROSALIA FARIVEL HUAYHUA MAMANI	4	3	1	f	f	f	2026-11-13 10:17:04
1027	ignacio	$2y$10$s9jVOwx2CPoSWqQvKhlD5.s5NE2KJet5HED85IwEK50gcK4APERUa	ignacio	3	\N	1	t	f	f	2026-11-14 19:25:54
1029	ronal.garcia	$2y$10$7mVtLALyqWpM5IAzC5fioudih5d3Lhf8BC4Y8j8MxZSPKus6q3iji	RONAL GARCIA	4	6	10	f	f	f	2026-11-15 20:30:20
1031	gabriel.clavijo	$2y$10$vrZmoj.9Ra6YdeSIXVJTg.CM7hIIyc3nJTtLa21LBLQyf2ojt837K	GABRIEL LIBER CLAVIJO FLORES	4	7	1	t	t	f	2026-11-19 10:55:38
1101	admin.santacruz	$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS	Administrador Regional	1	\N	2	t	f	t	2026-12-02 00:39:37.416
1102	superadmin.santacruz	$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO	Super Administrador Nacional	7	\N	2	t	f	t	2026-12-02 00:39:37.416
1103	admin.cochabamba	$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS	Administrador Regional	1	\N	3	t	f	t	2026-12-02 00:39:37.416
1104	superadmin.cochabamba	$2y$10$DGnAcy47dbi5sSbEJ8.cReYaM2QUsTlJSaRTktJxw847EUNUCIgYi	Super Administrador Nacional	7	\N	3	t	f	t	2026-12-02 00:39:37.416
1105	admin.oruro	$2y$10$KQLVYba9ZAhjQXoUXfWfjuVS53ZLVir0LU2uurs2DgXG33sJoJjAe	Administrador Regional	1	\N	4	t	f	t	2026-12-02 00:39:37.416
1106	superadmin.oruro	$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO	Super Administrador Nacional	7	\N	4	t	f	t	2026-12-02 00:39:37.416
1107	admin.potosi	$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS	Administrador Regional	1	\N	5	t	f	t	2026-12-02 00:39:37.416
1108	superadmin.potosi	$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO	Super Administrador Nacional	7	\N	5	t	f	t	2026-12-02 00:39:37.416
1109	admin.chuquisaca	$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS	Administrador Regional	1	\N	6	t	f	t	2026-12-02 00:39:37.416
1110	superadmin.chuquisaca	$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO	Super Administrador Nacional	7	\N	6	t	f	t	2026-12-02 00:39:37.416
1111	admin.tarija	$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS	Administrador Regional	1	\N	7	t	f	t	2026-12-02 00:39:37.416
1112	superadmin.tarija	$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO	Super Administrador Nacional	7	\N	7	t	f	t	2026-12-02 00:39:37.416
1113	admin.beni	$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS	Administrador Regional	1	\N	8	t	f	t	2026-12-02 00:39:37.416
1114	superadmin.beni	$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO	Super Administrador Nacional	7	\N	8	t	f	t	2026-12-02 00:39:37.416
1115	admin.pando	$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS	Administrador Regional	1	\N	9	t	f	t	2026-12-02 00:39:37.416
1116	superadmin.pando	$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO	Super Administrador Nacional	7	\N	9	t	f	t	2026-12-02 00:39:37.416
1117	admin.nacional	$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS	Administrador Regional	1	\N	10	t	f	t	2026-12-02 00:39:37.416
1118	superadmin.nacional	$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO	Super Administrador Nacional	7	\N	10	t	f	t	2026-12-02 00:39:37.416
1032	abad.guitirrez	$2b$10$zVriy6t0AjszkXXCk8GMBOQu39tOyJm/I5fBxE2NXh9QSteTujx9C	ABAD GUITIRREZ	4	8	1	t	t	f	2026-11-19 13:50:37
1024	vladimir.quisbert	$2b$10$zVriy6t0AjszkXXCk8GMBOQu39tOyJm/I5fBxE2NXh9QSteTujx9C	VLADIMIR LEONARDO QUISBERT RIOS	4	1	1	t	t	f	2026-11-12 20:49:39
1025	luis.cuno	$2b$10$dO6NXe.mqQyQS.T.8xC/yuNa7FgtBNDT4jHQCoPd14jpePmbHP5du	LUIS CUNO	4	2	1	t	f	f	2026-11-13 09:25:20
1030	gestor	$2b$10$F5f8xvMJDYbjb2.2y4IOO.GHcCfi/aNxvAWPsmXdGhJxSIPVCCsMG	Gestor Nacional	3	\N	1	t	f	t	2026-11-18 13:02:24
\.


--
-- Data for Name: vacaciones; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.vacaciones (id, id_empleado, id_regional, id_tipo_permiso, tipo_solicitud, fecha_inicio, fecha_fin, dias_solicitados, motivo, ruta_archivo, estado, aprobado_por, observacion, creado_en) FROM stdin;
6	8	1	1	licencia	2026-11-23	2026-11-25	3.0	Prueba de licencia con respaldo PDF adjunto	archivos/vacaciones/prueba_licencia_af04_20261120_161202.pdf	pendiente	\N	\N	2026-11-20 11:12:02
7	8	1	1	vacacion	2026-12-01	2026-12-10	8.0	Prueba de vacacion anual con respaldo PDF adjunto	archivos/vacaciones/prueba_vacacion_dpn02_20261120_161202.pdf	pendiente	\N	\N	2026-11-20 11:12:02
\.


--
-- Data for Name: vacaciones_movimientos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.vacaciones_movimientos (id, id_empleado, tipo_movimiento, dias, saldo_anterior, saldo_nuevo, motivo, id_usuario, fecha_movimiento) FROM stdin;
1	1	ASIGNACION	10.0	0.0	10.0	LABORAL	1	2026-11-12 20:49:39
2	2	ASIGNACION	0.0	0.0	0.0	Asignación de días de vacaciones	1	2026-11-13 09:25:20
3	3	ASIGNACION	10.0	0.0	10.0	ITEM	1	2026-11-13 10:17:04
4	6	ASIGNACION	10.0	0.0	10.0	Asignación de días de vacaciones	1	2026-11-15 20:30:20
5	7	ASIGNACION	0.0	0.0	0.0	CÁLCULO AUTOMÁTICO POR ESCALA DE VACACIONES (0 AÑO(S) DE ANTIGÜEDAD: Menos de 1 año)	1	2026-11-19 10:55:37
6	8	ASIGNACION	30.0	0.0	30.0	CÁLCULO AUTOMÁTICO POR ESCALA DE VACACIONES (18 AÑO(S) DE ANTIGÜEDAD: Más de 10 años)	1	2026-11-19 13:50:37
\.


--
-- Name: adendas_contrato_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.adendas_contrato_id_seq', 1, true);


--
-- Name: asistencia_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.asistencia_id_seq', 1, true);


--
-- Name: auditoria_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.auditoria_id_seq', 45, true);


--
-- Name: bajas_medicas_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.bajas_medicas_id_seq', 2, true);


--
-- Name: bienes_rentas_cumpleanos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.bienes_rentas_cumpleanos_id_seq', 6, true);


--
-- Name: configuracion_asistencia_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.configuracion_asistencia_id_seq', 5, true);


--
-- Name: contratos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.contratos_id_seq', 8, true);


--
-- Name: documentos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.documentos_id_seq', 1, true);


--
-- Name: empleados_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.empleados_id_seq', 8, true);


--
-- Name: expedientes_contratacion_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.expedientes_contratacion_id_seq', 6, true);


--
-- Name: feriados_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.feriados_id_seq', 13, true);


--
-- Name: file_categorias_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.file_categorias_id_seq', 5, true);


--
-- Name: file_documentos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.file_documentos_id_seq', 36, true);


--
-- Name: file_modalidades_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.file_modalidades_id_seq', 3, true);


--
-- Name: file_requisitos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.file_requisitos_id_seq', 90, true);


--
-- Name: historial_modalidades_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.historial_modalidades_id_seq', 1, true);


--
-- Name: horarios_referencia_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.horarios_referencia_id_seq', 1, true);


--
-- Name: movimientos_personal_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.movimientos_personal_id_seq', 1, true);


--
-- Name: regionales_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.regionales_id_seq', 37, true);


--
-- Name: roles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.roles_id_seq', 8, true);


--
-- Name: saldos_vacaciones_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.saldos_vacaciones_id_seq', 10, true);


--
-- Name: sanciones_disciplinarias_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.sanciones_disciplinarias_id_seq', 1, false);


--
-- Name: suplencias_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.suplencias_id_seq', 1, false);


--
-- Name: tipos_contrato_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.tipos_contrato_id_seq', 3, true);


--
-- Name: tipos_documento_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.tipos_documento_id_seq', 5, true);


--
-- Name: tipos_permiso_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.tipos_permiso_id_seq', 6, true);


--
-- Name: usuarios_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.usuarios_id_seq', 1126, true);


--
-- Name: vacaciones_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.vacaciones_id_seq', 7, true);


--
-- Name: vacaciones_movimientos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.vacaciones_movimientos_id_seq', 6, true);


--
-- Name: adendas_contrato adendas_contrato_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adendas_contrato
    ADD CONSTRAINT adendas_contrato_pkey PRIMARY KEY (id);


--
-- Name: asistencia asistencia_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asistencia
    ADD CONSTRAINT asistencia_pkey PRIMARY KEY (id);


--
-- Name: auditoria auditoria_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria
    ADD CONSTRAINT auditoria_pkey PRIMARY KEY (id);


--
-- Name: bajas_medicas bajas_medicas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bajas_medicas
    ADD CONSTRAINT bajas_medicas_pkey PRIMARY KEY (id);


--
-- Name: bienes_rentas_cumpleanos bienes_rentas_cumpleanos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bienes_rentas_cumpleanos
    ADD CONSTRAINT bienes_rentas_cumpleanos_pkey PRIMARY KEY (id);


--
-- Name: configuracion_asistencia configuracion_asistencia_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.configuracion_asistencia
    ADD CONSTRAINT configuracion_asistencia_pkey PRIMARY KEY (id);


--
-- Name: contratos contratos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contratos
    ADD CONSTRAINT contratos_pkey PRIMARY KEY (id);


--
-- Name: documentos documentos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documentos
    ADD CONSTRAINT documentos_pkey PRIMARY KEY (id);


--
-- Name: empleados empleados_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.empleados
    ADD CONSTRAINT empleados_pkey PRIMARY KEY (id);


--
-- Name: expedientes_contratacion expedientes_contratacion_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expedientes_contratacion
    ADD CONSTRAINT expedientes_contratacion_pkey PRIMARY KEY (id);


--
-- Name: feriados feriados_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feriados
    ADD CONSTRAINT feriados_pkey PRIMARY KEY (id);


--
-- Name: file_categorias file_categorias_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_categorias
    ADD CONSTRAINT file_categorias_pkey PRIMARY KEY (id);


--
-- Name: file_documentos file_documentos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_documentos
    ADD CONSTRAINT file_documentos_pkey PRIMARY KEY (id);


--
-- Name: file_modalidades file_modalidades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_modalidades
    ADD CONSTRAINT file_modalidades_pkey PRIMARY KEY (id);


--
-- Name: file_requisitos file_requisitos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_requisitos
    ADD CONSTRAINT file_requisitos_pkey PRIMARY KEY (id);


--
-- Name: historial_modalidades historial_modalidades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_modalidades
    ADD CONSTRAINT historial_modalidades_pkey PRIMARY KEY (id);


--
-- Name: horarios_referencia horarios_referencia_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.horarios_referencia
    ADD CONSTRAINT horarios_referencia_pkey PRIMARY KEY (id);


--
-- Name: movimientos_personal movimientos_personal_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movimientos_personal
    ADD CONSTRAINT movimientos_personal_pkey PRIMARY KEY (id);


--
-- Name: regionales regionales_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regionales
    ADD CONSTRAINT regionales_pkey PRIMARY KEY (id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: saldos_vacaciones saldos_vacaciones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saldos_vacaciones
    ADD CONSTRAINT saldos_vacaciones_pkey PRIMARY KEY (id);


--
-- Name: sanciones_disciplinarias sanciones_disciplinarias_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sanciones_disciplinarias
    ADD CONSTRAINT sanciones_disciplinarias_pkey PRIMARY KEY (id);


--
-- Name: suplencias suplencias_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suplencias
    ADD CONSTRAINT suplencias_pkey PRIMARY KEY (id);


--
-- Name: tipos_contrato tipos_contrato_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipos_contrato
    ADD CONSTRAINT tipos_contrato_pkey PRIMARY KEY (id);


--
-- Name: tipos_documento tipos_documento_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipos_documento
    ADD CONSTRAINT tipos_documento_pkey PRIMARY KEY (id);


--
-- Name: tipos_permiso tipos_permiso_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipos_permiso
    ADD CONSTRAINT tipos_permiso_pkey PRIMARY KEY (id);


--
-- Name: usuarios usuarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_pkey PRIMARY KEY (id);


--
-- Name: vacaciones_movimientos vacaciones_movimientos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones_movimientos
    ADD CONSTRAINT vacaciones_movimientos_pkey PRIMARY KEY (id);


--
-- Name: vacaciones vacaciones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones
    ADD CONSTRAINT vacaciones_pkey PRIMARY KEY (id);


--
-- Name: configuracion_asistencia_id_regional_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX configuracion_asistencia_id_regional_key ON public.configuracion_asistencia USING btree (id_regional);


--
-- Name: empleados_ci_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX empleados_ci_idx ON public.empleados USING btree (ci);


--
-- Name: empleados_id_regional_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX empleados_id_regional_idx ON public.empleados USING btree (id_regional);


--
-- Name: file_categorias_nombre_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX file_categorias_nombre_key ON public.file_categorias USING btree (nombre);


--
-- Name: file_modalidades_codigo_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX file_modalidades_codigo_key ON public.file_modalidades USING btree (codigo);


--
-- Name: regionales_codigo_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX regionales_codigo_key ON public.regionales USING btree (codigo);


--
-- Name: roles_nombre_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX roles_nombre_key ON public.roles USING btree (nombre);


--
-- Name: saldos_vacaciones_id_empleado_anio_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX saldos_vacaciones_id_empleado_anio_key ON public.saldos_vacaciones USING btree (id_empleado, anio);


--
-- Name: tipos_contrato_nombre_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tipos_contrato_nombre_key ON public.tipos_contrato USING btree (nombre);


--
-- Name: tipos_documento_nombre_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tipos_documento_nombre_key ON public.tipos_documento USING btree (nombre);


--
-- Name: tipos_permiso_nombre_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tipos_permiso_nombre_key ON public.tipos_permiso USING btree (nombre);


--
-- Name: usuarios_nombre_usuario_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX usuarios_nombre_usuario_key ON public.usuarios USING btree (nombre_usuario);


--
-- Name: adendas_contrato adendas_contrato_id_contrato_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adendas_contrato
    ADD CONSTRAINT adendas_contrato_id_contrato_fkey FOREIGN KEY (id_contrato) REFERENCES public.contratos(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: adendas_contrato adendas_contrato_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adendas_contrato
    ADD CONSTRAINT adendas_contrato_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: adendas_contrato adendas_contrato_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adendas_contrato
    ADD CONSTRAINT adendas_contrato_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: asistencia asistencia_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asistencia
    ADD CONSTRAINT asistencia_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: asistencia asistencia_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asistencia
    ADD CONSTRAINT asistencia_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: auditoria auditoria_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria
    ADD CONSTRAINT auditoria_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: auditoria auditoria_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria
    ADD CONSTRAINT auditoria_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: bajas_medicas bajas_medicas_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bajas_medicas
    ADD CONSTRAINT bajas_medicas_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: bajas_medicas bajas_medicas_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bajas_medicas
    ADD CONSTRAINT bajas_medicas_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: bienes_rentas_cumpleanos bienes_rentas_cumpleanos_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bienes_rentas_cumpleanos
    ADD CONSTRAINT bienes_rentas_cumpleanos_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: bienes_rentas_cumpleanos bienes_rentas_cumpleanos_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bienes_rentas_cumpleanos
    ADD CONSTRAINT bienes_rentas_cumpleanos_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: configuracion_asistencia configuracion_asistencia_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.configuracion_asistencia
    ADD CONSTRAINT configuracion_asistencia_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: contratos contratos_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contratos
    ADD CONSTRAINT contratos_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: contratos contratos_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contratos
    ADD CONSTRAINT contratos_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: documentos documentos_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documentos
    ADD CONSTRAINT documentos_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: documentos documentos_id_tipo_documento_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documentos
    ADD CONSTRAINT documentos_id_tipo_documento_fkey FOREIGN KEY (id_tipo_documento) REFERENCES public.tipos_documento(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: empleados empleados_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.empleados
    ADD CONSTRAINT empleados_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: empleados empleados_id_tipo_contrato_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.empleados
    ADD CONSTRAINT empleados_id_tipo_contrato_fkey FOREIGN KEY (id_tipo_contrato) REFERENCES public.tipos_contrato(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: expedientes_contratacion expedientes_contratacion_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expedientes_contratacion
    ADD CONSTRAINT expedientes_contratacion_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: expedientes_contratacion expedientes_contratacion_id_modalidad_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expedientes_contratacion
    ADD CONSTRAINT expedientes_contratacion_id_modalidad_fkey FOREIGN KEY (id_modalidad) REFERENCES public.file_modalidades(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: expedientes_contratacion expedientes_contratacion_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.expedientes_contratacion
    ADD CONSTRAINT expedientes_contratacion_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: feriados feriados_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feriados
    ADD CONSTRAINT feriados_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: file_documentos file_documentos_id_expediente_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_documentos
    ADD CONSTRAINT file_documentos_id_expediente_fkey FOREIGN KEY (id_expediente) REFERENCES public.expedientes_contratacion(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: file_documentos file_documentos_id_requisito_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_documentos
    ADD CONSTRAINT file_documentos_id_requisito_fkey FOREIGN KEY (id_requisito) REFERENCES public.file_requisitos(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: file_modalidades file_modalidades_id_tipo_contrato_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_modalidades
    ADD CONSTRAINT file_modalidades_id_tipo_contrato_fkey FOREIGN KEY (id_tipo_contrato) REFERENCES public.tipos_contrato(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: file_requisitos file_requisitos_id_categoria_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_requisitos
    ADD CONSTRAINT file_requisitos_id_categoria_fkey FOREIGN KEY (id_categoria) REFERENCES public.file_categorias(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: file_requisitos file_requisitos_id_modalidad_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.file_requisitos
    ADD CONSTRAINT file_requisitos_id_modalidad_fkey FOREIGN KEY (id_modalidad) REFERENCES public.file_modalidades(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: historial_modalidades historial_modalidades_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_modalidades
    ADD CONSTRAINT historial_modalidades_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: horarios_referencia horarios_referencia_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.horarios_referencia
    ADD CONSTRAINT horarios_referencia_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: movimientos_personal movimientos_personal_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movimientos_personal
    ADD CONSTRAINT movimientos_personal_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: saldos_vacaciones saldos_vacaciones_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saldos_vacaciones
    ADD CONSTRAINT saldos_vacaciones_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sanciones_disciplinarias sanciones_disciplinarias_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sanciones_disciplinarias
    ADD CONSTRAINT sanciones_disciplinarias_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: suplencias suplencias_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suplencias
    ADD CONSTRAINT suplencias_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: usuarios usuarios_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: usuarios usuarios_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: usuarios usuarios_id_rol_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_id_rol_fkey FOREIGN KEY (id_rol) REFERENCES public.roles(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: vacaciones vacaciones_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones
    ADD CONSTRAINT vacaciones_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vacaciones vacaciones_id_regional_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones
    ADD CONSTRAINT vacaciones_id_regional_fkey FOREIGN KEY (id_regional) REFERENCES public.regionales(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: vacaciones vacaciones_id_tipo_permiso_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones
    ADD CONSTRAINT vacaciones_id_tipo_permiso_fkey FOREIGN KEY (id_tipo_permiso) REFERENCES public.tipos_permiso(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: vacaciones_movimientos vacaciones_movimientos_id_empleado_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones_movimientos
    ADD CONSTRAINT vacaciones_movimientos_id_empleado_fkey FOREIGN KEY (id_empleado) REFERENCES public.empleados(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vacaciones_movimientos vacaciones_movimientos_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vacaciones_movimientos
    ADD CONSTRAINT vacaciones_movimientos_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict RlT3JvhUwewtNDZCjDpfOkUggjJqxvVIVHqrW8SXwFd4lcDov1ub9bEAiwyFsiE

