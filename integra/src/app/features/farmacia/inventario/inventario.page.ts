import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { map } from 'rxjs/operators';
import { Inventario, Medicamento } from '../../../core/models/farmacia.model';
import { FarmaciaService } from '../../../core/services/farmacia.service';

interface InventarioDetalle extends Inventario { medicamento?: Medicamento; alertaStock: boolean; }

@Component({
  standalone: false,
  selector: 'app-inventario',
  templateUrl: './inventario.page.html',
  styleUrls: ['./inventario.page.scss']
})
export class InventarioPage implements OnInit {
  inventario: InventarioDetalle[] = [];
  cargando = true;
  filtro: 'todos' | 'alerta' = 'todos';
  terminoBusqueda = '';

  constructor(private farmaciaService: FarmaciaService) {}

  ngOnInit(): void {
    combineLatest([
      this.farmaciaService.listarInventario(),
      this.farmaciaService.listarMedicamentos()
    ]).pipe(
      map(([inventarios, medicamentos]) =>
        inventarios.map(inv => ({
          ...inv,
          medicamento: medicamentos.find(m => m.mdm_id === inv.nvn_medicamento_id),
          alertaStock: inv.nvn_existencia <= inv.nvn_stock_minimo
        }))
      )
    ).subscribe(lista => {
      this.inventario = lista;
      this.cargando = false;
    });
  }

  get listaFiltrada(): InventarioDetalle[] {
    let lista = this.filtro === 'alerta' ? this.inventario.filter(i => i.alertaStock) : this.inventario;
    const termino = this.terminoBusqueda.trim().toLowerCase();
    if (termino) {
      lista = lista.filter(i =>
        i.medicamento?.mdm_nombre_comercial.toLowerCase().includes(termino) ||
        i.medicamento?.mdm_principio_activo.toLowerCase().includes(termino)
      );
    }
    return lista;
  }

  totalAlertas(): number { return this.inventario.filter(i => i.alertaStock).length; }

  porcentajeStock(item: InventarioDetalle): number {
    return Math.min(Math.round((item.nvn_existencia / item.nvn_stock_maximo) * 100), 100);
  }
}
