import { Component, OnInit } from '@angular/core';
import { DataService } from '../../../core/services/data.service';
import { ColumnaTabla } from '../../../shared/components/data-table/data-table.component';

interface EquipoLab {
  eql_id: number;
  eql_codigo: string;
  eql_nombre: string;
  eql_marca: string;
  eql_modelo: string;
  eql_serie: string;
  eql_categoria: string;
  eql_ubicacion: string;
  eql_fecha_adquisicion: string;
  eql_fecha_ultimo_mantenimiento: string;
  eql_fecha_proximo_mantenimiento: string;
  eql_estado: 'operativo' | 'mantenimiento' | 'fuera_servicio';
}

@Component({
  standalone: false,
  selector: 'app-equipamiento',
  templateUrl: './equipamiento.page.html',
  styleUrls: ['./equipamiento.page.scss']
})
export class EquipamientoLabPage implements OnInit {
  cargando = true;
  equipos: EquipoLab[] = [];
  filtroCategoria = 'todos';
  filtroEstado = 'todos';

  readonly categorias: { valor: string; label: string }[] = [
    { valor: 'hematologia',       label: 'Hematología' },
    { valor: 'bioquimica',        label: 'Bioquímica' },
    { valor: 'microbiologia',     label: 'Microbiología' },
    { valor: 'uroanalis',         label: 'Uroanálisis' },
    { valor: 'biologia_molecular', label: 'Biología Molecular' },
    { valor: 'esterilizacion',    label: 'Esterilización' },
    { valor: 'general',           label: 'General' }
  ];

  readonly estados: { valor: string; label: string; color: string }[] = [
    { valor: 'operativo',      label: 'Operativo',      color: 'success' },
    { valor: 'mantenimiento',  label: 'Mantenimiento',  color: 'warning' },
    { valor: 'fuera_servicio', label: 'Fuera de servicio', color: 'danger' }
  ];

  columnas: ColumnaTabla[] = [
    { clave: 'eql_codigo',   titulo: 'Código' },
    { clave: 'eql_nombre',   titulo: 'Equipo' },
    { clave: 'eql_marca',    titulo: 'Marca' },
    { clave: 'eql_modelo',   titulo: 'Modelo' },
    { clave: '_categoria',   titulo: 'Categoría' },
    { clave: 'eql_ubicacion', titulo: 'Ubicación' },
    { clave: 'eql_fecha_ultimo_mantenimiento',  titulo: 'Últ. Mantenimiento' },
    { clave: 'eql_fecha_proximo_mantenimiento', titulo: 'Próx. Mantenimiento' },
    { clave: '_estado',      titulo: 'Estado' }
  ];

  constructor(private dataService: DataService) {}

  ngOnInit(): void {
    this.dataService.cargarLista<EquipoLab>('equipos-lab', 'equipos').subscribe(lista => {
      this.equipos = lista;
      this.cargando = false;
    });
  }

  get filas(): Record<string, any>[] {
    return this.equipos
      .filter(e => this.filtroCategoria === 'todos' || e.eql_categoria === this.filtroCategoria)
      .filter(e => this.filtroEstado === 'todos' || e.eql_estado === this.filtroEstado)
      .map(e => ({
        ...e,
        _categoria: this.categorias.find(c => c.valor === e.eql_categoria)?.label ?? e.eql_categoria,
        _estado:    this.estados.find(s => s.valor === e.eql_estado)?.label ?? e.eql_estado
      }));
  }

  colorEstado(estado: string): string {
    return this.estados.find(s => s.valor === estado)?.color ?? 'medium';
  }

  get resumen() {
    return {
      total:         this.equipos.length,
      operativos:    this.equipos.filter(e => e.eql_estado === 'operativo').length,
      mantenimiento: this.equipos.filter(e => e.eql_estado === 'mantenimiento').length,
      fueraServicio: this.equipos.filter(e => e.eql_estado === 'fuera_servicio').length
    };
  }
}
