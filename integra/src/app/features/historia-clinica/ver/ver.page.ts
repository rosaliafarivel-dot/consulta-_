import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HistoriaClinicaService, ResumenHistoria, ConsultaHistoria } from '../../../core/services/historia-clinica.service';

@Component({ standalone: false, selector: 'app-ver-hc', templateUrl: './ver.page.html', styleUrls: ['./ver.page.scss'] })
export class VerHcPage implements OnInit {
  historia: ResumenHistoria | null = null;
  cargando = true;
  seccionActiva = 'datos';
  /** true cuando el id de la URL falta o es inválido: no se carga ningún dato en ese caso. */
  errorIdInvalido = false;

  readonly secciones = [
    { id: 'datos', label: 'Datos', icon: 'person-outline' },
    { id: 'consultas', label: 'Consultas', icon: 'medical-outline' },
    { id: 'internaciones', label: 'Internaciones', icon: 'bed-outline' },
    { id: 'prescripciones', label: 'Prescripciones', icon: 'document-text-outline' },
    { id: 'resultados', label: 'Lab/Imagen', icon: 'flask-outline' },
    { id: 'odontologia', label: 'Odontología', icon: 'happy-outline' },
    { id: 'vacunas', label: 'Vacunación', icon: 'shield-checkmark-outline' },
    { id: 'social', label: 'Trabajo Social', icon: 'people-circle-outline' }
  ];

  constructor(private route: ActivatedRoute, private hcService: HistoriaClinicaService) {}

  ngOnInit(): void {
    const idParam = this.route.snapshot.queryParamMap.get('id');
    const id = Number(idParam);

    // Un id ausente o inválido en la URL ya no cae por defecto al asegurado #1 —
    // eso abriría silenciosamente la historia clínica de otro paciente ante un
    // enlace malformado o incompleto. En su lugar se muestra un error explícito
    // y no se carga ningún dato.
    if (!idParam || !Number.isFinite(id) || id <= 0) {
      this.errorIdInvalido = true;
      this.cargando = false;
      return;
    }

    this.hcService.obtenerResumenHistoria(id).subscribe({
      next: h => { this.historia = h; this.cargando = false; },
      error: () => { this.historia = null; this.cargando = false; }
    });
  }

  nombreCompleto(): string {
    return this.historia?.asegurado.nombreCompleto ?? '';
  }

  /**
   * Los signos vitales se toman en una pantalla distinta de la nota SOAP, así que
   * una consulta puede no tener ninguno. Se arman sólo los que hay, para no
   * mostrar una fila de guiones.
   */
  signosVitales(c: ConsultaHistoria): string[] {
    const signos: [string, unknown, string][] = [
      ['PA', c.presionArterial, ''],
      ['FC', c.frecuenciaCardiaca, ' lpm'],
      ['FR', c.frecuenciaRespiratoria, ' rpm'],
      ['T°', c.temperatura, ' °C'],
      ['SatO₂', c.saturacion, '%'],
      ['Peso', c.peso, ' kg'],
      ['Talla', c.talla, ' cm'],
      ['PC', c.perimetroCefalico, ' cm']
    ];
    return signos
      .filter(([, valor]) => valor !== null && valor !== undefined && valor !== '')
      .map(([etiqueta, valor, unidad]) => `${etiqueta} ${valor}${unidad}`);
  }

  /** ¿La nota tiene algo escrito, más allá de los signos vitales? */
  tieneSoap(c: ConsultaHistoria): boolean {
    return !!(c.subjetivo || c.objetivo || c.analisis || c.plan);
  }
}
