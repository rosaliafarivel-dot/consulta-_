import { Component, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCustodio, ActivoDetalle, ActivoFijo, ActivoFoto } from '../../../core/models/activo.model';
import { ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { formatearFecha, mensajeError, textoCalidad, textoEstado } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-mis-activos',
  templateUrl: './mis-activos.page.html',
  styleUrls: ['./mis-activos.page.scss']
})
export class MisActivosPage implements OnDestroy {
  cargando = true;
  custodio: ActivoCustodio | null = null;
  items: ActivoFijo[] = [];
  total = 0;
  pagina = 1;
  readonly porPagina = 50;
  q = '';
  error = '';
  imprimiendo = false;
  detalle: ActivoDetalle | null = null;
  fotos: ActivoFoto[] = [];
  fotoUrl = '';
  fotoId?: number;
  readonly formatearFecha = formatearFecha;
  readonly textoCalidad = textoCalidad;
  readonly textoEstado = textoEstado;
  private consulta?: Subscription;
  private consultaFicha = new Subscription();
  private consultaFoto?: Subscription;
  columnas: ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'nombre', titulo: 'Activo' },
    { clave: 'categoria', titulo: 'Categoría' },
    { clave: 'calidad', titulo: 'Calidad' },
    { clave: 'estado', titulo: 'Estado' },
    { clave: 'desde', titulo: 'Última transferencia' }
  ];

  constructor(private activos: ActivoService, private toast: ToastService, readonly pdf: PdfActivosService) {}

  get filas() {
    return this.items.map(a => ({
      id: a.id, codigo: a.codigo, nombre: a.nombre, categoria: a.categoria ?? '—', calidad: textoCalidad(a.calidad),
      estado: textoEstado(a.estado), desde: formatearFecha(a.fechaTransferencia)
    }));
  }

  ionViewWillEnter(): void { this.buscar(); }
  ionViewWillLeave(): void { this.cerrarFicha(); }
  ngOnDestroy(): void { this.cerrarFicha(); }

  buscar(pagina = 1): void {
    this.consulta?.unsubscribe();
    this.error = '';
    this.pagina = pagina;
    this.cargando = true;
    this.items = [];
    this.total = 0;
    this.consulta = this.activos.misActivos({ pagina, porPagina: this.porPagina, q: this.q }).subscribe({
      next: r => { this.custodio = r.custodio; this.items = r.items; this.total = r.total; this.cargando = false; },
      error: e => { this.cargando = false; this.error = mensajeError(e, 'No se pudieron cargar sus activos.'); }
    });
  }

  abrirFicha(id: number): void {
    this.cerrarFicha();
    this.consultaFicha = new Subscription();
    this.consultaFicha.add(this.activos.obtener(id).subscribe({
      next: detalle => {
        this.detalle = detalle;
        this.consultaFicha.add(this.activos.listarFotos(id).subscribe({
          next: fotos => {
            this.fotos = fotos;
            if (fotos.length) this.verFoto(fotos[0].id);
          },
          error: e => this.toast.error(mensajeError(e, 'No se pudieron cargar las fotos.'))
        }));
      },
      error: e => this.toast.error(mensajeError(e))
    }));
  }

  verFoto(id: number): void {
    this.liberarFoto();
    this.fotoId = id;
    this.consultaFoto = this.activos.fotoBlob(id).subscribe({
      next: blob => this.fotoUrl = URL.createObjectURL(blob),
      error: () => this.toast.error('No se pudo cargar la foto.')
    });
  }

  private liberarFoto(): void {
    this.consultaFoto?.unsubscribe();
    if (this.fotoUrl) URL.revokeObjectURL(this.fotoUrl);
    this.fotoUrl = '';
  }

  cerrarFicha(): void {
    this.consultaFicha.unsubscribe();
    this.liberarFoto();
    this.fotos = [];
    this.detalle = null;
  }

  acta(porGrupo = false): void {
    const custodio = this.custodio;
    if (!custodio || this.imprimiendo) return;
    this.imprimiendo = true;
    this.activos.listarTodos({}, true).subscribe({
      next: items => {
        this.imprimiendo = false;
        if (!items.length) { this.toast.advertencia('No tiene activos asignados.'); return; }
        if (porGrupo) {
          const grupos = new Map<string, number>();
          for (const activo of items) {
            const nombre = activo.categoria ?? 'Sin categoría';
            grupos.set(nombre, (grupos.get(nombre) ?? 0) + 1);
          }
          const filas = Array.from(grupos, ([nombre, cantidad]) => ({ nombre, cantidad }));
          this.pdf.resumenPorGrupo(filas, 'Ordenado por grupo contable', custodio.nombreCompleto);
          return;
        }
        this.pdf.informeAsignados(custodio, items.map(a => ({ ...a, fechaAsignacion: a.fechaAsignacion ?? a.fechaTransferencia })));
      },
      error: e => { this.imprimiendo = false; this.toast.error(mensajeError(e)); }
    });
  }
}
