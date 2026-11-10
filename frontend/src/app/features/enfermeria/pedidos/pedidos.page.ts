import { Component, OnInit } from '@angular/core';
import { EnfermeriaService } from '../enfermeria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { escaparImpresion, imprimirDocumento } from '../print-document';

interface ArticuloPedido { cantidadPedido: number | null; cantidadEntregada: number | null; unidad: string; articulo: string; codigo: string; valorUnitario: number | null; }
@Component({ standalone: false, selector: 'app-pedidos-enfermeria', templateUrl: './pedidos.page.html', styleUrls: ['./pedidos.page.scss'] })
export class PedidosEnfermeriaPage implements OnInit {
  fecha = this.fechaLocal();
  pedidos: any[] = [];
  formularioAbierto = true;
  guardando = false;
  cargando = false;
  pedidoRecienGuardado: any = null;
  form: any = this.nuevoFormulario();
  constructor(private api: EnfermeriaService, private toast: ToastService) {}
  ngOnInit(): void { this.cargar(); }
  private fechaLocal(): string { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  private nuevoArticulo(): ArticuloPedido { return { cantidadPedido: null, cantidadEntregada: null, unidad: '', articulo: '', codigo: '', valorUnitario: null }; }
  private nuevoFormulario(): any { return { departamento: '', fecha: this.fechaLocal(), solicitante: '', detalles: [this.nuevoArticulo()] }; }
  cargar(): void { this.cargando = true; this.api.pedidos().subscribe({ next: rows => { this.pedidos = rows; this.cargando = false; }, error: () => { this.cargando = false; this.toast.error('No se pudo cargar el historial de pedidos'); } }); }
  agregarArticulo(): void { this.form.detalles.push(this.nuevoArticulo()); }
  quitarArticulo(i: number): void { this.form.detalles.splice(i, 1); if (!this.form.detalles.length) this.agregarArticulo(); }
  subtotal(item: any): number { return Number(item.cantidadPedido || 0) * Number(item.valorUnitario || 0); }
  totalFormulario(): number { return (this.form.detalles || []).reduce((s: number, item: any) => s + this.subtotal(item), 0); }
  totalPedido(pedido: any): number { return Number(pedido.totalBs || 0); }
  private txt(v: unknown): string { return String(v ?? '').trim(); }
  /** Devuelve qué falta en el formulario (o null si está completo). */
  private errorFormulario(): string | null {
    if (!this.txt(this.form.departamento)) return 'Falta el servicio o departamento (paso 1)';
    if (!this.txt(this.form.solicitante)) return 'Falta el nombre de quien solicita (paso 1)';
    if (!this.txt(this.form.fecha)) return 'Falta la fecha del pedido (paso 1)';
    const filas = (this.form.detalles || []).filter((x: ArticuloPedido) => this.txt(x.articulo));
    if (!filas.length) return 'Escribe el nombre de al menos un artículo (paso 2)';
    for (const [i, x] of filas.entries()) {
      const n = i + 1;
      if (!this.txt(x.unidad)) return `Artículo ${n}: falta la unidad o pieza (caja, unidad, paquete…)`;
      if (!(Number(x.cantidadPedido) > 0)) return `Artículo ${n}: la cantidad solicitada debe ser mayor que cero`;
      if (Number(x.cantidadEntregada || 0) > Number(x.cantidadPedido)) return `Artículo ${n}: la cantidad entregada no puede superar a la solicitada`;
      if (Number(x.valorUnitario || 0) < 0) return `Artículo ${n}: el valor unitario no puede ser negativo`;
    }
    return null;
  }
  guardar(): void {
    if (this.guardando) return;
    const falta = this.errorFormulario();
    if (falta) { this.toast.advertencia(falta); return; }
    const detalles = this.form.detalles.filter((x: ArticuloPedido) => x.articulo.trim());
    const payload = {
      departamento: this.txt(this.form.departamento), fecha: this.form.fecha, solicitante: this.txt(this.form.solicitante),
      detalles: detalles.map((x: ArticuloPedido) => ({ articulo: this.txt(x.articulo), unidad: this.txt(x.unidad), codigo: this.txt(x.codigo), cantidadPedido: Number(x.cantidadPedido), cantidadEntregada: Number(x.cantidadEntregada || 0), valorUnitario: Number(x.valorUnitario || 0) }))
    };
    this.guardando = true;
    this.api.crearPedido(payload).subscribe({
      next: pedido => {
        this.guardando = false;
        this.toast.exito('Pedido guardado. Ya puedes imprimirlo desde aquí o desde el historial.');
        this.formularioAbierto = false;
        this.form = this.nuevoFormulario();
        this.pedidoRecienGuardado = pedido;
        this.pedidos = [pedido, ...this.pedidos.filter(p => p.id !== pedido.id)]; // aparece en la tabla de inmediato
        this.cargar();
      },
      error: e => {
        this.guardando = false;
        const mensaje = e?.status === 403 ? 'Tu usuario no tiene permiso para registrar pedidos. Pide al administrador que revise tu rol.' : (e?.error?.error?.message || 'No se pudo guardar el pedido. Revisa tu conexión e inténtalo de nuevo.');
        this.toast.error(mensaje);
      }
    });
  }
  imprimir(pedido: any): void {
    const fecha = escaparImpresion(new Date(`${String(pedido.fecha).slice(0, 10)}T00:00:00`).toLocaleDateString('es-BO'));
    const lineas = pedido.detalles || [];
    const filas = lineas.map((item: any) => `<tr><td>${item.cantidadPedido}</td><td>${Number(item.cantidadEntregada) ? item.cantidadEntregada : ''}</td><td>${escaparImpresion(item.unidad)}</td><td class="left">${escaparImpresion(item.articulo)}</td><td>${escaparImpresion(item.codigo || '')}</td><td>${Number(item.valorUnitario) ? Number(item.valorUnitario).toFixed(2) : ''}</td><td>${Number(item.total) ? Number(item.total).toFixed(2) : ''}</td></tr>`).join('') + Array.from({ length: Math.max(0, 8 - lineas.length) }, () => '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('');
    const total = Number(pedido.totalBs || 0).toFixed(2);
    const cuerpo = `<main class="document"><header class="document-head"><div class="institution">CAJA DE SALUD<br>DE CAMINOS Y R.A.</div><h1>PEDIDO</h1><div class="brand">INTEGRA</div></header><div class="meta"><strong>PEDIDO POR DPTO.:</strong> ${escaparImpresion(pedido.departamento)}<span class="meta-right"><strong>FECHA:</strong> ${fecha}</span></div><table class="grid"><thead><tr><th colspan="2">CANTIDAD</th><th rowspan="2" style="width:12%">UNIDAD<br>O PIEZA</th><th rowspan="2" style="width:33%">ARTÍCULO</th><th rowspan="2" style="width:10%">CÓDIGO</th><th>VALOR</th><th rowspan="2" style="width:12%">TOTAL</th></tr><tr><th style="width:9%">PEDIDO</th><th style="width:9%">ENTREGADO</th><th style="width:12%">UNITARIO</th></tr></thead><tbody>${filas}</tbody><tfoot><tr><td colspan="6" class="left">TOTAL BS</td><td>${total}</td></tr></tfoot></table><div class="signatures"><div><div class="signature"></div><div class="signature-label">NOMBRE Y FIRMA<br>SOLICITANTE: ${escaparImpresion(pedido.solicitante)}</div></div><div><div class="signature"></div><div class="signature-label">APROBADO<br>JEFE INMEDIATO SUPERIOR</div></div><div><div class="signature"></div><div class="signature-label">AUTORIZADO</div></div><div><div class="signature"></div><div class="signature-label">NOMBRE Y FIRMA<br>RECIBÍ CONFORME</div></div></div></main>`;
    imprimirDocumento('Pedido de Enfermería', cuerpo, 'portrait');
    this.pedidoRecienGuardado = null;
  }
}
