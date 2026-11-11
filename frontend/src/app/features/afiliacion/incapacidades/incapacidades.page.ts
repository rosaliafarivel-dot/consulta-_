import { Component, OnInit } from '@angular/core';
import { CatalogoIncapacidad, Incapacidad, IncapacidadesService } from '../../../core/services/incapacidades.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente } from '../../../core/models/persona.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({ standalone: false, selector: 'app-incapacidades', templateUrl: './incapacidades.page.html', styleUrls: ['./incapacidades.page.scss'] })
export class IncapacidadesPage implements OnInit {
  lista: Incapacidad[] = []; catalogo: CatalogoIncapacidad | null = null; cargando = true; nueva = false; guardando = false;
  buscar = ''; pacientes: Paciente[] = []; persona: Paciente | null = null;
  form: { medicoId: string | number; tipoContingenciaId: string | number; empresaId: string | number; fechaInicio: string; fechaFin: string; diagnosticoTexto: string; observacion: string } = { medicoId: '', tipoContingenciaId: '', empresaId: '', fechaInicio: this.hoy(), fechaFin: this.hoy(), diagnosticoTexto: '', observacion: '' };
  constructor(private api: IncapacidadesService, private padron: PadronService, private toast: ToastService) {}
  ngOnInit(): void { this.cargar(); this.api.catalogo().subscribe({ next: c => this.catalogo = c, error: () => this.toast.error('No se pudo cargar el catálogo de incapacidades') }); }
  hoy(): string { return new Date().toISOString().slice(0, 10); }
  cargar(): void { this.cargando = true; this.api.listar().subscribe({ next: r => { this.lista = r; this.cargando = false; }, error: () => { this.cargando = false; this.toast.error('No se pudieron cargar las incapacidades'); } }); }
  buscarPaciente(): void { this.padron.buscar(this.buscar).subscribe(r => this.pacientes = r); }
  elegir(p: Paciente): void { this.persona = p; this.pacientes = []; this.buscar = p.nombreCompleto; }
  guardar(): void { if (!this.persona || !this.form.medicoId || !this.form.tipoContingenciaId) { this.toast.error('Seleccione asegurado, médico y contingencia'); return; } this.guardando = true; this.api.crear({ ...this.form, personaId: this.persona.id, medicoId: Number(this.form.medicoId), tipoContingenciaId: Number(this.form.tipoContingenciaId), empresaId: this.form.empresaId ? Number(this.form.empresaId) : null }).subscribe({ next: () => { this.toast.exito('Certificado registrado en borrador'); this.nueva = false; this.persona = null; this.buscar = ''; this.guardando = false; this.cargar(); }, error: e => { this.guardando = false; this.toast.error(e?.error?.error?.message ?? 'No se pudo registrar el certificado'); } }); }
  ejecutar(item: Incapacidad, accion: string): void { const observacion = ['observar', 'subsanar', 'anular'].includes(accion) ? (prompt('Indique el motivo:') ?? '') : ''; if (['observar', 'subsanar', 'anular'].includes(accion) && !observacion.trim()) return; this.api.accion(item.id, accion, observacion).subscribe({ next: () => { this.toast.exito('Estado actualizado'); this.cargar(); }, error: e => this.toast.error(e?.error?.error?.message ?? 'No se pudo actualizar el estado') }); }
  etiqueta(a: string): string { return ({ emitir: 'Emitir', presentar: 'Presentar', recibir: 'Recibir', validar: 'Validar', observar: 'Observar', subsanar: 'Subsanar', aprobar: 'Aprobar', registrar: 'Registrar', comunicar: 'Comunicar', anular: 'Anular' } as Record<string, string>)[a] ?? a; }
}
