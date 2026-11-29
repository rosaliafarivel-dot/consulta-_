import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import * as L from 'leaflet';
import { Ambulancia, TipoAmbulancia, EstadoAmbulancia } from '../../../core/models/ambulancia.model';
import { Establecimiento } from '../../../core/models/medico.model';
import { AmbulanciaService } from '../../../core/services/ambulancia.service';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';
import { centroDeSede } from '../../../core/utils/mapa-regional.util';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';

const ICONO_AMBULANCIA = L.divIcon({
  html: '<div style="background:#C62828;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"><span style="color:#fff;font-size:14px;">🚑</span></div>',
  className: '',
  iconSize: [26, 26],
  iconAnchor: [13, 13]
});

const FORM_VACIO = {
  amb_placa: '',
  amb_marca: '',
  amb_modelo: '',
  amb_anio: new Date().getFullYear(),
  amb_tipo: 'basica' as TipoAmbulancia,
  amb_establecimiento_id: 0,
  amb_estado: 'disponible' as EstadoAmbulancia,
  amb_numero_chasis: '',
  amb_numero_motor: '',
  amb_capacidad_pacientes: 1,
  amb_equipamiento: '',
  amb_kilometraje: null as number | null,
  amb_fecha_adquisicion: '',
  amb_fecha_ultimo_mantenimiento: '',
  amb_fecha_proximo_mantenimiento: ''
};

@Component({
  standalone: false,
  selector: 'app-ambulancias-flota',
  templateUrl: './flota.page.html',
  styleUrls: ['./flota.page.scss']
})
export class FlotaPage implements OnInit, OnDestroy {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'detalle' | 'nuevo' | 'mapa' = 'listado';

  ambulancias: Ambulancia[] = [];
  establecimientos: Establecimiento[] = [];
  terminoBusqueda = '';
  filasFiltradas: Ambulancia[] = [];
  seleccionada: Ambulancia | null = null;

  form = { ...FORM_VACIO };

  formUbicacion = { lat: null as number | null, lng: null as number | null };
  actualizandoUbicacion = false;

  private mapaFlota: L.Map | null = null;
  private mapaDetalle: L.Map | null = null;
  private accionInicialAplicada = false;

  constructor(
    private ambulanciaService: AmbulanciaService,
    private establecimientoService: EstablecimientoService,
    private authService: AuthService,
    private toastService: ToastService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.establecimientoService.listarEstablecimientos().subscribe(lista => this.establecimientos = lista);
  }

  ngOnDestroy(): void {
    this.destruirMapas();
  }

  private cargar(): void {
    this.ambulanciaService.listar().subscribe(lista => {
      this.ambulancias = lista;
      this.filtrar();
      this.cargando = false;
      if (!this.accionInicialAplicada) {
        const placaInicial = this.route.snapshot.queryParamMap.get('placa')?.trim().toUpperCase();
        if (placaInicial) {
          const encontrada = lista.find(a => a.amb_placa.toUpperCase() === placaInicial);
          if (encontrada) setTimeout(() => this.verDetalle(encontrada), 0);
        } else if (this.route.snapshot.queryParamMap.get('nueva') === '1') {
          setTimeout(() => this.abrirNuevo(), 0);
        }
        this.accionInicialAplicada = true;
      }
      // Entrada directa por /ambulancias/rastreo (menú "Rastreo"): abre el
      // mapa de una vez, sin pasar antes por el listado.
      if (this.route.snapshot.data['vistaInicial'] === 'mapa') {
        this.verMapa();
      }
    });
  }

  filtrar(evento?: Event): void {
    if (evento) {
      this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    }
    const t = this.terminoBusqueda;
    this.filasFiltradas = this.ambulancias.filter(a =>
      !t || a.amb_placa.toLowerCase().includes(t) || a.amb_marca.toLowerCase().includes(t) || a.amb_modelo.toLowerCase().includes(t)
    );
  }

  nombreEstablecimiento(id: number): string {
    return this.establecimientos.find(e => e.stb_id === id)?.stb_nombre ?? '—';
  }

  colorEstado(estado: EstadoAmbulancia): string {
    return ({ disponible: 'success', en_servicio: 'primary', mantenimiento: 'warning', fuera_servicio: 'danger' } as const)[estado];
  }

  abrirNuevo(): void {
    this.destruirMapas();
    this.form = { ...FORM_VACIO, amb_establecimiento_id: this.establecimientos[0]?.stb_id ?? 0 };
    this.vista = 'nuevo';
  }

  verDetalle(a: Ambulancia): void {
    this.seleccionada = a;
    this.formUbicacion = { lat: a.amb_ubicacion_lat, lng: a.amb_ubicacion_lng };
    this.vista = 'detalle';
    setTimeout(() => this.inicializarMapaDetalle(), 50);
  }

  volver(): void {
    this.destruirMapas();
    this.vista = 'listado';
    this.seleccionada = null;
  }

  verMapa(): void {
    this.vista = 'mapa';
    setTimeout(() => this.inicializarMapaFlota(), 50);
  }

  private destruirMapas(): void {
    this.mapaFlota?.remove();
    this.mapaFlota = null;
    this.mapaDetalle?.remove();
    this.mapaDetalle = null;
  }

  private inicializarMapaFlota(): void {
    if (this.mapaFlota) { this.mapaFlota.remove(); this.mapaFlota = null; }
    const contenedor = document.getElementById('mapa-flota');
    if (!contenedor) return;

    const conUbicacion = this.ambulancias.filter(a => a.amb_ubicacion_lat != null && a.amb_ubicacion_lng != null);
    const centroRegional = centroDeSede(this.authService.obtenerEstablecimientoOperacion());
    const primera = conUbicacion[0];
    const centro: [number, number] = centroRegional ?? (primera
      ? [primera.amb_ubicacion_lat as number, primera.amb_ubicacion_lng as number]
      : [-17, -65]);

    this.mapaFlota = L.map(contenedor).setView(centro, centroRegional || primera ? 12 : 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(this.mapaFlota);

    conUbicacion.forEach(a => {
      L.marker([a.amb_ubicacion_lat as number, a.amb_ubicacion_lng as number], { icon: ICONO_AMBULANCIA })
        .addTo(this.mapaFlota as L.Map)
        .bindPopup(`<strong>${a.amb_placa}</strong><br>${a.amb_marca} ${a.amb_modelo}<br>Estado: ${a.amb_estado.replace('_', ' ')}<br>Actualizado: ${a.amb_ubicacion_actualizada_en ? new Date(a.amb_ubicacion_actualizada_en).toLocaleString() : '—'}`);
    });

    if (!centroRegional && conUbicacion.length > 1) {
      this.mapaFlota.fitBounds(conUbicacion.map(a => [a.amb_ubicacion_lat as number, a.amb_ubicacion_lng as number]) as [number, number][], { padding: [30, 30] });
    }
  }

  private inicializarMapaDetalle(): void {
    if (this.mapaDetalle) { this.mapaDetalle.remove(); this.mapaDetalle = null; }
    const contenedor = document.getElementById('mapa-detalle');
    const a = this.seleccionada;
    if (!contenedor || !a || a.amb_ubicacion_lat == null || a.amb_ubicacion_lng == null) return;

    this.mapaDetalle = L.map(contenedor).setView([a.amb_ubicacion_lat, a.amb_ubicacion_lng], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(this.mapaDetalle);
    L.marker([a.amb_ubicacion_lat, a.amb_ubicacion_lng], { icon: ICONO_AMBULANCIA }).addTo(this.mapaDetalle);
  }

  actualizarUbicacion(): void {
    if (!this.seleccionada || this.formUbicacion.lat == null || this.formUbicacion.lng == null) {
      this.toastService.advertencia('Ingresa latitud y longitud');
      return;
    }
    this.actualizandoUbicacion = true;
    this.ambulanciaService.actualizarUbicacion(this.seleccionada.amb_id, this.formUbicacion.lat, this.formUbicacion.lng).subscribe({
      next: actualizada => {
        this.actualizandoUbicacion = false;
        this.seleccionada = actualizada;
        this.cargar();
        this.toastService.exito('Ubicación actualizada');
        setTimeout(() => this.inicializarMapaDetalle(), 50);
      },
      error: err => {
        this.actualizandoUbicacion = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la ubicación');
      }
    });
  }

  guardar(): void {
    if (!this.form.amb_placa || !this.form.amb_marca || !this.form.amb_modelo || !this.form.amb_establecimiento_id) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    const datos = {
      ...this.form,
      amb_equipamiento: this.form.amb_equipamiento.split(',').map(s => s.trim()).filter(Boolean),
      amb_fecha_adquisicion: this.form.amb_fecha_adquisicion || null,
      amb_fecha_ultimo_mantenimiento: this.form.amb_fecha_ultimo_mantenimiento || null,
      amb_fecha_proximo_mantenimiento: this.form.amb_fecha_proximo_mantenimiento || null,
      amb_numero_chasis: this.form.amb_numero_chasis || null,
      amb_numero_motor: this.form.amb_numero_motor || null,
    };
    this.ambulanciaService.crear(datos as any).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Ambulancia registrada correctamente');
        this.cargar();
        this.volver();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la ambulancia');
      }
    });
  }

  cambiarEstado(estado: EstadoAmbulancia): void {
    if (!this.seleccionada) return;
    this.ambulanciaService.actualizar(this.seleccionada.amb_id, { amb_estado: estado }).subscribe({
      next: actualizada => {
        this.seleccionada = actualizada;
        this.cargar();
        this.toastService.exito('Estado actualizado');
      },
      error: () => this.toastService.error('No se pudo actualizar el estado')
    });
  }
}
