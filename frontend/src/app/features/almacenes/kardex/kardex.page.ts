import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { ToastService } from '../../../shared/services/toast.service';
import { Almacen, Kardex } from '../../../core/models/almacen.model';

@Component({
  standalone: false,
  selector: 'app-kardex-almacen',
  templateUrl: './kardex.page.html',
  styleUrls: ['./kardex.page.scss']
})
export class KardexPage implements OnInit {
  cargando = false;
  almacenes: Almacen[] = [];
  medicamentos: { mdm_id: number; mdm_nombre_comercial: string }[] = [];
  medicamentoId: number | null = null;
  almacenId: number | 'todos' = 'todos';
  desde = '';
  hasta = '';
  kardex: Kardex | null = null;

  constructor(
    private almacenService: AlmacenService,
    private clinicoService: ClinicoService,
    private toastService: ToastService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.almacenService.listarAlmacenes().subscribe(a => (this.almacenes = a));
    this.clinicoService.listarMedicamentos().subscribe(m => {
      this.medicamentos = m.map(x => ({ mdm_id: x.mdm_id, mdm_nombre_comercial: x.mdm_nombre_comercial }));
      const id = Number(this.route.snapshot.queryParamMap.get('medicamentoId'));
      if (id) { this.medicamentoId = id; this.consultar(); }
    });
  }

  consultar(): void {
    if (!this.medicamentoId) { this.toastService.advertencia('Selecciona un medicamento'); return; }
    this.cargando = true;
    this.almacenService.kardex(this.medicamentoId, {
      almacenId: this.almacenId === 'todos' ? undefined : this.almacenId,
      desde: this.desde || undefined,
      hasta: this.hasta || undefined
    }).subscribe({
      next: k => { this.kardex = k; this.cargando = false; },
      error: err => { this.cargando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar el kardex'); }
    });
  }

  /** Descarga el kardex visible como CSV (abre bien en Excel: UTF-8 con BOM, separador «;»). */
  exportarCsv(): void {
    if (!this.kardex) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const filas = [
      ['Fecha', 'Movimiento', 'Documento', 'Almacén', 'Lote', 'Vencimiento', 'Ingreso', 'Salida', 'Saldo', 'Usuario', 'Observaciones'],
      ...this.kardex.movimientos.map(m => [m.mva_fecha.slice(0, 16).replace('T', ' '), m.tipo_label, m.documento, m.almacen, m.lote, m.vencimiento, m.ingreso, m.salida, m.saldo, m.usuario, m.observaciones])
    ];
    const csv = '\ufeff' + filas.map(f => f.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `kardex-${this.kardex.medicamento.mdm_codigo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
