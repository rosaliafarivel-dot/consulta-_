import {
  VisorPdfDocumento,
  abrirVisorEnPestana,
  crearVisorPdf,
  descargarVisorPdf,
  revocarVisorPdf,
} from '../../../core/utils/pdf-visor.util';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { forkJoin, of, Subscription } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Baja, Paciente } from '../../../core/models/persona.model';
import { Interconsulta } from '../../../core/models/clinico.model';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { PadronService } from '../../../core/services/padron.service';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { ConsultaExternaService, EstadoAfiliadoConsulta } from '../../../core/services/consulta-externa.service';
import { ToastService } from '../../../shared/services/toast.service';

interface DesafiliadoHistorialItem {
  personaId: number;
  nombreCompleto: string;
  ci: string;
  matricula: string | null;
  tipo: string;
  empresaNombre: string | null;
  causal: string;
  atencionesResumen: string;
  fechaBaja: string | null;
  estadoEtiqueta: string;
  enCesantia: boolean;
  paciente?: Paciente;
}

@Component({
  standalone: false,
  selector: 'app-admision',
  templateUrl: './admision.page.html',
  styleUrls: ['./admision.page.scss']
})
export class AdmisionPage implements OnInit, OnDestroy {
  terminoAfiliado = '';
  filtroRolAfiliado: 'BENEFICIARIO' | 'TODOS' | 'TITULAR' | 'DESAFILIADOS' = 'BENEFICIARIO';
  buscandoAfiliados = false;
  resultadosAfiliados: Paciente[] = [];
  resultadosDesafiliados: DesafiliadoHistorialItem[] = [];
  afiliadoSeleccionado: Paciente | null = null;
  estadoAfiliado: EstadoAfiliadoConsulta | null = null;
  cargandoEstadoAfiliado = false;
  visorPdf: VisorPdfDocumento | null = null;

  private estadoSub?: Subscription;

  constructor(
    private padron: PadronService,
    private consultaExternaSrv: ConsultaExternaService,
    private interconsultaService: InterconsultaService,
    private contexto: PacienteContextoService,
    private toastService: ToastService,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {}

  ngOnDestroy(): void {
    this.estadoSub?.unsubscribe();
    revocarVisorPdf(this.visorPdf);
  }

  ngOnInit(): void {
    this.cargarAfiliados();
  }

  alCambiarFiltroRol(rol: 'BENEFICIARIO' | 'TODOS' | 'TITULAR' | 'DESAFILIADOS'): void {
    this.filtroRolAfiliado = rol;
    this.afiliadoSeleccionado = null;
    this.estadoAfiliado = null;
    this.cargarAfiliados();
  }

  buscarEnAfiliaciones(): void {
    const q = this.terminoAfiliado.trim();
    if (q.length === 1) {
      this.toastService.advertencia('Ingrese al menos 2 caracteres (o deje vacío para listar todos).');
      return;
    }
    this.cargarAfiliados();
  }

  cargarAfiliados(): void {
    const q = this.terminoAfiliado.trim();
    this.buscandoAfiliados = true;
    this.afiliadoSeleccionado = null;
    this.estadoAfiliado = null;

    if (this.filtroRolAfiliado === 'DESAFILIADOS') {
      this.resultadosAfiliados = [];
      forkJoin({
        bajas: this.padron.listarBajas(q.length >= 2 ? { q } : {}).pipe(catchError(() => of([] as Baja[]))),
        sinCoberturaAtendidos: this.padron.buscarPacientes({
          ...(q.length >= 2 ? { q } : {}),
          derechosVigentes: false,
          conAtencionConsulta: true,
          limit: 50,
        }).pipe(catchError(() => of({ total: 0, page: 1, limit: 50, items: [] as Paciente[] }))),
      }).subscribe({
        next: ({ bajas, sinCoberturaAtendidos }) => {
          const mapa = new Map<number, DesafiliadoHistorialItem>();
          for (const p of sinCoberturaAtendidos.items) {
            const c = p.atencionesConsultaCount;
            const partesAtencion = c ? [
              c.citasAtendidas > 0 ? `${c.citasAtendidas} cita(s) atendida(s)` : '',
              c.notas > 0 ? `${c.notas} nota(s) clínica(s)` : '',
              c.carpetas > 0 ? `${c.carpetas} carpeta(s)` : '',
              c.derivaciones > 0 ? `${c.derivaciones} derivación(es)` : '',
            ].filter(Boolean) : [];
            mapa.set(p.id, {
              personaId: p.id,
              nombreCompleto: p.nombreCompleto,
              ci: `${p.numeroDocumento || 'S/D'}${p.complemento ? '-' + p.complemento : ''}`,
              matricula: p.matricula ?? null,
              tipo: p.rol === 'BENEFICIARIO' ? 'BENEFICIARIO' : 'TITULAR',
              empresaNombre: p.empleador?.razonSocial ?? null,
              causal: p.derechos?.motivo || 'Sin cobertura activa',
              atencionesResumen: partesAtencion.join(' · ') || 'Atendido en Consulta Externa',
              fechaBaja: null,
              estadoEtiqueta: 'Sin Cobertura / Desafiliado',
              enCesantia: false,
              paciente: p,
            });
          }
          for (const b of bajas) {
            const previo = mapa.get(b.baj_persona_id);
            if (!previo) continue;
            mapa.set(b.baj_persona_id, {
              ...previo,
              tipo: b.baj_tipo || previo.tipo,
              empresaNombre: b.empresa?.razonSocial || previo.empresaNombre,
              causal: b.causalEtiqueta || b.baj_causal || previo.causal,
              fechaBaja: b.baj_fecha_hecho_generador || b.baj_fecha_presentacion || previo.fechaBaja,
              estadoEtiqueta: b.enCesantia ? 'Baja en Cesantía' : (b.baj_estado === 'ANULADA' ? 'Baja Anulada' : 'Baja Registrada'),
              enCesantia: Boolean(b.enCesantia),
            });
          }
          this.resultadosDesafiliados = Array.from(mapa.values()).sort((a, b) => {
            if (a.fechaBaja && !b.fechaBaja) return -1;
            if (!a.fechaBaja && b.fechaBaja) return 1;
            if (a.fechaBaja && b.fechaBaja) return b.fechaBaja.localeCompare(a.fechaBaja);
            return a.nombreCompleto.localeCompare(b.nombreCompleto);
          });
          this.buscandoAfiliados = false;
        },
        error: () => {
          this.resultadosDesafiliados = [];
          this.buscandoAfiliados = false;
          this.toastService.error('No se pudo consultar el historial de desafiliados atendidos.');
        },
      });
      return;
    }

    this.resultadosDesafiliados = [];
    this.padron.buscarPacientes({
      ...(q.length >= 2 ? { q } : {}),
      ...(this.filtroRolAfiliado !== 'TODOS' ? { rol: this.filtroRolAfiliado } : {}),
      derechosVigentes: true,
      limit: 50,
    }).subscribe({
      next: res => {
        this.resultadosAfiliados = res.items;
        this.buscandoAfiliados = false;
      },
      error: () => {
        this.resultadosAfiliados = [];
        this.buscandoAfiliados = false;
        this.toastService.error('No se pudo consultar el padrón de Afiliaciones.');
      }
    });
  }

  seleccionarDesafiliado(item: DesafiliadoHistorialItem): void {
    if (item.paciente) {
      this.seleccionarAfiliado(item.paciente);
      return;
    }
    this.padron.obtenerPaciente(item.personaId).subscribe({
      next: p => this.seleccionarAfiliado(p),
      error: () => this.toastService.error('No se pudo cargar el detalle del asegurado desafiliado.'),
    });
  }

  seleccionarAfiliado(p: Paciente): void {
    this.afiliadoSeleccionado = p;
    this.estadoAfiliado = null;
    this.estadoSub?.unsubscribe();

    if (!p.derechos?.vigente) {
      this.contexto.establecerDesdePaciente(p);
      return;
    }

    this.cargandoEstadoAfiliado = true;
    this.estadoSub = this.consultaExternaSrv.obtenerEstadoAfiliado(p.id).subscribe({
      next: est => {
        this.estadoAfiliado = est;
        this.cargandoEstadoAfiliado = false;
        const ult = est.ultimaAtencionDiagnostico ?? null;
        this.contexto.establecerDesdePaciente(p, ult?.reservaId ?? null, ult?.especialidadId ?? null);
        if (ult) {
          this.contexto.actualizarAtencion({
            notaConsultaId: ult.notaId,
            diagnosticoId: ult.diagnosticoId ?? null,
          });
        }
      },
      error: () => {
        this.cargandoEstadoAfiliado = false;
        this.contexto.establecerDesdePaciente(p);
      }
    });
  }

  derivarAExterno(modo: 'EXTERNA' | 'TRANSFERENCIA' = 'EXTERNA'): void {
    const p = this.afiliadoSeleccionado;
    if (!p || !p.derechos?.vigente) return;
    const ult = this.estadoAfiliado?.ultimaAtencionDiagnostico ?? null;
    this.contexto.establecerDesdePaciente(p, ult?.reservaId ?? null, ult?.especialidadId ?? null);
    if (ult) {
      this.contexto.actualizarAtencion({
        notaConsultaId: ult.notaId,
        diagnosticoId: ult.diagnosticoId ?? null,
      });
    }
    void this.router.navigate(['/consulta-externa/interconsultas'], {
      queryParams: {
        nuevo: '1',
        modo,
        origenAdmision: '1',
        ...(ult?.especialidadId ? { origen: String(ult.especialidadId) } : {}),
      }
    });
  }

  abrirPdfDm11(interconsultaId: number, codigo?: string, tipoDerivacion?: Interconsulta['itc_tipo_derivacion']): void {
    this.interconsultaService.descargarHojaDerivacionPdf(interconsultaId).subscribe({
      next: resp => {
        const blob = resp.body;
        if (!blob) return;
        const etiqueta = codigo || `Derivacion_${interconsultaId}`;
        const titulo = tipoDerivacion === 'TRANSFERENCIA'
          ? `Hoja de Transferencia Médica (${etiqueta})`
          : `Form. DM-11 — Solicitud de Atención Externa (${etiqueta})`;
        revocarVisorPdf(this.visorPdf);
        this.visorPdf = crearVisorPdf(this.sanitizer, blob, titulo, `${etiqueta}.pdf`);
      },
      error: () => this.toastService.error('No se pudo abrir el PDF del documento de derivación.')
    });
  }

  cerrarVisorPdf(): void {
    revocarVisorPdf(this.visorPdf);
    this.visorPdf = null;
  }

  descargarPdfActual(): void {
    descargarVisorPdf(this.visorPdf);
  }

  abrirPdfNuevaPestana(): void {
    abrirVisorEnPestana(this.visorPdf);
  }
}
