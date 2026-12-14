import { Component, ViewChild } from '@angular/core';
import { BajasPage } from '../bajas/bajas.page';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PadronService } from '../../../core/services/padron.service';
import { PacienteBeneficiario, ResultadoDerechos } from '../../../core/models/persona.model';
import {
  ETIQUETA_AFILIACION, ETIQUETA_IDENTIDAD, ETIQUETA_PARENTESCO, ETIQUETA_RELACION,
  TIPOS_DOCUMENTO, TONO_AFILIACION, TONO_IDENTIDAD, TONO_RELACION,
} from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';
import { imprimirDocumento } from '../../enfermeria/print-document';

/**
 * Verificación de derechos. Cubre tanto titulares como beneficiarios, porque
 * ambos son ahora la misma entidad; antes esta pantalla solo encontraba
 * titulares y respondía "no encontrado" ante el CI de un beneficiario.
 */
@Component({
  standalone: false,
  selector: 'app-verificar-derechos',
  templateUrl: './verificar-derechos.page.html',
  styleUrls: ['./verificar-derechos.page.scss']
})
export class VerificarDerechosPage {
  readonly tiposDocumento = TIPOS_DOCUMENTO;
  readonly etiquetasRelacion = ETIQUETA_RELACION;

  tipoDocumento = 'CI';
  numeroDocumento = '';
  complemento = '';
  resultado: ResultadoDerechos | null = null;
  verificando = false;
  error = '';
  folioInforme: string | null = null;
  emitiendoInforme = false;
  fechaConsulta: Date | null = null;
  mostrarSalario = false;
  beneficiarios: PacienteBeneficiario[] = [];
  cargandoBeneficiarios = false;
  private consultaActual = 0;

  readonly abrirBajas: boolean;
  bajasInicializadas = false;
  constructor(private padron: PadronService, ruta: ActivatedRoute) {
    this.abrirBajas = ruta.snapshot.queryParamMap.get('gestion') === 'bajas';
    this.bajasInicializadas = this.abrirBajas;
  }

  @ViewChild(BajasPage) private bajas?: BajasPage;

  ionViewWillEnter(): void {
    this.bajas?.actualizarAlVolver();
  }

  mostrarBajas(abierto: boolean): void {
    if (!abierto) return;
    this.bajasInicializadas = true;
    this.bajas?.actualizarAlVolver();
  }

  actualizarDerechos(): void {
    if (this.resultado?.paciente) this.elegirPersona(this.resultado.paciente.id);
  }

  verificar(): void {
    const documento = this.numeroDocumento.trim();
    if (!documento) return;

    this.resultado = null;
    const complemento = this.complemento.trim().toUpperCase();
    this.complemento = complemento;
    this.consultar(this.padron.verificarDerechos(documento, this.tipoDocumento, complemento || undefined));
  }

  elegirPersona(id: number): void {
    this.consultar(this.padron.obtenerPaciente(id).pipe(
      map(paciente => ({ encontrado: true, paciente, derechos: paciente.derechos }))
    ));
  }

  private consultar(consulta: Observable<ResultadoDerechos>): void {
    const idConsulta = ++this.consultaActual;
    this.verificando = true;
    this.error = '';
    consulta.subscribe({
      next: resultado => {
        if (idConsulta !== this.consultaActual) return;
        this.resultado = resultado;
        this.fechaConsulta = new Date();
        this.mostrarSalario = false;
        this.beneficiarios = [];
        const titular = resultado.paciente;
        if (titular?.rol === 'TITULAR') {
          this.cargandoBeneficiarios = true;
          this.padron.beneficiariosDe(titular.id, true).subscribe(filas => {
            if (this.resultado?.paciente?.id === titular.id) {
              this.beneficiarios = filas;
              this.cargandoBeneficiarios = false;
            }
          }, () => {
            if (this.resultado?.paciente?.id === titular.id) this.cargandoBeneficiarios = false;
          });
        } else this.cargandoBeneficiarios = false;
        this.verificando = false;
      },
      error: () => {
        if (idConsulta !== this.consultaActual) return;
        this.error = 'No se pudo consultar el padrón. Intente nuevamente.';
        this.verificando = false;
      },
    });
  }

  limpiar(): void {
    this.consultaActual++;
    this.verificando = false;
    this.numeroDocumento = '';
    this.complemento = '';
    this.resultado = null;
    this.fechaConsulta = null;
    this.mostrarSalario = false;
    this.error = '';
    this.beneficiarios = [];
    this.cargandoBeneficiarios = false;
  }

  alternarSalario(): void {
    this.mostrarSalario = !this.mostrarSalario;
  }

  get iniciales(): string {
    const paciente = this.resultado?.paciente;
    return `${paciente?.nombres?.trim().charAt(0) ?? ''}${paciente?.primerApellido?.trim().charAt(0) ?? ''}`.toUpperCase() || '•';
  }

  // El estado de identidad se muestra aparte del de afiliación a propósito: una
  // identidad observada advierte, pero NO quita los derechos.
  get tonoIdentidad(): TonoEstado {
    const estado = this.resultado?.derechos.estadoIdentidad;
    return estado ? TONO_IDENTIDAD[estado] : 'neutral';
  }

  get textoIdentidad(): string {
    const estado = this.resultado?.derechos.estadoIdentidad;
    return estado ? ETIQUETA_IDENTIDAD[estado] : 'Sin datos de identidad';
  }

  get tonoAfiliacion(): TonoEstado {
    const estado = this.resultado?.derechos.estadoAfiliacion;
    return estado ? TONO_AFILIACION[estado] : 'neutral';
  }

  get textoAfiliacion(): string {
    const estado = this.resultado?.derechos.estadoAfiliacion;
    return estado ? ETIQUETA_AFILIACION[estado] : 'Sin afiliación registrada';
  }

  get tonoRelacion(): TonoEstado {
    const estado = this.resultado?.derechos.estadoRelacion;
    return estado ? TONO_RELACION[estado] : 'neutral';
  }

  get textoRelacion(): string {
    const estado = this.resultado?.derechos.estadoRelacion;
    return estado ? ETIQUETA_RELACION[estado] : '';
  }

  get parentescoLegible(): string {
    const parentesco = this.resultado?.paciente?.parentesco;
    return parentesco ? ETIQUETA_PARENTESCO[parentesco] : '';
  }

  imprimirInforme(): void {
    const paciente = this.resultado?.paciente;
    if (!paciente || this.emitiendoInforme) return;
    this.emitiendoInforme = true;
    this.padron.correlativoInformeVigencia().subscribe({
      next: folio => {
        this.folioInforme = folio;
        const afiliacion = paciente.afiliacionActual;
        const escapar = (valor: unknown) => String(valor ?? '—').replace(/[&<>"']/g, caracter => ({
          '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        }[caracter] ?? caracter));
        const filas = [
          ['Matrícula del asegurado', paciente.matricula || 'Sin matrícula'],
          ['Ocupación', afiliacion?.ocupacion || 'Sin dato'],
          ['Fecha de ingreso al trabajo', afiliacion?.fechaIngresoTrabajo || 'Sin dato'],
          ['Fecha de afiliación', afiliacion?.fechaAfiliacion || 'Sin dato'],
          ['Estado', afiliacion?.estado || this.textoAfiliacion],
          ['Fecha de baja', afiliacion?.fechaBaja || '—'],
          ['Fecha de cesantía', afiliacion?.fechaCesantia || '—'],
          ['Salario mensual', afiliacion?.salarioMensual == null ? 'Sin dato' : 'Bs ' + Number(afiliacion.salarioMensual).toFixed(2)],
          ['Observación', afiliacion?.observacion || '—'],
        ];
        const tablaBeneficiarios = paciente.rol === 'TITULAR'
          ? `<h2>Beneficiarios</h2><table><thead><tr><th>Matrícula</th><th>Nombre</th><th>Parentesco</th><th>Nacimiento</th><th>Observación</th><th>Extinción</th><th>Estado</th></tr></thead><tbody>
            ${this.beneficiarios.map(b=>`<tr><td>${escapar(b.matricula)}</td><td>${escapar(b.nombreCompleto)}</td><td>${escapar(b.parentesco)}</td><td>${escapar(b.fechaNacimiento)}</td><td>${escapar(b.observacionRelacion)}</td><td>${escapar(b.fechaExtincion)}</td><td>${escapar(b.vencidoPorEdad ? 'Vencido por edad' : b.estadoRelacion)}</td></tr>`).join('')}</tbody></table>`
          : '';
        const html = `<h1>INFORME DE VIGENCIA DE DERECHOS</h1><p>Correlativo: ${escapar(folio)}</p>
          <p>Fecha de emisión: ${escapar(new Date().toLocaleDateString('es-BO'))}</p>
          <h2>Datos del asegurado</h2><p><strong>${escapar(paciente.nombreCompleto)}</strong></p>
          <p>Documento: ${escapar(paciente.tipoDocumento)} ${escapar(paciente.numeroDocumento)}</p>
          <table><tbody>${filas.map(([a,b])=>`<tr><th>${escapar(a)}</th><td>${escapar(b)}</td></tr>`).join('')}</tbody></table>${tablaBeneficiarios}`;
        imprimirDocumento('Informe de vigencia de derechos · ' + folio, html, 'portrait');
        this.emitiendoInforme = false;
      },
      error: (respuesta) => {
        this.emitiendoInforme = false;
        const detalle = respuesta?.error?.error?.message || respuesta?.error?.message;
        this.error = detalle
          ? `No se pudo generar el correlativo del informe: ${detalle}`
          : 'No se pudo generar el correlativo del informe. Intente nuevamente.';
      },
    });
  }
}
