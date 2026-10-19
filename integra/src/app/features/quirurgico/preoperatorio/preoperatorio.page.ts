import { Component, OnInit } from '@angular/core';
import { QuirurgicoService, ChecklistPreop } from '../../../core/services/quirurgico.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({ standalone: false, selector: 'app-preoperatorio', templateUrl: './preoperatorio.page.html', styleUrls: ['./preoperatorio.page.scss'] })
export class PreoperatorioPage implements OnInit {
  checklists: ChecklistPreop[] = [];
  seleccionado: ChecklistPreop | null = null;
  cargando = true;

  constructor(private qService: QuirurgicoService, private toastService: ToastService) {}
  ngOnInit(): void { this.qService.listarPreoperatorio().subscribe(l => { this.checklists = l; this.cargando = false; }); }

  seleccionar(c: ChecklistPreop): void { this.seleccionado = this.seleccionado?.id === c.id ? null : c; }
  porcentaje(c: ChecklistPreop): number { return Math.round((c.items.filter(i => i.completado).length / c.items.length) * 100); }
  colorProgreso(pct: number): string { return pct >= 100 ? 'success' : pct >= 60 ? 'warning' : 'danger'; }

  toggleItem(cl: ChecklistPreop, item: { descripcion: string; completado: boolean }): void {
    const indice = cl.items.indexOf(item);
    if (indice < 0) return;
    const previo = item.completado;
    item.completado = !previo;
    this.qService.actualizarItemPreop(cl.id, indice, item.completado).subscribe({
      error: err => {
        item.completado = previo;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el ítem del checklist');
      }
    });
  }
}
