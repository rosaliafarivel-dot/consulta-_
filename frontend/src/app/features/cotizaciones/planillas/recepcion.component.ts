import { Component, EventEmitter, inject, OnInit, Output } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Empresa } from '../../../core/models/persona.model';
import { TipoPlanilla } from '../../../core/models/cotizaciones.model';
import { PadronService } from '../../../core/services/padron.service';

const nuevaFila = () => ({
  ciTrabajador: '', nombreTrabajador: '', cargo: '', haberBasico: null as number | null, totalGanado: null as number | null
});

@Component({
  selector: 'app-recepcion-planilla',
  standalone: false,
  template: `
    <form #form="ngForm" (ngSubmit)="registrar()" class="recepcion">
      <h2>Recepción en ventanilla</h2>
      <p>Transcriba el código del formulario y los importes de la planilla presentada. El expediente quedará pendiente de revisión.</p>
      <fieldset [disabled]="guardando">
        <legend>Empresa y período</legend>
        <app-selector-empleador [empresas]="empresas" [seleccionado]="empresa?.mpr_id" [cargando]="cargando"
          (seleccion)="empresa = $event"></app-selector-empleador>
        <div class="campos">
          <label>Código COT-01<input required name="codigo" [(ngModel)]="codigo" maxlength="80" pattern="[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*" autocomplete="off"></label>
          <label>Período declarado<input required name="periodo" type="month" [(ngModel)]="periodo" [max]="hoy.slice(0,7)"></label>
          <label>Fecha de presentación<input required name="fecha" type="date" [(ngModel)]="fecha" [max]="hoy"></label>
          <label>Tipo de planilla<select name="tipo" [(ngModel)]="tipo">
            <option value="ACTIVO_10">Activos</option><option value="PASIVO_3">Pasivos</option>
            <option value="DIFERENCIA_SMN">Diferencia SMN</option>
          </select></label>
        </div>
      </fieldset>
      <fieldset [disabled]="guardando">
        <legend>Trabajadores ({{ filas.length }})</legend>
        <div class="campos fila" *ngFor="let fila of filas; index as i">
          <label>Documento<input required [name]="'ci'+i" maxlength="40" [(ngModel)]="fila.ciTrabajador"></label>
          <label>Nombre completo<input required [name]="'nombre'+i" maxlength="160" [(ngModel)]="fila.nombreTrabajador"></label>
          <label>Cargo<input [name]="'cargo'+i" maxlength="120" [(ngModel)]="fila.cargo"></label>
          <label>Haber básico (Bs)<input required type="number" min="0" step="0.01" [name]="'haber'+i" [(ngModel)]="fila.haberBasico"></label>
          <label>Total ganado (Bs)<input required type="number" min="0" step="0.01" [name]="'total'+i" [(ngModel)]="fila.totalGanado"></label>
          <button type="button" *ngIf="filas.length > 1" (click)="filas.splice(i,1)">Retirar fila {{ i+1 }}</button>
        </div>
        <button type="button" (click)="agregar()">+ Agregar trabajador</button>
      </fieldset>
      <p role="alert" *ngIf="error">{{ error }}</p>
      <div class="acciones">
        <button type="button" [disabled]="guardando" (click)="cancelar()">Cancelar</button>
        <button class="principal" type="submit" [disabled]="!empresa || form.invalid || guardando">{{ guardando ? 'Registrando…' : 'Registrar y abrir expediente' }}</button>
      </div>
    </form>
  `,
  styles: [`
    .recepcion { background:var(--surface-raised); padding:clamp(12px,2vw,24px); border:1px solid var(--border-subtle); border-radius:18px; margin:16px 0; }
    h2 { font-size:20px; margin:0; } p { color:var(--text-secondary); } [role=alert] { color:var(--status-danger); }
    fieldset { border:0; min-width:0; padding:0; margin:20px 0; } legend { margin-bottom:10px; font-weight:700; }
    .campos { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(165px,100%),1fr)); gap:12px; align-items:end; margin:12px 0; }
    .fila { border-bottom:1px solid var(--border-subtle); padding-bottom:14px; }
    label { color:var(--text-secondary); font-size:13px; font-weight:600; min-width:0; }
    input,select,button { font-size:14px; padding:10px; border-radius:10px; color:var(--text-primary); background:var(--surface-sunken); border:1px solid var(--border-strong); min-height:44px; }
    input,select { display:block; width:100%; margin-top:5px; }
    button { color:var(--brand-primary); cursor:pointer; font-weight:600; }
    .acciones { display:flex; flex-wrap:wrap; gap:10px; justify-content:flex-end; }
    .principal { background:var(--brand-primary); color:var(--text-on-brand); }
    button:disabled { opacity:.6; cursor:not-allowed; }
  `]
})
export class RecepcionComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly padron = inject(PadronService);
  @Output() cancelarRegistro = new EventEmitter<void>();
  @Output() registrado = new EventEmitter<string>();
  readonly hoy = new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/La_Paz'}).format(new Date());
  empresas: Empresa[] = [];
  empresa?: Empresa;
  cargando = true;
  guardando = false;
  error = '';
  tipo: TipoPlanilla = 'ACTIVO_10';
  codigo = '';
  fecha = this.hoy;
  periodo = '';
  filas = [nuevaFila()];

  ngOnInit() {
    this.padron.listarEmpresas().subscribe({
      next: empresas => { this.empresas = empresas; this.cargando = false; },
      error: () => { this.cargando = false; this.error = 'No se pudo consultar el padrón de empresas.'; }
    });
  }
  agregar() { this.filas.push(nuevaFila()); }
  cancelar() {
    if (!this.guardando && (!(this.codigo || this.periodo || this.filas.some(f => f.ciTrabajador || f.nombreTrabajador || f.totalGanado != null)) ||
      window.confirm('¿Descartar los datos sin registrar?'))) this.cancelarRegistro.emit();
  }
  registrar() {
    if (this.guardando || !this.empresa) return;
    this.error = '';
    if (!this.fecha || this.fecha > this.hoy || !this.periodo || this.periodo > this.fecha.slice(0,7)) {
      this.error = 'Revise la fecha de presentación y el período declarado.'; return;
    }
    const [periodoGestion, periodoMes] = this.periodo.split('-').map(Number);
    this.guardando = true;
    this.http.post<{ data: { declaracionId: string } }>(environment.apiUrl + '/cotizaciones/gestion-planillas/recepcion', {
      empresaId: this.empresa.mpr_id, codigo: this.codigo.trim(), periodoGestion, periodoMes,
      fechaPresentacion: this.fecha, tipoPlanilla: this.tipo, lineas: this.filas
    }).subscribe({
      next: r => { this.guardando = false; this.registrado.emit(r.data.declaracionId); },
      error: e => { this.guardando = false; this.error = e.error?.error?.message || 'No se pudo registrar la planilla.'; }
    });
  }
}
