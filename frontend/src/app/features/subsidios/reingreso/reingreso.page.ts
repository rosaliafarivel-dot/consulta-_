import { Component, DestroyRef, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ToastService } from '../../../shared/services/toast.service';
import { CertificadoReingreso, ReingresoService } from './reingreso.service';

@Component({
  standalone: false,
  selector: 'app-reingreso',
  templateUrl: './reingreso.page.html',
  styleUrls: ['./reingreso.page.scss'],
})
export class ReingresoPage implements OnInit, OnDestroy {
  readonly porPagina = 20;
  filas: CertificadoReingreso[] = [];
  total = 0;
  pagina = 1;
  busqueda = '';
  soloRegistrados = false;
  cargando = false;
  error = '';
  seleccionado: CertificadoReingreso | null = null;
  fechaReingreso = '';
  observacion = '';
  guardando = false;
  private consulta?: Subscription;

  @ViewChild('formulario', { read: ElementRef })
  set enfocarFormulario(elemento: ElementRef<HTMLFormElement> | undefined) {
    elemento?.nativeElement.focus();
  }

  constructor(
    private api: ReingresoService,
    private toast: ToastService,
    private destroyRef: DestroyRef,
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
  }

  cargar(pagina = 1): void {
    this.consulta?.unsubscribe();
    this.cargando = true;
    this.error = '';
    this.consulta = this.api.listar(this.busqueda.trim(), pagina, this.porPagina, this.soloRegistrados).subscribe({
      next: respuesta => {
        this.filas = respuesta.items;
        this.total = respuesta.total;
        this.pagina = respuesta.page;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.error = 'No se pudieron consultar los certificados de incapacidad.';
      },
    });
  }

  elegir(certificado: CertificadoReingreso): void {
    this.seleccionado = certificado;
    this.fechaReingreso = '';
    this.observacion = '';
  }

  get fechaMinima(): string {
    return this.seleccionado?.fechaInicio.slice(0, 10) ?? '';
  }

  registrar(): void {
    const certificado = this.seleccionado;
    if (!certificado || !this.fechaReingreso || this.fechaReingreso < this.fechaMinima || this.guardando) return;
    this.guardando = true;
    this.api.registrar(certificado.id, this.fechaReingreso, this.observacion).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.guardando = false;
        this.seleccionado = null;
        this.toast.exito('Reingreso registrado');
        this.cargar(this.pagina);
      },
      error: respuesta => {
        this.guardando = false;
        this.toast.error(respuesta.error?.error?.message ?? 'No se pudo registrar el reingreso');
      },
    });
  }
}
