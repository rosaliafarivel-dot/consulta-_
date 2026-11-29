import { Component, OnInit } from '@angular/core';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';
import { IinAccesos } from '../../../core/models/inventario-institucional.model';

/** Solo admin: qué almacenes ve y opera cada usuario del módulo. Sin asignación = todos (salvo IIN_ALMACEN_ESTRICTO=1). */
@Component({
  standalone: false,
  selector: 'app-accesos-iin',
  templateUrl: './accesos.page.html',
  styleUrls: ['./accesos.page.scss']
})
export class AccesosIinPage implements OnInit {
  cargando = true;
  datos: IinAccesos | null = null;
  guardando: number | null = null;
  buscar = '';

  constructor(private api: InventarioInstitucionalService, private toast: ToastService) {}

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.api.accesos().subscribe({
      next: d => { this.datos = d; this.cargando = false; },
      error: err => { this.cargando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudieron cargar los accesos'); }
    });
  }

  get usuarios(): IinAccesos['usuarios'] {
    const q = this.buscar.trim().toLowerCase();
    return (this.datos?.usuarios ?? []).filter(u => !q || `${u.nombre} ${u.usuario}`.toLowerCase().includes(q));
  }

  tiene(u: IinAccesos['usuarios'][number], almacenId: number): boolean { return u.almacen_ids.includes(almacenId); }
  alternar(u: IinAccesos['usuarios'][number], almacenId: number): void {
    u.almacen_ids = this.tiene(u, almacenId) ? u.almacen_ids.filter(x => x !== almacenId) : [...u.almacen_ids, almacenId];
  }

  guardar(u: IinAccesos['usuarios'][number]): void {
    this.guardando = u.id;
    this.api.guardarAccesos(u.id, u.almacen_ids).subscribe({
      next: () => { this.guardando = null; this.toast.exito(u.almacen_ids.length ? `Accesos de ${u.nombre} guardados` : `${u.nombre}: sin asignaciones (${this.datos?.estricto ? 'no verá ningún almacén' : 'verá todos'})`); },
      error: err => { this.guardando = null; this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar'); }
    });
  }
}
