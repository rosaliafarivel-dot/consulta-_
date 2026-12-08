import { Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PadronService } from '../../../core/services/padron.service';
import { ResultadoDerechos } from '../../../core/models/persona.model';
import {
  ETIQUETA_AFILIACION, ETIQUETA_IDENTIDAD, ETIQUETA_PARENTESCO, ETIQUETA_RELACION,
  TIPOS_DOCUMENTO, TONO_AFILIACION, TONO_IDENTIDAD, TONO_RELACION,
} from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';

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

  tipoDocumento = 'CI';
  numeroDocumento = '';
  complemento = '';
  resultado: ResultadoDerechos | null = null;
  verificando = false;
  error = '';
  private consultaActual = 0;

  readonly abrirBajas: boolean;
  bajasInicializadas = false;
  constructor(private padron: PadronService, ruta: ActivatedRoute) {
    this.abrirBajas = ruta.snapshot.queryParamMap.get('gestion') === 'bajas';
    this.bajasInicializadas = this.abrirBajas;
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
    this.error = '';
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
}
