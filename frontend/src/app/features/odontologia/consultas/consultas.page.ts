import { Component, OnInit } from '@angular/core';
import { ConsultaOdontologica, EstadoPiezaDental, PiezaOdontograma } from '../../../core/models/odontologia.model';
import { Medico } from '../../../core/models/medico.model';
import { Asegurado } from '../../../core/models/asegurado.model';
import { OdontologiaService } from '../../../core/services/odontologia.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { ToastService } from '../../../shared/services/toast.service';

const CICLO_ESTADOS: EstadoPiezaDental[] = ['sano', 'caries', 'obturado', 'ausente', 'extraccion_indicada'];

export const ETIQUETA_ESTADO_PIEZA: Record<EstadoPiezaDental, string> = {
  sano: 'Sano',
  caries: 'Caries',
  obturado: 'Obturado',
  ausente: 'Ausente',
  extraccion_indicada: 'Extracción indicada',
};

const FORM_VACIO = {
  motivo: '',
  diagnostico: '',
  odontologoId: null as number | null,
};

/** Nombre anatómico de cada pieza (numeración universal 1-32), para tooltip/accesibilidad. */
const NOMBRE_PIEZA: Record<number, string> = {
  1: 'Tercer molar superior derecho', 2: 'Segundo molar superior derecho', 3: 'Primer molar superior derecho',
  4: 'Segundo premolar superior derecho', 5: 'Primer premolar superior derecho', 6: 'Canino superior derecho',
  7: 'Incisivo lateral superior derecho', 8: 'Incisivo central superior derecho',
  9: 'Incisivo central superior izquierdo', 10: 'Incisivo lateral superior izquierdo', 11: 'Canino superior izquierdo',
  12: 'Primer premolar superior izquierdo', 13: 'Segundo premolar superior izquierdo', 14: 'Primer molar superior izquierdo',
  15: 'Segundo molar superior izquierdo', 16: 'Tercer molar superior izquierdo',
  17: 'Tercer molar inferior izquierdo', 18: 'Segundo molar inferior izquierdo', 19: 'Primer molar inferior izquierdo',
  20: 'Segundo premolar inferior izquierdo', 21: 'Primer premolar inferior izquierdo', 22: 'Canino inferior izquierdo',
  23: 'Incisivo lateral inferior izquierdo', 24: 'Incisivo central inferior izquierdo',
  25: 'Incisivo central inferior derecho', 26: 'Incisivo lateral inferior derecho', 27: 'Canino inferior derecho',
  28: 'Primer premolar inferior derecho', 29: 'Segundo premolar inferior derecho', 30: 'Primer molar inferior derecho',
  31: 'Segundo molar inferior derecho', 32: 'Tercer molar inferior derecho',
};

type TipoPieza = 'molar' | 'premolar' | 'canino' | 'incisivo';

/** Tipo anatómico por pieza — controla el ancho relativo en el odontograma (los molares son más anchos que los incisivos). */
const TIPO_PIEZA: Record<number, TipoPieza> = {
  1: 'molar', 2: 'molar', 3: 'molar', 4: 'premolar', 5: 'premolar', 6: 'canino', 7: 'incisivo', 8: 'incisivo',
  9: 'incisivo', 10: 'incisivo', 11: 'canino', 12: 'premolar', 13: 'premolar', 14: 'molar', 15: 'molar', 16: 'molar',
  17: 'molar', 18: 'molar', 19: 'molar', 20: 'premolar', 21: 'premolar', 22: 'canino', 23: 'incisivo', 24: 'incisivo',
  25: 'incisivo', 26: 'incisivo', 27: 'canino', 28: 'premolar', 29: 'premolar', 30: 'molar', 31: 'molar', 32: 'molar',
};

@Component({
  standalone: false,
  selector: 'app-odontologia-consultas',
  templateUrl: './consultas.page.html',
  styleUrls: ['./consultas.page.scss']
})
export class ConsultasPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';

  etiquetaEstado = ETIQUETA_ESTADO_PIEZA;
  estadosDisponibles: EstadoPiezaDental[] = CICLO_ESTADOS;

  // Distribución anatómica real (numeración universal 1-32): cada arcada se separa
  // en cuadrante derecho/izquierdo con la línea media entre ambos, y la arcada
  // inferior se recorre en espejo respecto de la superior para que las piezas
  // queden alineadas verticalmente con su par de la arcada opuesta.
  cuadranteSuperiorDerecho: number[] = [1, 2, 3, 4, 5, 6, 7, 8];
  cuadranteSuperiorIzquierdo: number[] = [9, 10, 11, 12, 13, 14, 15, 16];
  cuadranteInferiorDerecho: number[] = [32, 31, 30, 29, 28, 27, 26, 25];
  cuadranteInferiorIzquierdo: number[] = [24, 23, 22, 21, 20, 19, 18, 17];

  terminoCi = '';
  consultas: ConsultaOdontologica[] = [];
  seleccionada: ConsultaOdontologica | null = null;

  medicos: Medico[] = [];

  // Igual que /consulta-externa/admision: primero se busca y confirma un
  // asegurado real por CI (mismo componente compartido `app-admision-form`),
  // y recién después se completan los datos clínicos de la consulta — en vez
  // de aceptar un nombre/CI libremente escrito a mano por el operador.
  aseguradoAdmitido: Asegurado | null = null;

  form = { ...FORM_VACIO };
  formCierre = { procedimientosRealizados: '' };

  constructor(
    private odontologiaService: OdontologiaService,
    private medicoService: MedicoService,
    private contexto: PacienteContextoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.medicoService.listarMedicos().subscribe(lista => this.medicos = lista);
  }

  private cargar(ci?: string): void {
    this.cargando = true;
    this.odontologiaService.listarConsultas(ci).subscribe({
      next: lista => {
        this.consultas = lista;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudieron cargar las consultas odontológicas');
      }
    });
  }

  buscar(): void {
    this.cargar(this.terminoCi.trim() || undefined);
  }

  limpiarBusqueda(): void {
    this.terminoCi = '';
    this.cargar();
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO };
    this.aseguradoAdmitido = null;
    this.vista = 'nuevo';
  }

  /** Se dispara cuando `app-admision-form` confirma un asegurado real por CI — mismo flujo que consulta-externa/admision. */
  onAseguradoAdmitido(asegurado: Asegurado): void {
    this.aseguradoAdmitido = asegurado;
    this.contexto.establecerDesdeAsegurado(asegurado);
  }

  nombreAsegurado(a: Asegurado): string {
    return `${a.sgr_apellido_paterno} ${a.sgr_apellido_materno}, ${a.sgr_nombre}`;
  }

  verDetalle(c: ConsultaOdontologica): void {
    this.seleccionada = c;
    this.formCierre = { procedimientosRealizados: c.cod_procedimientos_realizados ?? '' };
    this.vista = 'detalle';
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
  }

  guardar(): void {
    if (!this.aseguradoAdmitido) {
      this.toastService.advertencia('Busca y confirma al asegurado por CI antes de continuar');
      return;
    }
    if (!this.form.motivo.trim() || !this.form.diagnostico.trim()) {
      this.toastService.advertencia('Completa motivo y diagnóstico');
      return;
    }
    this.guardando = true;
    this.odontologiaService.crearConsulta({
      aseguradoId: this.aseguradoAdmitido.sgr_id,
      ci: this.aseguradoAdmitido.sgr_ci,
      paciente: this.nombreAsegurado(this.aseguradoAdmitido),
      odontologoId: this.form.odontologoId,
      motivo: this.form.motivo.trim(),
      diagnostico: this.form.diagnostico.trim(),
    }).subscribe({
      next: creada => {
        this.guardando = false;
        this.toastService.exito('Consulta odontológica registrada');
        this.terminoCi = creada.cod_ci;
        this.cargar(this.terminoCi);
        this.verDetalle(creada);
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la consulta');
      }
    });
  }

  estadoPieza(pieza: number): EstadoPiezaDental {
    const entrada = this.seleccionada?.cod_odontograma.find((p: PiezaOdontograma) => p.pieza === pieza);
    return (entrada?.estado as EstadoPiezaDental) ?? 'sano';
  }

  claseColorPieza(pieza: number): string {
    return 'pieza-' + this.estadoPieza(pieza);
  }

  nombrePieza(pieza: number): string {
    return `${pieza} — ${NOMBRE_PIEZA[pieza]}`;
  }

  tipoPieza(pieza: number): TipoPieza {
    return TIPO_PIEZA[pieza];
  }

  ciclarPieza(pieza: number): void {
    if (!this.seleccionada) return;
    const actual = this.estadoPieza(pieza);
    const siguienteIndice = (CICLO_ESTADOS.indexOf(actual) + 1) % CICLO_ESTADOS.length;
    const siguiente = CICLO_ESTADOS[siguienteIndice];
    this.odontologiaService.actualizarOdontograma(this.seleccionada.cod_id, pieza, siguiente).subscribe({
      next: actualizada => this.seleccionada = actualizada,
      error: () => this.toastService.error('No se pudo actualizar la pieza dental')
    });
  }

  guardarCierre(): void {
    if (!this.seleccionada) return;
    this.odontologiaService.actualizarConsulta(this.seleccionada.cod_id, {
      procedimientosRealizados: this.formCierre.procedimientosRealizados,
    }).subscribe({
      next: actualizada => {
        this.seleccionada = actualizada;
        this.toastService.exito('Procedimientos actualizados');
        this.cargar(this.terminoCi.trim() || undefined);
      },
      error: () => this.toastService.error('No se pudo actualizar los procedimientos')
    });
  }
}
