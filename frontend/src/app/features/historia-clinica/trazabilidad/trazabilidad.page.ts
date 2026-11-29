import { Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HistoriaClinicaService, EventoTrazabilidad } from '../../../core/services/historia-clinica.service';

const TIPOS_EVENTO = {
  acceso: { etiqueta: 'Acceso', icono: 'log-in-outline' },
  modificacion: { etiqueta: 'Modificación', icono: 'create-outline' },
  eliminacion: { etiqueta: 'Eliminación', icono: 'trash-outline' },
  exportacion: { etiqueta: 'Exportación', icono: 'download-outline' },
  error: { etiqueta: 'Error', icono: 'alert-circle-outline' },
};

type FiltroTipo = 'todos' | EventoTrazabilidad['tipo'];

@Component({ standalone: false, selector: 'app-trazabilidad', templateUrl: './trazabilidad.page.html', styleUrls: ['./trazabilidad.page.scss'] })
export class TrazabilidadPage implements OnInit {
  eventos: EventoTrazabilidad[] = [];
  filtrados: EventoTrazabilidad[] = [];
  filtroTipo: FiltroTipo = 'todos';
  termino = '';
  cargando = true;
  errorCarga = false;
  pagina = 1;
  readonly porPagina = 10;
  readonly tipos = TIPOS_EVENTO;
  readonly filtros: FiltroTipo[] = ['todos', 'acceso', 'modificacion', 'eliminacion', 'exportacion', 'error'];

  constructor(private hcService: HistoriaClinicaService, private destroyRef: DestroyRef) {}

  ngOnInit(): void { this.cargarEventos(); }

  cargarEventos(): void {
    this.cargando = true;
    this.errorCarga = false;
    this.hcService.listarTrazabilidad().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: eventos => {
        this.eventos = [...eventos].sort((a, b) =>
          b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora) || b.id - a.id);
        this.aplicarFiltros();
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.errorCarga = true;
      },
    });
  }

  cambiarFiltro(tipo: FiltroTipo): void {
    this.filtroTipo = tipo;
    this.aplicarFiltros();
  }

  cambiarTermino(valor: string): void {
    this.termino = valor;
    this.aplicarFiltros();
  }

  cambiarPagina(pagina: number, tabla: HTMLElement): void {
    this.pagina = pagina;
    tabla.scrollTop = 0;
  }

  private aplicarFiltros(): void {
    const palabras = this.normalizar(this.termino).split(/\s+/).filter(Boolean);
    this.pagina = 1;
    this.filtrados = this.eventos.filter(evento => {
      if (this.filtroTipo !== 'todos' && this.filtroTipo !== evento.tipo) return false;
      if (!palabras.length) return true;
      const fechaVisible = evento.fecha.split('-').reverse().join('/');
      const texto = this.normalizar([
        evento.accion, evento.modulo, evento.detalle, evento.usuario, evento.ip,
        evento.fecha, fechaVisible, evento.hora, this.tipos[evento.tipo]?.etiqueta ?? evento.tipo,
      ].join(' '));
      return palabras.every(palabra => texto.includes(palabra));
    });
  }

  private normalizar(texto: string): string {
    return texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  }
}
