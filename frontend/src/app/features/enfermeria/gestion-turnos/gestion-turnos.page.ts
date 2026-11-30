import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { GestionTurnosService } from './gestion-turnos.service';
import { ToastService } from '../../../shared/services/toast.service';
import { escaparImpresion, imprimirDocumento } from '../print-document';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const TITULOS: Record<string, { titulo: string; ayuda: string }> = {
  'personal': { titulo: 'Personal de enfermería', ayuda: 'Padrón propio de enfermería, separado del módulo de empleados. Aquí se registran altas, bajas y los puestos de cada servicio.' },
  'rol-mensual': { titulo: 'Rol mensual de turnos', ayuda: 'Genera el rol del mes desde los puestos y los grupos, corrige turnos, publícalo y fírmalo.' },
  'rotaciones': { titulo: 'Rotaciones del personal', ayuda: 'Mueve a una persona a otro servicio o grupo. Cada movimiento queda en el historial.' },
  'permutas': { titulo: 'Permutas de turno', ayuda: 'Dos personas de la misma categoría intercambian turnos del rol. La jefatura aprueba o rechaza cada solicitud.' },
  'novedades': { titulo: 'Novedades del personal', ayuda: 'Bajas, permisos, vacaciones y licencias. Los turnos del rol afectados se marcan como ausentes.' },
  'informes-turnos': { titulo: 'Informes de turnos y rotación', ayuda: 'Cobertura, horas programadas, turnos por persona o servicio, y movimientos del personal.' }
};
const TIPOS_NOVEDAD: Record<string, string> = { baja_medica: 'Baja médica', permiso: 'Permiso', vacacion: 'Vacación', licencia: 'Licencia', otro: 'Otro' };
const TIPOS_MOV: Record<string, string> = { ingreso: 'Ingreso', baja: 'Baja', rotacion: 'Rotación', asignacion: 'Asignación' };

@Component({ standalone: false, selector: 'app-gestion-turnos', templateUrl: './gestion-turnos.page.html', styleUrls: ['./gestion-turnos.page.scss'] })
export class GestionTurnosPage implements OnInit {
  seccion = 'personal';
  titulos = TITULOS;
  tiposNovedad = TIPOS_NOVEDAD;
  tiposMov = TIPOS_MOV;
  categorias = ['Lic.', 'Aux.', 'Inst.'];
  patrones = [{ v: 'grupo', t: 'Por grupo (24 h, ciclo de grupos)' }, { v: 'lun_vie', t: 'Lunes a viernes' }, { v: 'interdiario', t: 'Días alternados' }, { v: 'diario', t: 'Todos los días' }];
  catalogos: any = { servicios: [], grupos: [], tiposTurno: [] };
  cargando = false;
  cargandoPuestos = false;

  // Personal y puestos
  vista: 'personal' | 'puestos' = 'personal';
  personal: any[] = [];
  puestos: any[] = [];
  filtroTexto = '';
  filtroEstado = 'activo';
  filtroGrupoPuesto: number | '' = '';
  formPersonal: any = null;
  formPuesto: any = null;
  asignacion: Record<number, number | ''> = {};
  bajaForm: any = null;

  // Rotaciones y novedades
  rotaciones: any[] = [];
  rotForm: any = this.nuevaRot();
  rotDesde = '';
  rotHasta = '';
  novedades: any[] = [];
  novForm: any = this.nuevaNov();

  // Permutas
  permutas: any[] = [];
  permForm: any = { personalAId: '', fechaA: '', personalBId: '', fechaB: '', motivo: '' };
  respuestaPerm: Record<number, string> = {};

  // Rol mensual
  mesSel = this.mesActual();
  rol: any = null;
  filasRol: any[] = [];
  diasMes: number[] = [];
  turnoSel: any = null;
  reemplazos: any[] = [];
  aprobadoPor = '';

  // Informes
  informeTipo: 'cobertura' | 'horas' | 'turnos' | 'rotacion' = 'cobertura';
  infMes = this.mesActual();
  infDesde = this.fechaLocal(-30);
  infHasta = this.fechaLocal(0);
  infServicio: number | '' = '';
  infGrupo: number | '' = '';
  infLimite = 24;
  informe: any = null;

  constructor(private api: GestionTurnosService, private toast: ToastService, private route: ActivatedRoute) {}

  ngOnInit(): void {
    this.route.data.subscribe(d => { this.seccion = d['seccion'] || 'personal'; this.cargarSeccion(); });
    this.api.catalogos().subscribe({ next: c => { this.catalogos = c; }, error: () => this.toast.error('No se pudieron cargar los servicios y grupos') });
  }

  // ---------- utilidades ----------
  private fechaLocal(offsetDias: number): string { const d = new Date(); d.setDate(d.getDate() + offsetDias); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  private mesActual(): string { return this.fechaLocal(0).slice(0, 7); }
  private nuevaRot(): any { return { personalId: '', puestoDestinoId: '', fecha: this.fechaLocal(0), motivo: '', intercambiar: false }; }
  private nuevaNov(): any { return { personalId: '', tipo: 'permiso', desde: this.fechaLocal(0), hasta: this.fechaLocal(0), observacion: '' }; }
  private error(e: any, porDefecto: string): void { this.toast.error(e?.error?.error?.message || porDefecto); }
  get titulo(): string { return TITULOS[this.seccion]?.titulo || 'Turnos'; }
  get ayuda(): string { return TITULOS[this.seccion]?.ayuda || ''; }
  get anioMes(): { anio: number; mes: number } { const [a, m] = this.mesSel.split('-').map(Number); return { anio: a, mes: m }; }
  get puestosDelMes(): any[] {
    const [anio, mes] = this.mesSel.split('-').map(Number);
    const fin = `${anio}-${String(mes).padStart(2, '0')}-${String(new Date(anio, mes, 0).getDate()).padStart(2, '0')}`;
    return this.puestos.filter(p => !p.desde || String(p.desde).slice(0, 10) <= fin);
  }
  nombreMes(valor: string): string { const [a, m] = valor.split('-').map(Number); return `${MESES[m - 1]} ${a}`; }
  get rolEditable(): boolean { return !!this.rol && this.rol.estado !== 'firmado'; }
  etiquetaPuesto(p: any): string { return `${p.servicio}${p.grupo ? ' · Grupo ' + p.grupo : ''} · ${p.categoria} · ${p.personal || 'FALTANTE'}`; }
  get personalActivo(): any[] { return this.personal.filter(p => p.estado === 'activo'); }
  get personaRotacion(): any | undefined { return this.personalActivo.find(p => String(p.id) === String(this.rotForm.personalId)); }
  get puestosDestinoRotacion(): any[] {
    const categoria = this.personaRotacion?.categoria;
    return categoria ? this.puestos.filter(p => p.categoria === categoria) : this.puestos;
  }
  cambiarPersonaRotacion(id: string): void {
    this.rotForm.personalId = id;
    if (!this.puestosDestinoRotacion.some(p => String(p.id) === String(this.rotForm.puestoDestinoId))) this.rotForm.puestoDestinoId = '';
  }
  get nombreGrupoFiltro(): string {
    const grupo = this.catalogos.grupos.find((g: any) => Number(g.id) === Number(this.filtroGrupoPuesto));
    return grupo ? grupo.nombre || `Grupo ${grupo.codigo}` : 'el grupo seleccionado';
  }

  cargarSeccion(): void {
    if (this.seccion === 'personal') { this.cargarPersonal(); this.cargarPuestos(); }
    else if (this.seccion === 'rol-mensual') { this.cargarRol(); this.cargarPuestos(); this.cargarPersonal(); }
    else if (this.seccion === 'rotaciones') { this.cargarPersonal(); this.cargarPuestos(); this.cargarRotaciones(); }
    else if (this.seccion === 'permutas') { this.cargarPersonal(); this.cargarPermutas(); }
    else if (this.seccion === 'novedades') { this.cargarPersonal(); this.cargarNovedades(); }
    else if (this.seccion === 'informes-turnos') { this.cargarPersonal(); this.generarInforme(); }
  }

  // ---------- personal y puestos ----------
  cargarPersonal(): void {
    this.cargando = true;
    this.api.personal({ q: this.filtroTexto, estado: this.filtroEstado }).subscribe({ next: r => { this.personal = r; this.cargando = false; }, error: e => { this.cargando = false; this.error(e, 'No se pudo cargar el personal'); } });
  }
  cargarPuestos(): void {
    this.cargandoPuestos = true;
    this.api.puestos({ grupoId: this.filtroGrupoPuesto }).subscribe({
      next: r => { this.puestos = r; this.cargandoPuestos = false; },
      error: e => { this.cargandoPuestos = false; this.error(e, 'No se pudieron cargar los puestos'); }
    });
  }
  cambiarFiltroGrupo(grupoId: number | ''): void {
    this.filtroGrupoPuesto = grupoId === '' ? '' : Number(grupoId);
    this.cargarPuestos();
  }
  nuevoPersonal(): void { this.formPersonal = { ci: '', nombre: '', apellidoPaterno: '', apellidoMaterno: '', categoria: 'Lic.', vinculo: '', noSabados: false, registroProfesional: '', telefono: '', fechaIngreso: this.fechaLocal(0) }; }
  editarPersonal(p: any): void { this.formPersonal = { ...p }; }
  guardarPersonal(): void {
    const f = this.formPersonal;
    if (!f.ci?.trim() || !f.nombre?.trim() || !f.apellidoPaterno?.trim()) { this.toast.advertencia('Completa CI, nombres y apellido paterno'); return; }
    const req = f.id ? this.api.actualizarPersonal(f.id, f) : this.api.crearPersonal(f);
    req.subscribe({ next: () => { this.toast.exito('Personal guardado'); this.formPersonal = null; this.cargarPersonal(); }, error: e => this.error(e, 'No se pudo guardar') });
  }
  abrirBaja(p: any): void { this.bajaForm = { id: p.id, nombre: p.nombreCompleto, fecha: this.fechaLocal(0), motivo: '' }; }
  confirmarBaja(): void {
    this.api.darBaja(this.bajaForm.id, this.bajaForm).subscribe({ next: () => { this.toast.exito('Baja registrada. Sus puestos quedaron como faltantes'); this.bajaForm = null; this.cargarPersonal(); this.cargarPuestos(); }, error: e => this.error(e, 'No se pudo registrar la baja') });
  }
  nuevoPuesto(): void { this.formPuesto = { servicioId: '', grupoId: '', tipoTurnoId: this.catalogos.tiposTurno[0]?.id || '', patron: 'grupo', categoria: 'Lic.', fase: 0 }; }
  guardarPuesto(): void {
    const f = this.formPuesto;
    if (!f.servicioId || !f.tipoTurnoId || (f.patron === 'grupo' && !f.grupoId)) { this.toast.advertencia('Elige servicio, tipo de turno y, si es por grupo, el grupo'); return; }
    this.api.crearPuesto({ ...f, grupoId: f.grupoId || null }).subscribe({ next: () => { this.toast.exito('Puesto creado'); this.formPuesto = null; this.cargarPuestos(); }, error: e => this.error(e, 'No se pudo crear el puesto') });
  }
  quitarPuesto(p: any): void {
    if (!window.confirm(`¿Quitar el puesto de ${p.servicio}${p.grupo ? ' (Grupo ' + p.grupo + ')' : ''}? Los roles ya generados no cambian.`)) return;
    this.api.cerrarPuesto(p.id).subscribe({ next: () => { this.toast.exito('Puesto quitado'); this.cargarPuestos(); }, error: e => this.error(e, 'No se pudo quitar el puesto') });
  }
  asignarPuesto(p: any): void {
    const personalId = this.asignacion[p.id];
    if (!personalId) { this.toast.advertencia('Elige a la persona que ocupará el puesto'); return; }
    this.api.rotar({ personalId, puestoDestinoId: p.id, intercambiar: !!p.personalId, motivo: 'Asignación desde puestos' }).subscribe({
      next: () => { this.toast.exito('Puesto asignado'); this.asignacion[p.id] = ''; this.cargarPuestos(); this.cargarPersonal(); }, error: e => this.error(e, 'No se pudo asignar')
    });
  }
  guardarGrupo(g: any): void {
    this.api.actualizarGrupo(g.id, { supervisorId: g.supervisorId || null, fechaAncla: g.fechaAncla || null }).subscribe({ next: () => this.toast.exito(`Grupo ${g.codigo} actualizado`), error: e => this.error(e, 'No se pudo actualizar el grupo') });
  }

  // ---------- rotaciones ----------
  cargarRotaciones(): void { this.api.rotaciones({ desde: this.rotDesde, hasta: this.rotHasta }).subscribe({ next: r => { this.rotaciones = r; }, error: e => this.error(e, 'No se pudo cargar el historial') }); }
  guardarRotacion(): void {
    const f = this.rotForm;
    if (!f.personalId || !f.puestoDestinoId) { this.toast.advertencia('Elige a la persona y el puesto de destino'); return; }
    const destino = this.puestos.find(p => String(p.id) === String(f.puestoDestinoId));
    if (this.personaRotacion && destino && this.personaRotacion.categoria !== destino.categoria) {
      this.toast.advertencia('El puesto de destino debe ser de la misma categoría que la persona');
      return;
    }
    this.api.rotar(f).subscribe({ next: () => { this.toast.exito('Rotación registrada'); this.rotForm = this.nuevaRot(); this.cargarRotaciones(); this.cargarPuestos(); this.cargarPersonal(); }, error: e => this.error(e, 'No se pudo registrar la rotación') });
  }

  // ---------- permutas ----------
  cargarPermutas(): void { this.api.permutas({}).subscribe({ next: r => { this.permutas = r; }, error: e => this.error(e, 'No se pudieron cargar las permutas') }); }
  get personalParaPermutaB(): any[] {
    const a = this.personalActivo.find(x => String(x.id) === String(this.permForm.personalAId));
    return a ? this.personalActivo.filter(x => x.id !== a.id && x.categoria === a.categoria) : [];
  }
  get permutaListaValida(): boolean {
    const a = this.personalActivo.find(x => String(x.id) === String(this.permForm.personalAId));
    const b = this.personalActivo.find(x => String(x.id) === String(this.permForm.personalBId));
    return !!a && !!b && a.id !== b.id && a.categoria === b.categoria && !!this.permForm.fechaA && !!this.permForm.fechaB;
  }
  cambiarPersonaPermutaA(id: string): void {
    this.permForm.personalAId = id;
    if (!this.personalParaPermutaB.some(x => String(x.id) === String(this.permForm.personalBId))) this.permForm.personalBId = '';
  }
  solicitarPermuta(): void {
    const f = this.permForm;
    if (!this.permutaListaValida) { this.toast.advertencia('Elige dos personas distintas de la misma categoría y la fecha del turno de cada una'); return; }
    this.api.solicitarPermuta(f).subscribe({ next: () => { this.toast.exito('Permuta solicitada'); this.permForm = { personalAId: '', fechaA: '', personalBId: '', fechaB: '', motivo: '' }; this.cargarPermutas(); }, error: e => this.error(e, 'No se pudo solicitar la permuta') });
  }
  resolverPermuta(p: any, decision: 'aprobar' | 'rechazar', forzar = false): void {
    this.api.resolverPermuta(p.id, { decision, respuesta: this.respuestaPerm[p.id] || '', forzar }).subscribe({
      next: () => { this.toast.exito(decision === 'aprobar' ? 'Permuta aprobada: los turnos ya cambiaron en el rol' : 'Permuta rechazada'); this.cargarPermutas(); },
      error: e => {
        const code = e?.error?.error?.code;
        if (decision === 'aprobar' && !forzar && code === 'descanso_insuficiente' && window.confirm(`${e.error.error.message}\n\n¿Aprobar de todos modos?`)) { this.resolverPermuta(p, decision, true); return; }
        this.error(e, 'No se pudo resolver la permuta');
      }
    });
  }

  // ---------- importación ----------
  importarArchivo(ev: Event): void {
    const input = ev.target as HTMLInputElement; const archivo = input.files?.[0]; if (!archivo) return;
    const lector = new FileReader();
    lector.onload = () => {
      const filas = this.parsearCsv(String(lector.result || ''));
      input.value = '';
      if (!filas.length) { this.toast.advertencia('El archivo no tiene filas válidas'); return; }
      if (!window.confirm(`Se importarán ${filas.length} filas (personal y puestos). ¿Continuar?`)) return;
      this.api.importar(filas).subscribe({ next: r => { this.toast.exito(`Importado: ${r.personalCreado} personas, ${r.puestosCreados} puestos, ${r.omitidos} ya existían`); this.cargarPersonal(); this.cargarPuestos(); }, error: e => this.error(e, 'No se pudo importar') });
    };
    lector.readAsText(archivo, 'utf-8');
  }
  private parsearCsv(texto: string): any[] {
    const lineas = texto.replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim());
    if (lineas.length < 2) return [];
    const sep = lineas[0].includes(';') ? ';' : ',';
    const cab = lineas[0].split(sep).map(c => c.trim());
    return lineas.slice(1).map(l => { const v = l.split(sep); const o: any = {}; cab.forEach((c, i) => { const x = (v[i] || '').trim(); if (x !== '') o[c] = x; }); return o; });
  }
  descargarPlantillaCsv(): void {
    const cab = 'grupo;servicio;categoria;nombre;apellidoPaterno;apellidoMaterno;ci;vinculo;noSabados;patron;tipoTurno;fase;horaIngreso;horaSalida;faltante';
    const ej = 'A;EMERG;Lic.;Ana;Pérez;;1234567;Ítem;;grupo;24H;;;;';
    const url = URL.createObjectURL(new Blob(['\ufeff' + cab + '\r\n' + ej], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'plantilla-personal-enfermeria.csv'; a.click(); URL.revokeObjectURL(url);
  }

  // ---------- novedades ----------
  cargarNovedades(): void { this.api.novedades({}).subscribe({ next: r => { this.novedades = r; }, error: e => this.error(e, 'No se pudieron cargar las novedades') }); }
  guardarNovedad(): void {
    const f = this.novForm;
    if (!f.personalId || !f.desde) { this.toast.advertencia('Elige a la persona y la fecha de inicio'); return; }
    this.api.crearNovedad(f).subscribe({ next: r => { this.toast.exito(`Novedad registrada. Turnos afectados: ${r.turnosAfectados}`); this.novForm = this.nuevaNov(); this.cargarNovedades(); }, error: e => this.error(e, 'No se pudo registrar') });
  }
  quitarNovedad(n: any): void {
    if (!window.confirm('¿Eliminar esta novedad? Los turnos ausentes de ese periodo se restablecen.')) return;
    this.api.eliminarNovedad(n.id).subscribe({ next: () => { this.toast.exito('Novedad eliminada'); this.cargarNovedades(); }, error: e => this.error(e, 'No se pudo eliminar') });
  }

  // ---------- rol mensual ----------
  cargarRol(): void {
    const { anio, mes } = this.anioMes;
    this.cargando = true;
    this.api.rol(anio, mes).subscribe({
      next: r => { this.rol = r; this.armarMatriz(); this.cargando = false; this.turnoSel = null; },
      error: e => { this.cargando = false; this.error(e, 'No se pudo cargar el rol'); }
    });
  }
  private armarMatriz(): void {
    this.filasRol = []; this.diasMes = [];
    if (!this.rol) return;
    const total = new Date(this.rol.anio, this.rol.mes, 0).getDate();
    this.diasMes = Array.from({ length: total }, (_, i) => i + 1);
    const mapa = new Map<string, any>();
    for (const t of this.rol.turnos) {
      const clave = t.personalId ? `p${t.personalId}` : `f${t.servicioId}-${t.grupoId || 0}-${t.categoria}`;
      if (!mapa.has(clave)) mapa.set(clave, { clave, personal: t.personal || 'FALTANTE', faltante: !t.personalId, servicio: t.servicio, grupo: t.grupo, color: t.grupoColor, categoria: t.categoria, celdas: {} });
      const fila = mapa.get(clave);
      const dia = Number(t.fecha.slice(8, 10));
      fila.celdas[dia] = t;
      if (t.personalId && !fila.faltante) { fila.personal = t.personal; }
    }
    this.filasRol = [...mapa.values()].sort((a, b) => (a.grupo || 'Z').localeCompare(b.grupo || 'Z') || a.servicio.localeCompare(b.servicio) || a.personal.localeCompare(b.personal));
  }
  generar(regenerar = false): void {
    if (this.cargandoPuestos) { this.toast.advertencia('Espera a que termine de comprobar los puestos'); return; }
    if (!this.puestosDelMes.length) { this.toast.advertencia(`No hay puestos de enfermería vigentes para ${this.nombreMes(this.mesSel)}. Configúralos primero.`); return; }
    const { anio, mes } = this.anioMes;
    if (regenerar && !window.confirm('Se reemplazará el borrador actual y se perderán los cambios manuales. ¿Continuar?')) return;
    this.api.generarRol({ anio, mes, regenerar }).subscribe({
      next: r => { this.toast.exito(`Rol generado con ${r.turnos} turnos`); this.cargarRol(); },
      error: e => {
        if (e?.error?.error?.code === 'rol_existente') this.generar(true);
        else if (e?.error?.error?.code === 'sin_puestos') this.toast.advertencia('No hay puestos de enfermería vigentes. Configúralos en Personal de enfermería y vuelve aquí.');
        else this.error(e, 'No se pudo generar el rol');
      }
    });
  }
  cambiarEstado(estado: string): void {
    if (estado === 'firmado' && !this.aprobadoPor.trim()) { this.toast.advertencia('Escribe el nombre de quien aprueba y firma el rol'); return; }
    if (estado === 'firmado' && !window.confirm('Un rol firmado ya no se puede modificar. ¿Firmar?')) return;
    this.api.estadoRol(this.rol.id, { estado, aprobadoPor: this.aprobadoPor }).subscribe({ next: () => { this.toast.exito(estado === 'publicado' ? 'Rol publicado' : estado === 'firmado' ? 'Rol firmado' : 'Rol reabierto como borrador'); this.cargarRol(); }, error: e => this.error(e, 'No se pudo cambiar el estado') });
  }
  abrirTurno(t: any): void {
    if (!t) return;
    this.turnoSel = { ...t, nuevoPersonalId: '', forzar: false };
    this.reemplazos = [];
    if (this.rolEditable) this.api.reemplazos(t.id).subscribe({ next: r => { this.reemplazos = r; }, error: () => { this.reemplazos = []; } });
  }
  aplicarTurno(personalId: number | null): void {
    const t = this.turnoSel;
    this.api.editarTurno(t.id, { personalId, forzar: t.forzar }).subscribe({
      next: () => { this.toast.exito('Turno actualizado'); this.cargarRol(); },
      error: e => { this.error(e, 'No se pudo actualizar el turno'); if (e?.error?.error?.code === 'descanso_insuficiente') this.turnoSel.puedeForzar = true; }
    });
  }
  claseCelda(t: any): string { return t ? `celda ${t.estado}` : 'celda vacia'; }
  textoCelda(t: any): string { return t ? (t.horas === 24 ? '24' : String(t.horas)) : ''; }
  esFinDeSemana(dia: number): boolean { if (!this.rol) return false; const d = new Date(this.rol.anio, this.rol.mes - 1, dia).getDay(); return d === 0 || d === 6; }
  letraDia(dia: number): string { return 'DLMMJVS'[new Date(this.rol.anio, this.rol.mes - 1, dia).getDay()]; }

  imprimirRol(): void {
    if (!this.rol) return;
    const titulo = `ROL DE TURNO DEL PERSONAL DE ENFERMERÍA ${MESES[this.rol.mes - 1].toUpperCase()} ${this.rol.anio}`;
    const grupos = this.catalogos.grupos.filter((g: any) => g.activo);
    const bloque = (nombre: string, supervisor: string, lista: any[]) => {
      const porServicio = new Map<string, any[]>();
      lista.forEach(p => { if (!porServicio.has(p.servicio)) porServicio.set(p.servicio, []); porServicio.get(p.servicio)!.push(p); });
      const filas = [...porServicio.entries()].map(([srv, ps]) => {
        const celda = (cat: string[]) => ps.filter(p => cat.includes(p.categoria)).map(p => p.personal ? `${escaparImpresion(p.categoria)} ${escaparImpresion(p.personal)}` : '<span style="color:#c62828;font-weight:700">FALTANTE</span>').join('<br>');
        return `<tr><td class="left"><strong>${escaparImpresion(srv)}</strong></td><td class="left">${celda(['Lic.'])}</td><td class="left">${celda(['Aux.', 'Inst.'])}</td></tr>`;
      }).join('');
      const cubiertos = lista.filter(p => p.personal).length;
      return `<h2 style="margin:14px 0 4px;font-size:12px">${escaparImpresion(nombre)}${supervisor ? ` — Supervisora: ${escaparImpresion(supervisor)}` : ''}</h2><table><thead><tr><th>Servicio</th><th>Licenciadas/os</th><th>Auxiliares / Instrumentistas</th></tr></thead><tbody>${filas}</tbody><tfoot><tr><td class="left"><strong>TOTAL</strong></td><td colspan="2">${cubiertos} cubiertos de ${lista.length} puestos</td></tr></tfoot></table>`;
    };
    const secciones = grupos.map((g: any) => bloque(`Grupo ${g.codigo}`, g.supervisor || '', this.puestos.filter(p => p.grupoId === g.id))).join('')
      + (this.puestos.some(p => !p.grupoId) ? bloque('Turnos de 12 horas y lunes a viernes', '', this.puestos.filter(p => !p.grupoId)) : '');
    const firma = this.rol.estado === 'firmado' ? `<p style="margin-top:36px;text-align:center">${escaparImpresion(this.rol.aprobadoPor || '')}<br>JEFATURA DE ENFERMERÍA</p>` : '<p style="margin-top:36px;text-align:center">Borrador sin firma</p>';
    const cuerpo = `<main class="document"><header class="document-head"><div class="institution">CAJA DE SALUD<br>DE CAMINOS Y R.A.</div><h1>${escaparImpresion(titulo)}</h1><div class="brand">JEFATURA DE ENFERMERÍA</div></header>${secciones}${firma}</main>`;
    imprimirDocumento('Rol de turnos de enfermería', cuerpo, 'portrait');
  }

  // ---------- informes ----------
  generarInforme(): void {
    const [anio, mes] = this.infMes.split('-').map(Number);
    const base: any = { servicioId: this.infServicio, grupoId: this.infGrupo };
    let q: any;
    if (this.informeTipo === 'cobertura' || this.informeTipo === 'horas') q = { ...base, anio, mes };
    else if (this.informeTipo === 'turnos') q = { ...base, desde: this.infDesde, hasta: this.infHasta };
    else q = { desde: this.infDesde, hasta: this.infHasta, limiteMeses: this.infLimite };
    this.cargando = true;
    this.api.informe(this.informeTipo, q).subscribe({ next: r => { this.informe = r; this.cargando = false; }, error: e => { this.cargando = false; this.informe = null; this.error(e, 'No se pudo generar el informe'); } });
  }
  cambiarInforme(t: 'cobertura' | 'horas' | 'turnos' | 'rotacion'): void { this.informeTipo = t; this.informe = null; this.generarInforme(); }
  private tablaInforme(): { titulo: string; columnas: string[]; filas: (string | number)[][] } {
    const i = this.informe || {};
    if (this.informeTipo === 'cobertura') return { titulo: `Cobertura de turnos — ${this.nombreMes(this.infMes)}`, columnas: ['Servicio', 'Grupo', 'Turnos', 'Cubiertos', 'Reemplazos', 'Ausentes', 'Faltantes', 'Cobertura %'], filas: (i.filas || []).map((f: any) => [f.servicio, f.grupo, f.total, f.cubierto, f.reemplazo, f.ausente, f.faltante, f.cobertura]) };
    if (this.informeTipo === 'horas') return { titulo: `Horas programadas — ${this.nombreMes(this.infMes)}`, columnas: ['Personal', 'Categoría', 'Turnos', 'Horas', 'Reemplazos', 'Ausencias'], filas: (i.filas || []).map((f: any) => [f.personal, f.categoria, f.turnos, f.horas, f.reemplazos, f.ausencias]) };
    if (this.informeTipo === 'turnos') return { titulo: `Turnos del ${this.infDesde} al ${this.infHasta}`, columnas: ['Fecha', 'Servicio', 'Grupo', 'Personal', 'Categoría', 'Turno', 'Horas', 'Estado'], filas: (Array.isArray(i) ? i : []).map((f: any) => [f.fecha, f.servicio, f.grupo, f.personal, f.categoria, f.turno, f.horas, f.estado]) };
    return { titulo: `Rotación de personal del ${i.desde || this.infDesde} al ${i.hasta || this.infHasta}`, columnas: ['Fecha', 'Tipo', 'Personal', 'Origen', 'Destino', 'Motivo'], filas: (i.movimientos || []).map((m: any) => [m.fecha, TIPOS_MOV[m.tipo] || m.tipo, m.personal, m.origen || '', m.destino || '', m.motivo || '']) };
  }
  get tabla(): { titulo: string; columnas: string[]; filas: (string | number)[][] } { return this.tablaInforme(); }
  imprimirInforme(): void {
    const t = this.tablaInforme();
    const cab = t.columnas.map(c => `<th>${escaparImpresion(c)}</th>`).join('');
    const filas = t.filas.map(f => `<tr>${f.map(c => `<td class="left">${escaparImpresion(c)}</td>`).join('')}</tr>`).join('');
    imprimirDocumento(t.titulo, `<main class="document"><header class="document-head"><div class="institution">CAJA DE SALUD<br>DE CAMINOS Y R.A.</div><h1>${escaparImpresion(t.titulo)}</h1><div class="brand">ENFERMERÍA</div></header><table><thead><tr>${cab}</tr></thead><tbody>${filas}</tbody></table></main>`, 'landscape');
  }
  descargarCsv(): void {
    const t = this.tablaInforme();
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\ufeff' + [t.columnas, ...t.filas].map(f => f.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `enfermeria-${this.informeTipo}.csv`; a.click(); URL.revokeObjectURL(url);
  }
}
