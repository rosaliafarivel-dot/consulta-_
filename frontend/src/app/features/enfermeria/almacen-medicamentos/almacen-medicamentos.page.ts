import { Component, OnInit } from '@angular/core';
import { Almacen } from '../../../core/models/almacen.model';
import { AlmacenService } from '../../../core/services/almacen.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-enfermeria-almacen-medicamentos',
  templateUrl: './almacen-medicamentos.page.html',
  styleUrls: ['./almacen-medicamentos.page.scss']
})
export class AlmacenMedicamentosEnfermeriaPage implements OnInit {
  cargando = true;
  guardando = false;
  mostrarFormulario = false;
  almacenesEnfermeria: Almacen[] = [];
  codigoSugerido = '';

  formulario = { nombre: 'Almacén de Enfermería', ubicacion: '' };

  readonly pasos = [
    { numero: '1', titulo: 'Registrar medicamentos recibidos', detalle: 'Anota la cantidad, el lote y la fecha de vencimiento para controlar cada existencia.', ruta: '/almacenes/ingresos', accion: 'Registrar ingreso', icono: 'arrow-down-circle-outline' },
    { numero: '2', titulo: 'Enviar medicamentos a un área', detalle: 'Elige el servicio que recibirá los medicamentos y registra cuánto se envía.', ruta: '/almacenes/transferencias', accion: 'Distribuir medicamentos', icono: 'swap-horizontal-outline' },
    { numero: '3', titulo: 'Contar existencias cada mes', detalle: 'Programa un conteo para comparar los medicamentos que hay con los registrados.', ruta: '/almacenes/inventario', accion: 'Inventario mensual', icono: 'calendar-outline' }
  ];

  constructor(private almacenService: AlmacenService, private toastService: ToastService, private auth: AuthService) {}

  get soloEnfermeria(): boolean {
    return this.auth.obtenerRolActual()?.rls_codigo === 'enfermeria_exclusiva';
  }

  ngOnInit(): void {
    this.almacenService.listarTodos(this.soloEnfermeria).subscribe({
      next: almacenes => {
        this.almacenesEnfermeria = almacenes.filter(a => a.alm_tipo === 'enfermeria' && a.alm_activo);
        this.codigoSugerido = this.siguienteCodigo(almacenes);
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudieron cargar los almacenes. Actualiza la página e intenta de nuevo.');
      }
    });
  }

  private siguienteCodigo(almacenes: Almacen[]): string {
    const existentes = new Set(almacenes.map(a => a.alm_codigo.trim().toUpperCase()));
    let numero = 1;
    while (existentes.has(`ENF-ALM-${String(numero).padStart(2, '0')}`)) numero += 1;
    return `ENF-ALM-${String(numero).padStart(2, '0')}`;
  }

  registrarAlmacen(): void {
    const nombre = this.formulario.nombre.trim();
    const ubicacion = this.formulario.ubicacion.trim();
    if (!nombre || !ubicacion) {
      this.toastService.advertencia('Escribe el nombre y dónde estará ubicado el almacén.');
      return;
    }

    this.guardando = true;
    const datos: Omit<Almacen, 'alm_id'> = {
      alm_codigo: this.codigoSugerido,
      alm_nombre: nombre,
      alm_ubicacion: ubicacion,
      alm_tipo: 'enfermeria',
      alm_activo: true
    };

    this.almacenService.crearAlmacen(datos, this.soloEnfermeria).subscribe({
      next: almacen => {
        this.almacenesEnfermeria = [...this.almacenesEnfermeria, almacen];
        this.mostrarFormulario = false;
        this.guardando = false;
        this.toastService.exito('Almacén de Enfermería registrado.');
      },
      error: error => {
        this.guardando = false;
        this.toastService.error(error?.error?.error?.message || 'No se pudo registrar el almacén.');
      }
    });
  }
}
