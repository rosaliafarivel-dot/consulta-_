import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { DriveStep, Driver, driver } from 'driver.js';
import { ThemeService } from '../../../core/services/theme.service';

export interface OpcionesPortalTour {
  empresaKey: string;
  manual?: boolean;
  procesoCoactivoActivo?: boolean;
  empresaPublica?: boolean;
  onFinalizar?: () => void;
}

const PREFIJO_TOUR_STORAGE = 'portal_empleador_tour_v1_';

@Injectable({ providedIn: 'root' })
export class PortalTourService {
  private readonly document = inject(DOCUMENT);
  private readonly themeService = inject(ThemeService);
  private driverInstancia: Driver | null = null;

  debeMostrarAutomaticamente(empresaKey: string): boolean {
    const clave = this.construirClaveStorage(empresaKey);
    if (!clave) return false;
    try {
      return localStorage.getItem(clave) !== 'visto';
    } catch {
      return false;
    }
  }

  marcarComoVisto(empresaKey: string): void {
    const clave = this.construirClaveStorage(empresaKey);
    if (!clave) return;
    try {
      localStorage.setItem(clave, 'visto');
    } catch {
      // Ignorar si localStorage no está disponible en el navegador.
    }
  }

  iniciarTour(opciones: OpcionesPortalTour): boolean {
    this.destruirTour();

    const pasos = this.construirPasos(Boolean(opciones.procesoCoactivoActivo), Boolean(opciones.empresaPublica));
    if (!pasos.length) {
      opciones.onFinalizar?.();
      return false;
    }

    const esModoOscuro = this.themeService.oscuroActivo();
    const reduceMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const instancia = driver({
      animate: !reduceMovimiento,
      showProgress: true,
      progressText: 'Paso {{current}} de {{total}}',
      prevBtnText: 'Anterior',
      nextBtnText: 'Siguiente',
      doneBtnText: 'Finalizar',
      closeBtnLabel: 'Cerrar guía',
      allowClose: true,
      overlayClickBehavior: 'close',
      allowKeyboardControl: true,
      disableActiveInteraction: true,
      smoothScroll: false,
      stagePadding: 8,
      stageRadius: 14,
      overlayColor: '#221C17',
      overlayOpacity: esModoOscuro ? 0.65 : 0.38,
      popoverClass: esModoOscuro
        ? 'integra-tour-popover'
        : 'integra-tour-popover integra-tour-popover--light',
      steps: pasos,
      onDestroyed: () => {
        if (this.driverInstancia === instancia) {
          this.driverInstancia = null;
        }
        this.marcarComoVisto(opciones.empresaKey);
        opciones.onFinalizar?.();
      }
    });

    this.driverInstancia = instancia;
    instancia.drive();
    return true;
  }

  destruirTour(): void {
    const instancia = this.driverInstancia;
    this.driverInstancia = null;
    if (instancia?.isActive()) {
      instancia.destroy();
    }
  }

  private construirClaveStorage(empresaKey: string): string {
    const limpio = String(empresaKey || '').trim();
    return limpio ? `${PREFIJO_TOUR_STORAGE}${limpio}` : '';
  }

  private construirPasos(procesoCoactivoActivo: boolean, empresaPublica: boolean): DriveStep[] {
    const descripcionNuevaDeclaracion = procesoCoactivoActivo
      ? 'Las nuevas declaraciones se encuentran temporalmente bloqueadas por un Proceso Coactivo pendiente. Se habilitarán nuevamente tras la conciliación en oficinas del Edificio Gaby.'
      : 'Seleccione el período habilitado, revise la nómina y la liquidación, elija al representante o pagador y confirme la declaración.';

    const candidatos: Array<{ selector: string; step: DriveStep; requerido?: boolean }> = [
      {
        selector: '[data-tour="empresa-identidad"]',
        requerido: true,
        step: {
          popover: {
            title: 'Bienvenido al Portal del Empleador',
            description:
              'Desde aquí puede declarar sus planillas mensuales, verificar el cálculo de aportes y descargar sus formularios oficiales de forma rápida y segura.',
            side: 'bottom',
            align: 'end'
          }
        }
      },
      {
        selector: '[data-tour="nav-inicio"]',
        step: {
          popover: {
            title: 'Resumen y Estado de Aportes',
            description:
              'Consulte de un vistazo sus períodos al día, los meses pendientes por declarar y cualquier aviso importante sobre su cuenta.',
            side: 'right',
            align: 'start'
          }
        }
      },
      {
        selector: '[data-tour="nav-nueva-declaracion"]',
        requerido: true,
        step: {
          popover: {
            title: 'Presentar Nueva Declaración',
            description: descripcionNuevaDeclaracion,
            side: 'right',
            align: 'start'
          }
        }
      },
      {
        selector: '[data-tour="nav-mis-declaraciones"]',
        requerido: true,
        step: {
          popover: {
            title: 'Historial y Formularios',
            description:
              'Consulte el estado y los documentos vigentes de cada período. Si una declaración fue observada o rechazada, aquí puede volver a presentarla.',
            side: 'right',
            align: 'start'
          }
        }
      },
      {
        selector: '[data-tour="header-controles"]',
        step: {
          disableActiveInteraction: true,
          popover: {
            title: 'Preferencias y cierre de sesión',
            description:
              'En la barra superior puede alternar entre modo claro y oscuro o cerrar su sesión.',
            side: 'bottom',
            align: 'end'
          }
        }
      },
      {
        selector: '[data-tour="btn-guia-interactiva"]',
        step: {
          popover: {
            title: 'Repita esta guía cuando quiera',
            description:
              '¿Necesita un repaso más adelante? Haga clic aquí en cualquier momento para volver a iniciar este recorrido.',
            side: 'right',
            align: 'start'
          }
        }
      }
    ];

    if (empresaPublica) {
      candidatos.splice(3, 0, {
        selector: '[data-tour="nav-validacion"]',
        requerido: true,
        step: {
          popover: {
            title: 'Validación de Planilla Salarial',
            description: 'Cargue el Excel del período y resuelva las observaciones. Nueva declaración recuperará la planilla validada.',
            side: 'right',
            align: 'start'
          }
        }
      });
    }

    const pasos: DriveStep[] = [];
    for (const item of candidatos) {
      if (this.esElementoVisible(item.selector)) {
        pasos.push({
          ...item.step,
          element: item.selector
        });
      } else if (item.requerido) {
        pasos.push(item.step);
      }
    }
    return pasos;
  }

  private esElementoVisible(selector: string): boolean {
    const elemento = this.document.querySelector(selector);
    if (!elemento) return false;

    const estilo = window.getComputedStyle(elemento);
    if (estilo.display === 'none' || estilo.visibility === 'hidden' || parseFloat(estilo.opacity) === 0) {
      return false;
    }

    const rect = elemento.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    // Descarta elementos fuera de pantalla (p. ej. sidebar móvil colapsado con transform).
    const ancho = window.innerWidth || this.document.documentElement.clientWidth;
    const alto = window.innerHeight || this.document.documentElement.clientHeight;
    return rect.right > 0 && rect.bottom > 0 && rect.left < ancho && rect.top < alto;
  }
}

