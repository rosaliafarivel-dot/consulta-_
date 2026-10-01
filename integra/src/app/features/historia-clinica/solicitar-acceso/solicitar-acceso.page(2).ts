import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import qrcode from 'qrcode-generator';
import { Asegurado } from '../../../core/models/asegurado.model';
import { AseguradoService } from '../../../core/services/asegurado.service';
import { AuthService } from '../../../core/services/auth.service';
import { DataService } from '../../../core/services/data.service';
import { HistoriaClinicaService } from '../../../core/services/historia-clinica.service';

type Estado = 'generando' | 'esperando' | 'expirado' | 'sin_paciente';

interface Establecimiento {
  stb_id: number;
  stb_nombre: string;
}

const DURACION_SEGUNDOS = 90;
const MENSAJE_QR = 'autorizar consulta medica';

@Component({
  standalone: false,
  selector: 'app-solicitar-acceso',
  templateUrl: './solicitar-acceso.page.html',
  styleUrls: ['./solicitar-acceso.page.scss'],
})
export class SolicitarAccesoPage implements OnInit, OnDestroy {
  estado: Estado = 'generando';
  paciente: Asegurado | null = null;
  medicoNombre = '';
  rolNombre = '';
  hospital = '';
  motivo = 'Consulta externa';
  sessionId = '';
  codigo = '';
  qrDataUri = '';
  segundosRestantes = DURACION_SEGUNDOS;

  /** Reconfirmación de CI: gate de "verificación física de identidad" antes de otorgar. */
  ciConfirmacion = '';
  errorOtorgar = '';
  otorgando = false;

  private aseguradoId = 0;
  private consentimientoId: number | null = null;
  private countdownHandle: ReturnType<typeof setInterval> | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private aseguradoService: AseguradoService,
    private authService: AuthService,
    private dataService: DataService,
    private historiaClinicaService: HistoriaClinicaService,
  ) {}

  ngOnInit(): void {
    const idParam = Number(this.route.snapshot.queryParamMap.get('id') ?? 0);
    this.aseguradoId = Number.isFinite(idParam) && idParam > 0 ? idParam : 0;

    const sesion = this.authService.obtenerSesion();
    this.medicoNombre = sesion ? `${sesion.usuario.srs_nombre} ${sesion.usuario.srs_apellido}` : 'Médico';
    this.rolNombre = sesion?.rol.rls_nombre ?? '';

    this.dataService.cargarLista<Establecimiento>('establecimientos', 'establecimientos').subscribe(lista => {
      const est = lista.find(e => e.stb_id === sesion?.usuario.srs_establecimiento_id);
      this.hospital = est?.stb_nombre ?? 'Establecimiento no asignado';
    });

    // Sin un asegurado explícitamente identificado (p.ej. vía búsqueda en CI) no se
    // procede: ya no se elige uno al azar del padrón. El operador debe volver a
    // buscar/seleccionar un paciente real antes de poder solicitar autorización.
    if (!this.aseguradoId) {
      this.estado = 'sin_paciente';
      return;
    }

    this.aseguradoService.buscarPorId(this.aseguradoId).subscribe(a => this.paciente = a ?? null);
    this.generarSolicitud();
  }

  ngOnDestroy(): void {
    this.detenerCuentaRegresiva();
  }

  nombrePaciente(): string {
    if (!this.paciente) return '';
    return `${this.paciente.sgr_apellido_paterno} ${this.paciente.sgr_apellido_materno}, ${this.paciente.sgr_nombre}`;
  }

  generarSolicitud(): void {
    this.sessionId = `sol_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    this.codigo = Math.floor(100000 + Math.random() * 900000).toString();
    this.qrDataUri = this.generarQR(MENSAJE_QR);
    this.segundosRestantes = DURACION_SEGUNDOS;
    this.estado = 'esperando';
    this.consentimientoId = null;
    this.iniciarCuentaRegresiva();

    // Formaliza el flujo: se crea un registro real de consentimiento 'pendiente'
    // (tabla consentimientos_acceso) en vez de solo mostrar un QR sin persistir nada.
    if (this.aseguradoId) {
      this.historiaClinicaService.crearConsentimiento(this.aseguradoId, this.medicoNombre, 'consulta_externa')
        .subscribe(c => this.consentimientoId = c.cac_id);
    }
  }

  /** Habilita el botón "Otorgar" solo si el operador reconfirmó el CI real del asegurado
   *  (verificación física de identidad) — este es el "gate" que separa la solicitud
   *  (hecha por el mismo operador) del otorgamiento (que debe representar al paciente). */
  puedeOtorgar(): boolean {
    return !!this.paciente && this.ciConfirmacion.trim() === this.paciente.sgr_ci.trim();
  }

  // Sin app móvil real del paciente todavía (ni dispositivo/portal separado para el
  // paciente), este botón sigue sin ser una autorización remota real — eso queda como
  // mejora futura fuera del alcance de este pase. Lo que sí se endurece aquí: no se
  // puede otorgar sin un asegurado explícito, y el operador debe reconfirmar el CI del
  // paciente (verificación física en persona) antes de que el consentimiento se marque
  // 'otorgado' — el backend además valida ese CI contra el asegurado real.
  simularAutorizacionRecibida(): void {
    if (!this.aseguradoId || !this.consentimientoId || !this.puedeOtorgar()) {
      return;
    }

    this.detenerCuentaRegresiva();
    this.otorgando = true;
    this.errorOtorgar = '';

    this.historiaClinicaService.otorgarConsentimiento(this.consentimientoId, this.ciConfirmacion.trim()).subscribe({
      next: () => {
        this.otorgando = false;
        this.router.navigate(['/historia-clinica/ver'], { queryParams: { id: this.aseguradoId } });
      },
      error: err => {
        this.otorgando = false;
        this.errorOtorgar = err?.error?.error?.message ?? 'No se pudo otorgar el acceso. Verifique el CI ingresado.';
        this.iniciarCuentaRegresiva();
      }
    });
  }

  cancelar(): void {
    this.detenerCuentaRegresiva();
    this.router.navigateByUrl(this.aseguradoId ? '/historia-clinica/buscar' : '/landing');
  }

  private iniciarCuentaRegresiva(): void {
    this.detenerCuentaRegresiva();
    this.countdownHandle = setInterval(() => {
      this.segundosRestantes--;
      if (this.segundosRestantes <= 0) {
        this.detenerCuentaRegresiva();
        this.estado = 'expirado';
      }
    }, 1000);
  }

  private detenerCuentaRegresiva(): void {
    if (this.countdownHandle) {
      clearInterval(this.countdownHandle);
      this.countdownHandle = null;
    }
  }

  // QR real: codifica MENSAJE_QR de forma que cualquier lector estándar lo decodifique.
  private generarQR(texto: string): string {
    const qr = qrcode(0, 'M');
    qr.addData(texto);
    qr.make();
    const svg = qr.createSvgTag(8, 4);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
}
