import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Medicamento, Inventario, ReaccionAdversa } from '../models/farmacia.model';

@Injectable({ providedIn: 'root' })
export class FarmaciaService {

  constructor(private http: HttpClient) {}

  listarMedicamentos(): Observable<Medicamento[]> {
    return this.http.get<{ data: Medicamento[] }>(`${environment.apiUrl}/medicamentos`).pipe(
      map(({ data }) => data.filter(m => m.mdm_estado === 'activo'))
    );
  }

  crearMedicamento(datos: Partial<Medicamento>): Observable<Medicamento> {
    return this.http.post<{ data: Medicamento }>(`${environment.apiUrl}/medicamentos`, datos).pipe(map(({ data }) => data));
  }

  actualizarMedicamento(id: number, datos: Partial<Medicamento>): Observable<Medicamento> {
    return this.http.put<{ data: Medicamento }>(`${environment.apiUrl}/medicamentos/${id}`, datos).pipe(map(({ data }) => data));
  }

  obtenerReporte(): Observable<any> {
    return this.http.get<{ data: any }>(`${environment.apiUrl}/farmacia/reportes`).pipe(map(({ data }) => data));
  }

  buscarMedicamento(termino: string): Observable<Medicamento[]> {
    return this.listarMedicamentos().pipe(
      map(lista => lista.filter(m =>
        m.mdm_nombre_comercial.toLowerCase().includes(termino.toLowerCase()) ||
        m.mdm_principio_activo.toLowerCase().includes(termino.toLowerCase())
      ))
    );
  }

  listarInventario(): Observable<Inventario[]> {
    return this.http.get<{ data: Inventario[] }>(`${environment.apiUrl}/inventarios`).pipe(
      map(({ data }) => data)
    );
  }

  medicamentosStockBajo(): Observable<Inventario[]> {
    return this.listarInventario().pipe(
      map(lista => lista.filter(i => i.nvn_existencia <= i.nvn_stock_minimo))
    );
  }

  medicamentosProximosVencer(diasLimite: number = 90): Observable<Inventario[]> {
    const fechaLimite = new Date();
    fechaLimite.setDate(fechaLimite.getDate() + diasLimite);
    return this.listarInventario().pipe(
      map(lista => lista.filter(i => new Date(i.nvn_fecha_vencimiento) <= fechaLimite))
    );
  }

  listarReaccionesAdversas(): Observable<ReaccionAdversa[]> {
    return this.http.get<{ data: ReaccionAdversa[] }>(`${environment.apiUrl}/reacciones-adversas`).pipe(
      map(({ data }) => data)
    );
  }

  crearReaccionAdversa(datos: {
    paciente: string; medicamentoId: number; reaccion: string;
    gravedad: ReaccionAdversa['rva_gravedad']; descripcion: string; prescripcionId?: number;
  }): Observable<ReaccionAdversa> {
    return this.http.post<{ data: ReaccionAdversa }>(`${environment.apiUrl}/reacciones-adversas`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarSeguimientoReaccion(id: number, datos: { estado?: ReaccionAdversa['rva_estado']; notasSeguimiento?: string }): Observable<ReaccionAdversa> {
    return this.http.patch<{ data: ReaccionAdversa }>(`${environment.apiUrl}/reacciones-adversas/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }
}
