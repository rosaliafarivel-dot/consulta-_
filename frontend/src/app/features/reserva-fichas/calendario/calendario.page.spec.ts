import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { AlertController, IonicModule } from '@ionic/angular';
import { Observable, of, throwError } from 'rxjs';
import { DisponibilidadPlanificacion, Reserva } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { PlanificacionService } from '../../../core/services/planificacion.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CalendarioPage } from './calendario.page';

/** Reserva mínima válida; los campos que no importan en cada caso quedan con valores neutros. */
function reserva(extra: Partial<Reserva> & Pick<Reserva, 'rsr_id'>): Reserva {
  return {
    rsr_persona_id: 1, rsr_medico_id: 1, rsr_consultorio_id: 1, rsr_especialidad_id: 1, rsr_establecimiento_id: 1,
    rsr_planificacion_id: 10, rsr_modalidad: 'presencial', rsr_fecha: '2026-10-15', rsr_hora: '08:00',
    rsr_turno: 'mañana', rsr_estado: 'confirmada', rsr_canal: 'ventanilla', rsr_observaciones: '',
    rsr_creado_en: '2026-10-01T00:00:00.000Z', rsr_persona_nombre: 'Ana Lopez', rsr_persona_documento: '123',
    ...extra,
  } as Reserva;
}

function bloque(extra: Partial<DisponibilidadPlanificacion> = {}): DisponibilidadPlanificacion {
  return {
    pln_id: 20, pln_fecha: '2026-10-20', pln_medico_id: 2, pln_medico_nombre: 'Dr. Perez', pln_consultorio_id: 3,
    pln_consultorio_nombre: 'Consultorio 3', pln_especialidad_id: 4, pln_especialidad_nombre: 'Pediatría',
    pln_duracion_cita_minutos: 30, pln_cupos_presenciales_disponibles: 2, pln_cupos_virtuales_disponibles: 0,
    pln_horas: ['08:00', '08:30', '09:00'], pln_horas_ocupadas: ['08:30'], ...extra,
  };
}

describe('CalendarioPage', () => {
  let fixture: ComponentFixture<CalendarioPage>;
  let page: CalendarioPage;
  let el: HTMLElement;

  // Dobles de prueba escritos a mano (sin spies de jasmine ni de jest) para que el spec corra igual en ambos.
  let rangosPedidos: { desde: string; hasta: string }[];
  let respuesta: () => Observable<Reserva[]>;
  let estadosCambiados: { id: number; estado: string }[];
  let reprogramaciones: { id: number; bloque: number; hora: string }[];
  let respuestaReprogramar: () => Observable<Reserva>;
  let fechasConsultadas: string[];
  let bloquesDisponibles: DisponibilidadPlanificacion[];
  let toasts: { tipo: string; mensaje: string }[];

  const de = (sel: string): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>(sel));

  beforeEach(async () => {
    rangosPedidos = [];
    estadosCambiados = [];
    reprogramaciones = [];
    fechasConsultadas = [];
    toasts = [];
    bloquesDisponibles = [bloque()];
    respuesta = () => of([]);
    respuestaReprogramar = () => of(reserva({ rsr_id: 1, rsr_fecha: '2026-10-20', rsr_hora: '09:00' }));

    await TestBed.configureTestingModule({
      declarations: [CalendarioPage],
      imports: [CommonModule, FormsModule, IonicModule.forRoot({ _testing: true })],
      providers: [
        {
          provide: ReservaService,
          useValue: {
            reservasEnRango: (desde: string, hasta: string) => { rangosPedidos.push({ desde, hasta }); return respuesta(); },
            actualizarEstado: (id: number, estado: string) => { estadosCambiados.push({ id, estado }); return of(undefined); },
            reprogramar: (id: number, bloqueId: number, hora: string) => {
              reprogramaciones.push({ id, bloque: bloqueId, hora });
              return respuestaReprogramar();
            },
          },
        },
        {
          provide: MedicoService,
          useValue: {
            listarMedicos: () => of([
              { mdc_id: 1, mdc_nombre: 'Luis', mdc_apellido_paterno: 'Gomez' },
              { mdc_id: 2, mdc_nombre: 'Marta', mdc_apellido_paterno: 'Perez' },
            ]),
            listarEspecialidades: () => of([{ spc_id: 1, spc_nombre: 'Medicina General' }, { spc_id: 4, spc_nombre: 'Pediatría' }]),
          },
        },
        { provide: PlanificacionService, useValue: { disponibilidadPorFecha: (f: string) => { fechasConsultadas.push(f); return of(bloquesDisponibles); } } },
        { provide: AlertController, useValue: { create: () => Promise.resolve({ present: () => Promise.resolve() }) } },
        {
          provide: ToastService,
          useValue: {
            exito: (m: string) => { toasts.push({ tipo: 'exito', mensaje: m }); return Promise.resolve(); },
            error: (m: string) => { toasts.push({ tipo: 'error', mensaje: m }); return Promise.resolve(); },
          },
        },
      ],
    }).compileComponents();
  });

  /** Crea la página posicionada en octubre de 2026 (antes del primer ciclo, que es cuando carga). */
  function crear(citas: Reserva[] = [], vista: 'mes' | 'semana' | 'dia' = 'mes'): void {
    respuesta = () => of(citas);
    fixture = TestBed.createComponent(CalendarioPage);
    page = fixture.componentInstance;
    page.ancla = '2026-10-15';
    page.vista = vista;
    el = fixture.nativeElement;
    fixture.detectChanges();
  }

  describe('mes', () => {
    it('pide al backend solo el rango visible del mes (semanas completas)', () => {
      crear();
      expect(rangosPedidos).toEqual([{ desde: '2026-09-28', hasta: '2026-11-01' }]);
    });

    it('dibuja 5 semanas de 7 celdas y marca los días de relleno', () => {
      crear();
      expect(de('.cal-mes-semana').length).toBe(5);
      expect(de('.cal-celda').length).toBe(35);
      expect(de('.cal-celda.fuera').length).toBe(4); // 28-30 sep y 1 nov
      expect(el.querySelector('.cal-titulo')?.textContent).toContain('octubre de 2026');
    });

    it('pone cada cita en la celda de su día, con hora y paciente', () => {
      crear([reserva({ rsr_id: 1, rsr_fecha: '2026-10-15', rsr_hora: '09:30' })]);
      const celdas = de('.cal-celda');
      const celda15 = celdas.find(c => c.querySelector('.cal-celda-dia')?.textContent?.trim() === '15' && !c.classList.contains('fuera'))!;
      expect(celda15.querySelectorAll('.cal-cita').length).toBe(1);
      expect(celda15.querySelector('.cal-cita-hora')?.textContent).toContain('09:30');
      expect(celda15.querySelector('.cal-cita-texto')?.textContent).toContain('Ana Lopez');
      expect(de('.cal-cita').length).toBe(1);
    });

    it('con más de 3 citas en un día muestra 3 y "+N más"', () => {
      const cinco = [1, 2, 3, 4, 5].map(n => reserva({ rsr_id: n, rsr_hora: `0${n + 5}:00` }));
      crear(cinco);
      expect(de('.cal-cita').length).toBe(3);
      const mas = de('.cal-mas');
      expect(mas.length).toBe(1);
      expect(mas[0].textContent).toContain('+2 más');
    });

    it('"+N más" despliega las citas de ese día, todas', () => {
      const cinco = [1, 2, 3, 4, 5].map(n => reserva({ rsr_id: n, rsr_hora: `0${n + 5}:00` }));
      crear(cinco);
      de('.cal-mas')[0].click();
      expect(page.diaDesplegado).toBe('2026-10-15');
      expect(page.citasDe(page.diaDesplegado!).length).toBe(5);
      expect(page.tituloDiaDesplegado()).toBe('jueves 15 de octubre de 2026');
    });

    it('tocar una cita abre su detalle', () => {
      const cita = reserva({ rsr_id: 9 });
      crear([cita]);
      de('.cal-cita')[0].click();
      expect(page.seleccionada?.rsr_id).toBe(9);
    });

    it('tocar el número de un día abre la vista de ese día', () => {
      crear();
      const celda = de('.cal-celda').find(c => c.querySelector('.cal-celda-dia')?.textContent?.trim() === '20')!;
      (celda.querySelector('.cal-celda-dia') as HTMLElement).click();
      expect(page.vista).toBe('dia');
      expect(page.ancla).toBe('2026-10-20');
      expect(rangosPedidos[rangosPedidos.length - 1]).toEqual({ desde: '2026-10-20', hasta: '2026-10-20' });
    });

    it('siguiente y anterior mueven el mes y vuelven a pedir el rango', () => {
      crear();
      page.mover(1);
      expect(page.ancla).toBe('2026-11-15');
      // Noviembre de 2026 empieza en domingo y termina en lunes: 6 semanas, del 26/10 al 06/12.
      expect(rangosPedidos[rangosPedidos.length - 1]).toEqual({ desde: '2026-10-26', hasta: '2026-12-06' });
      page.mover(-1);
      page.mover(-1);
      expect(page.ancla).toBe('2026-09-15');
    });

    it('"Hoy" vuelve al día de hoy', () => {
      crear();
      page.irAHoy();
      expect(page.ancla).toBe(new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(new Date().getDate()).padStart(2, '0'));
    });
  });

  describe('filtros', () => {
    const citas = [
      reserva({ rsr_id: 1, rsr_medico_id: 1, rsr_hora: '08:00', rsr_persona_nombre: 'Ana Lopez' }),
      reserva({ rsr_id: 2, rsr_medico_id: 2, rsr_hora: '09:00', rsr_persona_nombre: 'Juan Rojas', rsr_estado: 'cancelada' }),
    ];

    it('filtrar por médico oculta las citas de otros sin volver a pedir datos', () => {
      crear(citas);
      const pedidos = rangosPedidos.length;
      page.filtros.medicoId = 2;
      page.filtrar();
      fixture.detectChanges();
      expect(de('.cal-cita').length).toBe(1);
      expect(de('.cal-cita-texto')[0].textContent).toContain('Juan Rojas');
      expect(rangosPedidos.length).toBe(pedidos);
    });

    it('filtrar por estado y por texto, y limpiar', () => {
      crear(citas);
      page.filtros.estado = 'cancelada';
      page.filtrar();
      expect(page.totalVisible).toBe(1);
      expect(page.hayFiltros).toBe(true);
      page.limpiarFiltros();
      fixture.detectChanges();
      expect(page.totalVisible).toBe(2);
      expect(page.hayFiltros).toBe(false);
      page.filtros.texto = 'ana';
      page.filtrar();
      expect(page.totalVisible).toBe(1);
    });

    it('sin resultados dice que no hay citas y menciona los filtros', () => {
      crear(citas);
      page.filtros.estado = 'atendida';
      page.filtrar();
      fixture.detectChanges();
      expect(el.querySelector('.sin-citas')?.textContent).toContain('con los filtros aplicados');
    });
  });

  describe('semana y día', () => {
    it('la semana pide lunes a domingo y dibuja una columna por día', () => {
      crear([], 'semana');
      expect(rangosPedidos[0]).toEqual({ desde: '2026-10-12', hasta: '2026-10-18' });
      expect(de('.cal-horas-dia').length).toBe(7);
      expect(de('.cal-horas-fila').length).toBe(12); // 07:00 a 18:00
    });

    it('una cita de las 08:30 cae en la fila de las 08:00 y en la columna de su día', () => {
      crear([reserva({ rsr_id: 1, rsr_fecha: '2026-10-14', rsr_hora: '08:30' })], 'semana');
      const fila8 = de('.cal-horas-fila').find(f => f.querySelector('.cal-horas-etiqueta')?.textContent?.trim() === '08:00')!;
      const celdas = Array.from(fila8.querySelectorAll('.cal-horas-celda'));
      expect(celdas.length).toBe(7);
      expect(celdas[2].querySelectorAll('.cal-cita').length).toBe(1); // miércoles 14
      expect(celdas.filter((_, i) => i !== 2).every(c => c.querySelectorAll('.cal-cita').length === 0)).toBe(true);
    });

    it('una cita fuera de la franja habitual ensancha las filas', () => {
      crear([reserva({ rsr_id: 1, rsr_hora: '20:15' })], 'semana');
      const etiquetas = de('.cal-horas-etiqueta').map(e => e.textContent?.trim());
      expect(etiquetas).toContain('20:00');
    });

    it('el día muestra una sola columna y detalle de especialidad y médico', () => {
      crear([reserva({ rsr_id: 1, rsr_hora: '09:00', rsr_medico_id: 2, rsr_especialidad_id: 4 })], 'dia');
      expect(de('.cal-horas-dia').length).toBe(1);
      expect(el.querySelector('.cal-cita-sub')?.textContent).toContain('Pediatría');
      expect(el.querySelector('.cal-cita-sub')?.textContent).toContain('Dr. Perez, Marta');
    });

    it('cambiar de vista vuelve a pedir el rango que corresponde', () => {
      crear();
      page.cambiarVista('semana');
      expect(rangosPedidos[rangosPedidos.length - 1]).toEqual({ desde: '2026-10-12', hasta: '2026-10-18' });
      page.cambiarVista('semana'); // misma vista: no recarga
      expect(rangosPedidos.length).toBe(2);
    });
  });

  describe('errores y estados', () => {
    it('si el backend falla muestra el error y permite reintentar', () => {
      respuesta = () => throwError(() => new Error('red'));
      fixture = TestBed.createComponent(CalendarioPage);
      page = fixture.componentInstance;
      el = fixture.nativeElement;
      fixture.detectChanges();
      expect(page.error).toBe(true);
      expect(el.querySelector('.sin-resultados')?.textContent).toContain('No se pudieron cargar');
      expect(el.querySelector('.cal-mes')).toBeNull();

      respuesta = () => of([]);
      page.cargar();
      fixture.detectChanges();
      expect(page.error).toBe(false);
      expect(el.querySelector('.cal-mes')).not.toBeNull();
    });

    it('cambiar el estado de la cita abierta llama al servicio y recarga', () => {
      crear([reserva({ rsr_id: 3 })]);
      page.abrir(page.seleccionada ?? reserva({ rsr_id: 3 }));
      const antes = rangosPedidos.length;
      page.cambiarEstado('atendida');
      expect(estadosCambiados).toEqual([{ id: 3, estado: 'atendida' }]);
      expect(rangosPedidos.length).toBe(antes + 1);
    });

    it('si la cita abierta ya no está tras recargar, se cierra el detalle', () => {
      crear([reserva({ rsr_id: 3 })]);
      page.abrir(reserva({ rsr_id: 3 }));
      respuesta = () => of([]);
      page.cargar();
      expect(page.seleccionada).toBeNull();
    });
  });

  describe('reprogramar', () => {
    const abrirReprogramacion = (extra: Partial<Reserva> = {}): void => {
      crear([reserva({ rsr_id: 1, ...extra })]);
      page.abrir(reserva({ rsr_id: 1, ...extra }));
      page.iniciarReprogramacion();
    };

    it('consulta la disponibilidad de la fecha de la cita', () => {
      abrirReprogramacion();
      expect(page.reprogramando).toBe(true);
      expect(fechasConsultadas).toEqual(['2026-10-15']);
      expect(page.bloquesNuevos.length).toBe(1);
    });

    it('cambiar la fecha vuelve a consultar y limpia la hora elegida', () => {
      abrirReprogramacion();
      page.elegirHora(page.bloquesNuevos[0], '09:00');
      page.fechaNueva = '2026-10-20';
      page.buscarBloques();
      expect(fechasConsultadas[fechasConsultadas.length - 1]).toBe('2026-10-20');
      expect(page.elegido).toBeNull();
    });

    it('deshabilita las horas ocupadas y las del bloque sin cupos de la modalidad', () => {
      abrirReprogramacion();
      const b = page.bloquesNuevos[0];
      expect(page.horaDeshabilitada(b, '08:30')).toBe(true);   // ocupada
      expect(page.horaDeshabilitada(b, '09:00')).toBe(false);  // libre y con cupo presencial
      expect(page.horaDeshabilitada({ ...b, pln_cupos_presenciales_disponibles: 0 }, '09:00')).toBe(true);
    });

    it('usa los cupos de la modalidad de la cita (virtual)', () => {
      abrirReprogramacion({ rsr_modalidad: 'virtual' });
      const b = page.bloquesNuevos[0]; // virtuales disponibles: 0
      expect(page.cuposDisponibles(b)).toBe(0);
      expect(page.horaDeshabilitada(b, '09:00')).toBe(true);
    });

    it('dentro del mismo bloque no exige cupo, pero la hora actual no es un destino', () => {
      abrirReprogramacion({ rsr_planificacion_id: 20, rsr_hora: '08:00' });
      const sinCupos = { ...page.bloquesNuevos[0], pln_cupos_presenciales_disponibles: 0 };
      expect(page.horaDeshabilitada(sinCupos, '09:00')).toBe(false);
      expect(page.horaDeshabilitada(sinCupos, '08:00')).toBe(true);
      expect(page.esHoraActual(sinCupos, '08:00')).toBe(true);
    });

    it('una hora deshabilitada no se puede elegir', () => {
      abrirReprogramacion();
      page.elegirHora(page.bloquesNuevos[0], '08:30');
      expect(page.elegido).toBeNull();
      page.elegirHora(page.bloquesNuevos[0], '09:00');
      expect(page.elegido?.hora).toBe('09:00');
    });

    it('confirmar envía bloque y hora, avisa, y va a la fecha nueva', () => {
      abrirReprogramacion();
      page.elegirHora(page.bloquesNuevos[0], '09:00');
      page.confirmarReprogramacion();
      expect(reprogramaciones).toEqual([{ id: 1, bloque: 20, hora: '09:00' }]);
      expect(toasts).toEqual([{ tipo: 'exito', mensaje: 'Cita reprogramada' }]);
      expect(page.reprogramando).toBe(false);
      expect(page.seleccionada).toBeNull();
      expect(page.ancla).toBe('2026-10-20');
    });

    it('sin hora elegida no hace nada', () => {
      abrirReprogramacion();
      page.confirmarReprogramacion();
      expect(reprogramaciones.length).toBe(0);
    });

    it('si el backend rechaza (409), muestra el motivo, conserva el detalle y vuelve a consultar la disponibilidad', () => {
      abrirReprogramacion();
      respuestaReprogramar = () => throwError(() => ({ error: { error: { message: 'Ese horario ya está reservado' } } }));
      page.elegirHora(page.bloquesNuevos[0], '09:00');
      const consultas = fechasConsultadas.length;
      page.confirmarReprogramacion();
      expect(toasts).toEqual([{ tipo: 'error', mensaje: 'Ese horario ya está reservado' }]);
      expect(page.guardando).toBe(false);
      expect(page.seleccionada).not.toBeNull();
      expect(fechasConsultadas.length).toBe(consultas + 1);
    });

    it('un doble clic en confirmar no envía dos veces', () => {
      abrirReprogramacion();
      respuestaReprogramar = () => new Observable<Reserva>(() => undefined); // nunca responde
      page.elegirHora(page.bloquesNuevos[0], '09:00');
      page.confirmarReprogramacion();
      page.confirmarReprogramacion();
      expect(reprogramaciones.length).toBe(1);
    });

    it('solo las citas pendientes o confirmadas se pueden reprogramar', () => {
      crear([]);
      expect(page.esReprogramable('confirmada')).toBe(true);
      expect(page.esReprogramable('atendida')).toBe(false);
    });
  });
});
