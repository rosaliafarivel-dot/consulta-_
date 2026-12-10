import { Injectable } from '@angular/core';
import { Subscription } from 'rxjs';
import { VehiculoService } from './vehiculo.service';

@Injectable({ providedIn: 'root' })
export class RastreoVehiculoService {
  private watchId: number | null = null;
  private vehiculoId: number | null = null;
  private ultimaActualizacion = 0;
  private solicitud: Subscription | null = null;

  constructor(private vehiculos: VehiculoService) {}

  iniciar(vehiculoId: number, alError: (mensaje: string) => void): void {
    this.detener();
    if (!navigator.geolocation) {
      alError('Este navegador no ofrece acceso al GPS');
      return;
    }
    this.vehiculoId = vehiculoId;
    this.watchId = navigator.geolocation.watchPosition(
      posicion => {
        if (Date.now() - this.ultimaActualizacion < 5000 || this.solicitud) return;
        this.ultimaActualizacion = Date.now();
        this.solicitud = this.vehiculos.actualizarUbicacionVehiculo(
          vehiculoId, posicion.coords.latitude, posicion.coords.longitude
        ).subscribe({
          error: () => { this.solicitud = null; },
          complete: () => { this.solicitud = null; }
        });
      },
      error => alError(error.code === error.PERMISSION_DENIED
        ? 'Permite el acceso a la ubicación del navegador para iniciar el rastreo'
        : 'No se pudo obtener la ubicación GPS'),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );
  }

  detener(vehiculoId?: number): void {
    if (vehiculoId && this.vehiculoId !== vehiculoId) return;
    if (this.watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
    this.vehiculoId = null;
    this.solicitud?.unsubscribe();
    this.solicitud = null;
    this.ultimaActualizacion = 0;
  }
}
