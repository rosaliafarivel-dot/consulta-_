'use strict';
// Referencias utilizadas por los servicios aunque el esquema legado no declare FK.
const EXTRAS={
  PadronLegado:{coincideConPersonaId:'Persona'},Baja:{afiliacionId:'Afiliacion',relacionId:'RelacionFamiliar'},
  AuditoriaAfiliacion:{documentoRespaldoId:'DocumentoRespaldo'},Interconsulta:{reservaId:'Reserva'},
  ReaccionAdversa:{prescripcionId:'Prescripcion'},PacienteInternado:{camaId:'Cama',observacionId:'PacienteObservacion',triajeId:'Triaje'},
  Inventario:{farmaciaId:'Almacen'},
  MovimientoCensoEnfermeria:{pacienteId:'PacienteInternado'},Triaje:{diagnosticoId:'Diagnostico'},PacienteObservacion:{triajeId:'Triaje'},
  Muestra:{solicitudId:'SolicitudLab'},ResultadoLab:{solicitudId:'SolicitudLab'},ProgramacionImagen:{solicitudId:'SolicitudImagen'},InformeImagen:{solicitudId:'SolicitudImagen'},
  ServicioAmbulancia:{triajeId:'Triaje'},NotaConsulta:{reservaId:'Reserva',diagnosticoId:'Diagnostico'},
  LoteAlmacen:{ingresoDetalleId:'IngresoDetalle'},TransferenciaDetalle:{loteOrigenId:'LoteAlmacen',loteDestinoId:'LoteAlmacen'},
  IinCierreDetalle:{productoId:'IinProducto'},BitacoraAlmacen:{almacenId:'Almacen'},
  PermutaEnfermeria:{personalAId:'Enfermera',personalBId:'Enfermera'},CertificadoIncapacidad:{afiliacionId:'Afiliacion'},
  MovimientoFormulario:{medicoId:'Medico'},DetalleLoteDesvinculacion:{bajaId:'Baja',afiliacionCerradaId:'Afiliacion',afiliacionNuevaId:'Afiliacion',altaUsuarioId:'Usuario'}
};
const LOCALES=new Set(['legadoId','cargoLegadoId','modalidadId','patientId']);
function enlaceUsuarioLocal(modelo,campo){
  return ['PersonalEmpleado','ActivoCustodio'].includes(modelo)&&campo==='usuarioId';
}
function extender(metas){for(const m of metas.values()){
  if(m.referencia)continue;
  const usadas=new Set(m.relaciones.flatMap(r=>r.desde));m.sinAdaptar=[];
  for(const f of m.campos){
    if(usadas.has(f.columna)||m.claves.includes(f.columna)||f.columna===m.columnaSede||enlaceUsuarioLocal(m.modelo,f.campo))continue;
    let destino=EXTRAS[m.modelo]?.[f.campo];
    if(f.campo==='establecimientoId'&&f.tipo==='Int')destino='Establecimiento';
    if(['usuarioId','usuarioRegistroId','subidoPor','solicitadoPor','resueltoPor'].includes(f.campo)&&f.tipo==='Int')destino='Usuario';
    if(destino){const dm=metas.get(destino);if(!dm)throw Error('ADAPTADOR_SIN_MODELO:'+destino);m.relaciones.push({destino,desde:[f.columna],hacia:['id']});}
    else if(/Id$/.test(f.campo)&&!LOCALES.has(f.campo)&&f.campo!=='entidadId'
      &&!(f.campo==='origenId'&&['NotificacionEpidemiologica','ConsentimientoProcedimiento','BitacoraAlmacen'].includes(m.modelo)))m.sinAdaptar.push(f.columna);
  }
}return metas;}
function comprobar(m,fila){for(const col of m.sinAdaptar||[])if(!fila[col].sqlNull){const {parar}=require('./valores');parar('REFERENCIA_LEGADA_REQUIERE_ADAPTADOR');}}
module.exports={extender,comprobar,enlaceUsuarioLocal};
