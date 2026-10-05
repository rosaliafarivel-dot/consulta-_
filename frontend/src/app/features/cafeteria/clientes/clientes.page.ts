import { Component, OnInit } from '@angular/core';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CafCliente } from '../../../core/models/cafeteria.model';

/** Clientes frecuentes: 1 punto por cada 10 Bs de compra. */
@Component({
  standalone: false,
  selector: 'app-clientes-caf',
  templateUrl: './clientes.page.html',
  styleUrls: ['./clientes.page.scss']
})
export class ClientesCafPage implements OnInit {
  cargando = true;
  clientes: CafCliente[] = [];
  busqueda = '';
  private temporizador?: ReturnType<typeof setTimeout>;

  formVisible = false;
  editandoId: number | null = null;
  form = { cli_nombre: '', cli_apellido: '', cli_telefono: '', cli_email: '' };
  guardando = false;

  constructor(private cafService: CafeteriaService, private toast: ToastService) {}

  ngOnInit(): void { this.buscar(); }

  /** Espera a que se deje de escribir antes de consultar. */
  alEscribir(): void {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.buscar(), 300);
  }

  buscar(): void {
    this.cargando = true;
    this.cafService.buscarClientes(this.busqueda.trim()).subscribe({
      next: c => { this.clientes = c; this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudieron cargar los clientes'); }
    });
  }

  nuevo(): void {
    this.editandoId = null;
    this.form = { cli_nombre: '', cli_apellido: '', cli_telefono: '', cli_email: '' };
    this.formVisible = true;
  }

  editar(c: CafCliente): void {
    this.editandoId = c.cli_id;
    this.form = { cli_nombre: c.cli_nombre, cli_apellido: c.cli_apellido ?? '', cli_telefono: c.cli_telefono ?? '', cli_email: c.cli_email ?? '' };
    this.formVisible = true;
  }

  guardar(): void {
    if (!this.form.cli_nombre.trim()) { this.toast.advertencia('El nombre es obligatorio'); return; }
    this.guardando = true;
    const datos = {
      cli_nombre: this.form.cli_nombre.trim(),
      cli_apellido: this.form.cli_apellido.trim() || null,
      cli_telefono: this.form.cli_telefono.trim() || null,
      cli_email: this.form.cli_email.trim() || null
    };
    const peticion = this.editandoId ? this.cafService.actualizarCliente(this.editandoId, datos) : this.cafService.crearCliente(datos);
    peticion.subscribe({
      next: () => { this.guardando = false; this.toast.exito(this.editandoId ? 'Cliente actualizado' : 'Cliente registrado'); this.formVisible = false; this.buscar(); },
      error: err => { this.guardando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar el cliente'); }
    });
  }
}
