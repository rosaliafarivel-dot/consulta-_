import { Component, OnInit } from '@angular/core';
import { LaboratorioService, EstudioLab } from '../../../core/services/laboratorio.service';

@Component({
  standalone: false,
  selector: 'app-catalogo-lab',
  templateUrl: './catalogo.page.html',
  styleUrls: ['./catalogo.page.scss']
})
export class CatalogoLabPage implements OnInit {

  estudios: EstudioLab[] = [];
  filtrados: EstudioLab[] = [];
  categorias: string[] = [];
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: EstudioLab | null = null;
  categoriaActiva = 'Todas';
  terminoBusqueda = '';
  guardado = false;

  form: Partial<EstudioLab> = {
    est_codigo: '',
    est_nombre: '',
    est_categoria: '',
    est_muestra: 'sangre',
    est_tiempo_horas: 24,
    est_activo: true
  };

  readonly muestras = ['sangre', 'orina', 'heces', 'esputo', 'líquido cefalorraquídeo'];

  readonly categoriasOpciones = [
    'Hematología', 'Bioquímica', 'Función renal', 'Función hepática',
    'Lípidos', 'Endocrinología', 'Inmunología', 'Microbiología', 'Uroanálisis'
  ];

  constructor(private labService: LaboratorioService) {}

  ngOnInit(): void {
    this.labService.listarCatalogo().subscribe(lista => {
      this.estudios = lista;
      this.categorias = ['Todas', ...new Set(lista.map(e => e.est_categoria))];
      this.aplicarFiltros();
      this.cargando = false;
    });
  }

  aplicarFiltros(): void {
    const t = this.terminoBusqueda.toLowerCase();
    this.filtrados = this.estudios.filter(e => {
      const porTermino = !t || e.est_nombre.toLowerCase().includes(t) || e.est_codigo.toLowerCase().includes(t);
      const porCategoria = this.categoriaActiva === 'Todas' || e.est_categoria === this.categoriaActiva;
      return porTermino && porCategoria;
    });
  }

  filtrar(evento: any): void {
    this.terminoBusqueda = evento.detail.value?.toLowerCase() ?? '';
    this.aplicarFiltros();
  }

  seleccionarCategoria(cat: string): void {
    this.categoriaActiva = cat;
    this.aplicarFiltros();
  }

  verDetalle(e: EstudioLab): void {
    this.seleccionado = { ...e };
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = { est_codigo: '', est_nombre: '', est_categoria: '', est_muestra: 'sangre', est_tiempo_horas: 24, est_activo: true };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardar(): void {
    const nuevo: EstudioLab = {
      est_id: this.estudios.length + 1,
      est_codigo: this.form.est_codigo!,
      est_nombre: this.form.est_nombre!,
      est_categoria: this.form.est_categoria!,
      est_muestra: this.form.est_muestra!,
      est_tiempo_horas: this.form.est_tiempo_horas!,
      est_activo: true
    };
    this.estudios = [...this.estudios, nuevo];
    this.categorias = ['Todas', ...new Set(this.estudios.map(e => e.est_categoria))];
    this.aplicarFiltros();
    this.guardado = true;
  }

  toggleActivo(): void {
    if (!this.seleccionado) return;
    const idx = this.estudios.findIndex(e => e.est_id === this.seleccionado!.est_id);
    if (idx >= 0) {
      this.estudios[idx] = { ...this.estudios[idx], est_activo: !this.estudios[idx].est_activo };
      this.seleccionado = { ...this.estudios[idx] };
      this.aplicarFiltros();
    }
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
    this.guardado = false;
  }

  formValido(): boolean {
    return !!(this.form.est_codigo && this.form.est_nombre && this.form.est_categoria);
  }

  iconoMuestra(tipo: string): string {
    return tipo === 'orina' ? 'beaker-outline' : 'water-outline';
  }

  activos(): number   { return this.estudios.filter(e => e.est_activo).length; }
  inactivos(): number { return this.estudios.filter(e => !e.est_activo).length; }
}
