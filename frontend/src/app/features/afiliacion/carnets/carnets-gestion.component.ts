import { Component, DestroyRef, Input, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BitacoraCarnets, CarnetsService, FirmaRegionalCarnet, formatearNumeroEmision } from './carnets.service';

@Component({
  standalone: false,
  selector: 'app-carnets-gestion',
  templateUrl: './carnets-gestion.component.html',
  styleUrls: ['./carnets-gestion.component.scss'],
})
export class CarnetsGestionComponent implements OnInit {
  @Input({ required: true }) modo!: 'bitacora' | 'firmas';
  readonly numeroEmision = formatearNumeroEmision;
  bitacora: BitacoraCarnets | null = null;
  regiones: { regional: string; jefeMedico: string | null }[] = [];
  regional = '';
  nombre = '';
  imagen: File | null = null;
  vistaFirma = '';
  private seleccionImagen = 0;
  configuracion: FirmaRegionalCarnet | null = null;
  cargando = false;
  error = '';
  guardado = false;

  constructor(private api: CarnetsService, private destroyRef: DestroyRef) {}

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.limpiarImagen());
    if (this.modo === 'bitacora') this.cargarBitacora();
    else this.cargarRegiones();
  }

  cargarBitacora(gestion?: number, pagina = 1): void {
    this.cargando = true;
    this.error = '';
    this.api.bitacora(gestion, pagina).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: bitacora => { this.bitacora = bitacora; this.cargando = false; },
      error: () => this.fallar('No se pudo consultar la bitácora'),
    });
  }

  cargarRegiones(): void {
    this.cargando = true;
    this.error = '';
    this.api.regionesConFirma().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: regiones => { this.regiones = regiones; this.cargando = false; },
      error: () => this.fallar('No se pudieron cargar las regionales'),
    });
  }

  elegirRegional(regional: string): void {
    this.regional = regional;
    this.nombre = '';
    this.limpiarImagen();
    this.configuracion = null;
    this.error = '';
    this.guardado = false;
    this.cargando = true;
    this.api.firmaRegional(regional).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: firma => {
        this.configuracion = firma;
        this.nombre = firma?.jefeMedico ?? '';
        this.cargando = false;
      },
      error: () => this.fallar('No se pudo cargar la firma regional'),
    });
  }

  async elegirImagen(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    this.limpiarImagen();
    const seleccion = this.seleccionImagen;
    this.guardado = false;
    this.error = '';
    if (!archivo) return;
    if (!['image/png', 'image/jpeg'].includes(archivo.type) || archivo.size > 1024 * 1024) {
      this.error = 'Seleccione una imagen PNG o JPEG de hasta 1 MB';
      return;
    }
    const url = URL.createObjectURL(archivo);
    const imagen = new Image();
    try {
      imagen.src = url;
      await imagen.decode();
      if (seleccion === this.seleccionImagen) {
        this.imagen = archivo;
        this.vistaFirma = url;
      }
    } catch {
      if (seleccion === this.seleccionImagen) this.error = 'La imagen seleccionada no se pudo abrir';
    } finally {
      if (this.vistaFirma !== url) URL.revokeObjectURL(url);
    }
  }

  guardar(): void {
    const nombre = this.nombre.trim();
    if (!this.regional || !nombre || !this.imagen || this.cargando) return;
    this.cargando = true;
    this.error = '';
    this.api.guardarFirma(this.regional, nombre, this.imagen).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: firma => {
        this.configuracion = firma;
        this.guardado = true;
        this.limpiarImagen();
        this.cargando = false;
      },
      error: () => this.fallar('No se pudo guardar la firma regional'),
    });
  }

  private limpiarImagen(): void {
    this.seleccionImagen++;
    if (this.vistaFirma) URL.revokeObjectURL(this.vistaFirma);
    this.vistaFirma = '';
    this.imagen = null;
  }

  private fallar(mensaje: string): void {
    this.error = mensaje;
    this.cargando = false;
  }
}
