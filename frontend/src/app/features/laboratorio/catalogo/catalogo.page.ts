import { Component, OnInit } from '@angular/core';
import { LaboratorioService, EstudioLab } from '../../../core/services/laboratorio.service';

type FiltroEstado = 'todos' | 'activo' | 'inactivo';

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
  errorCarga = false;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: EstudioLab | null = null;
  categoriaActiva = 'Todas';
  terminoBusqueda = '';
  estadoActivo: FiltroEstado = 'todos';
  pagina = 1;
  readonly porPagina = 10;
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

  private readonly categoriasBase = [
    'Hematología', 'Bioquímica', 'Función renal', 'Función hepática',
    'Lípidos', 'Endocrinología', 'Inmunología', 'Microbiología', 'Uroanálisis'
  ];

  constructor(private labService: LaboratorioService) {}

  ngOnInit(): void { this.cargarCatalogo(); }

  cargarCatalogo(): void {
    this.cargando = true;
    this.errorCarga = false;
    this.labService.listarCatalogo().subscribe({
      next: estudios => {
        this.estudios = estudios;
        this.actualizarCategorias();
        this.aplicarFiltros();
        this.cargando = false;
      },
      error: () => {
        this.errorCarga = true;
        this.cargando = false;
      }
    });
  }

  private aplicarFiltros(): void {
    const palabras = this.normalizar(this.terminoBusqueda).split(/\s+/).filter(Boolean);
    this.filtrados = this.estudios.filter(e => {
      const porCategoria = this.categoriaActiva === 'Todas' || e.est_categoria === this.categoriaActiva;
      const porEstado = this.estadoActivo === 'todos' || e.est_activo === (this.estadoActivo === 'activo');
      if (!porCategoria || !porEstado) return false;
      const texto = this.normalizar(`${e.est_codigo} ${e.est_nombre}`);
      return palabras.every(palabra => texto.includes(palabra));
    });
    this.pagina = Math.min(this.pagina, Math.max(1, Math.ceil(this.filtrados.length / this.porPagina)));
  }

  filtrar(termino: string): void {
    this.terminoBusqueda = termino;
    this.pagina = 1;
    this.aplicarFiltros();
  }

  seleccionarCategoria(cat: string): void {
    this.categoriaActiva = cat;
    this.pagina = 1;
    this.aplicarFiltros();
  }

  seleccionarEstado(estado: FiltroEstado): void {
    this.estadoActivo = estado;
    this.pagina = 1;
    this.aplicarFiltros();
  }

  get categoriasOpciones(): string[] {
    return [...new Set([...this.categoriasBase, ...this.categorias])].sort((a, b) => a.localeCompare(b, 'es'));
  }

  private actualizarCategorias(): void {
    this.categorias = [...new Set(this.estudios.map(e => e.est_categoria).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'es'));
  }

  private normalizar(texto: string): string {
    return texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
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
    if (!this.formValido()) return;
    const nuevo: EstudioLab = {
      est_id: 1 + this.estudios.reduce((mayor, estudio) => Math.max(mayor, estudio.est_id), 0),
      est_codigo: this.form.est_codigo!.trim(),
      est_nombre: this.form.est_nombre!.trim(),
      est_categoria: this.form.est_categoria!,
      est_muestra: this.form.est_muestra!,
      est_tiempo_horas: this.form.est_tiempo_horas!,
      est_activo: true
    };
    this.estudios = [nuevo, ...this.estudios];
    this.categoriaActiva = 'Todas';
    this.estadoActivo = 'todos';
    this.terminoBusqueda = '';
    this.pagina = 1;
    this.actualizarCategorias();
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
    return !!(this.form.est_codigo?.trim() && this.form.est_nombre?.trim() && this.form.est_categoria);
  }

  iconoMuestra(tipo: string): string {
    return tipo === 'orina' ? 'beaker-outline' : 'water-outline';
  }

  activos(): number   { return this.estudios.filter(e => e.est_activo).length; }
  inactivos(): number { return this.estudios.filter(e => !e.est_activo).length; }
}
