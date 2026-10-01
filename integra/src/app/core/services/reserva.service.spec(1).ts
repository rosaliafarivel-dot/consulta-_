import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { ReservaService } from './reserva.service';
import { Reserva } from '../models/reserva.model';

function reserva(datos: Partial<Reserva> & Pick<Reserva, 'rsr_id' | 'rsr_medico_id' | 'rsr_fecha' | 'rsr_hora' | 'rsr_estado'>): Reserva {
  return {
    rsr_asegurado_id: 1,
    rsr_es_beneficiario: false,
    rsr_beneficiario_id: null,
    rsr_consultorio_id: 1,
    rsr_especialidad_id: 4,
    rsr_establecimiento_id: 1,
    rsr_planificacion_id: null,
    rsr_modalidad: 'presencial',
    rsr_turno: 'mañana',
    rsr_canal: 'ventanilla',
    rsr_observaciones: '',
    rsr_creado_en: '2026-06-09T10:00:00',
    ...datos
  };
}

describe('ReservaService', () => {
  let service: ReservaService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ReservaService]
    });

    service = TestBed.inject(ReservaService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  describe('listarReservas', () => {
    it('debe cargar las reservas desde el backend una sola vez y compartir la caché entre suscriptores', () => {
      const mockReservas = [reserva({ rsr_id: 1, rsr_medico_id: 1, rsr_fecha: '2026-06-15', rsr_hora: '09:00', rsr_estado: 'confirmada' })];

      let primeraRespuesta: Reserva[] | undefined;
      let segundaRespuesta: Reserva[] | undefined;

      service.listarReservas().subscribe(lista => (primeraRespuesta = lista));
      service.listarReservas().subscribe(lista => (segundaRespuesta = lista));

      const req = httpMock.expectOne(`${environment.apiUrl}/reservas`);
      expect(req.request.method).toBe('GET');
      req.flush({ data: mockReservas });

      expect(primeraRespuesta).toEqual(mockReservas);
      expect(segundaRespuesta).toEqual(mockReservas);

      // Una tercera suscripción no debe disparar una nueva petición HTTP.
      let terceraRespuesta: Reserva[] | undefined;
      service.listarReservas().subscribe(lista => (terceraRespuesta = lista));
      expect(terceraRespuesta).toEqual(mockReservas);
    });
  });

  describe('crear', () => {
    it('debe enviar los datos de la nueva reserva al backend y devolver la reserva creada', () => {
      const datos = {
        ci: '7123456',
        planificacionId: 10,
        hora: '08:00',
        modalidad: 'presencial' as const,
        observaciones: 'Control'
      };
      const creada = reserva({ rsr_id: 21, rsr_medico_id: 1, rsr_fecha: '2026-07-01', rsr_hora: '08:00', rsr_estado: 'confirmada' });

      let resultado: Reserva | undefined;
      service.crear(datos).subscribe(r => (resultado = r));

      const req = httpMock.expectOne(`${environment.apiUrl}/reservas`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(datos);
      req.flush({ data: creada });

      expect(resultado).toEqual(creada);
      // Como listarReservas() no fue llamado antes, crear() no debe refrescar ninguna caché.
      httpMock.expectNone(`${environment.apiUrl}/reservas`);
    });

    it('debe refrescar la caché de reservas si ya había sido cargada previamente', () => {
      let listaActualizada: Reserva[] | undefined;
      service.listarReservas().subscribe(lista => (listaActualizada = lista));
      httpMock.expectOne(`${environment.apiUrl}/reservas`).flush({ data: [] });

      const creada = reserva({ rsr_id: 21, rsr_medico_id: 1, rsr_fecha: '2026-07-01', rsr_hora: '08:00', rsr_estado: 'confirmada' });
      let resultadoCrear: Reserva | undefined;
      service.crear({
        ci: '7123456', planificacionId: 10, hora: '08:00', modalidad: 'presencial'
      }).subscribe(r => (resultadoCrear = r));

      httpMock.expectOne(`${environment.apiUrl}/reservas`)
        .flush({ data: creada });

      expect(resultadoCrear).toEqual(creada);

      httpMock.expectOne(`${environment.apiUrl}/reservas`).flush({ data: [creada] });

      expect(listaActualizada).toEqual([creada]);
    });
  });

  describe('actualizarEstado', () => {
    it('debe hacer PATCH del nuevo estado y refrescar la lista', () => {
      service.listarReservas().subscribe();
      httpMock.expectOne(`${environment.apiUrl}/reservas`).flush({ data: [] });

      service.actualizarEstado(1, 'no_asistio', { motivoInasistencia: 'no_llego' }).subscribe();

      const req = httpMock.expectOne(`${environment.apiUrl}/reservas/1/estado`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({
        estado: 'no_asistio',
        motivoInasistencia: 'no_llego',
        motivoNoAsignada: undefined
      });
      req.flush({ data: {} });

      httpMock.expectOne(`${environment.apiUrl}/reservas`).flush({ data: [] });
    });
  });

  describe('filtros derivados de listarReservas', () => {
    const mockReservas = [
      reserva({ rsr_id: 1, rsr_medico_id: 1, rsr_asegurado_id: 1, rsr_fecha: '2026-06-15', rsr_hora: '09:00', rsr_estado: 'confirmada' }),
      reserva({ rsr_id: 2, rsr_medico_id: 2, rsr_asegurado_id: 2, rsr_fecha: '2026-06-16', rsr_hora: '10:00', rsr_estado: 'pendiente' })
    ];

    it('reservasPorFecha debe filtrar por rsr_fecha', () => {
      let resultado: Reserva[] | undefined;
      service.reservasPorFecha('2026-06-15').subscribe(r => (resultado = r));
      httpMock.expectOne(`${environment.apiUrl}/reservas`).flush({ data: mockReservas });

      expect(resultado).toEqual([mockReservas[0]]);
    });

    it('reservasPorMedico debe filtrar por rsr_medico_id', () => {
      let resultado: Reserva[] | undefined;
      service.reservasPorMedico(2).subscribe(r => (resultado = r));
      httpMock.expectOne(`${environment.apiUrl}/reservas`).flush({ data: mockReservas });

      expect(resultado).toEqual([mockReservas[1]]);
    });

    it('reservasPorAsegurado debe filtrar por rsr_asegurado_id', () => {
      let resultado: Reserva[] | undefined;
      service.reservasPorAsegurado(1).subscribe(r => (resultado = r));
      httpMock.expectOne(`${environment.apiUrl}/reservas`).flush({ data: mockReservas });

      expect(resultado).toEqual([mockReservas[0]]);
    });

    it('reservasPendientesHoy debe filtrar por la fecha de hoy y estado confirmada', () => {
      const hoy = new Date().toISOString().split('T')[0];
      const mixtas = [
        reserva({ rsr_id: 1, rsr_medico_id: 1, rsr_fecha: hoy, rsr_hora: '09:00', rsr_estado: 'atendida' }),
        reserva({ rsr_id: 2, rsr_medico_id: 1, rsr_fecha: hoy, rsr_hora: '10:00', rsr_estado: 'confirmada' })
      ];

      let resultado: Reserva[] | undefined;
      service.reservasPendientesHoy().subscribe(r => (resultado = r));
      httpMock.expectOne(`${environment.apiUrl}/reservas`).flush({ data: mixtas });

      expect(resultado).toEqual([mixtas[1]]);
    });
  });
});
