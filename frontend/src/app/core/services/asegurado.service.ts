import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Asegurado, Beneficiario, Empresa } from '../models/asegurado.model';

@Injectable({ providedIn: 'root' })
export class AseguradoService {

  constructor(private http: HttpClient) {}

  listarAsegurados(): Observable<Asegurado[]> {
    return this.http.get<{ data: Asegurado[] }>(`${environment.apiUrl}/asegurados`).pipe(
      map(({ data }) => data)
    );
  }

  buscarPorCi(ci: string): Observable<Asegurado | undefined> {
    return this.listarAsegurados().pipe(
      map(lista => lista.find(a => a.sgr_ci === ci))
    );
  }

  buscarPorId(id: number): Observable<Asegurado | undefined> {
    return this.listarAsegurados().pipe(
      map(lista => lista.find(a => a.sgr_id === id))
    );
  }

  validarDerechos(ci: string): Observable<{ valido: boolean; asegurado?: Asegurado; mensaje: string }> {
    return this.buscarPorCi(ci).pipe(
      map(asegurado => {
        if (!asegurado) {
          return { valido: false, mensaje: 'Asegurado no encontrado en el padrón' };
        }
        if (asegurado.sgr_estado !== 'activo') {
          return { valido: false, asegurado, mensaje: `Asegurado con estado: ${asegurado.sgr_estado}` };
        }
        return { valido: true, asegurado, mensaje: 'Asegurado con derechos vigentes' };
      })
    );
  }

  crearAsegurado(datos: Partial<Asegurado>): Observable<Asegurado> {
    return this.http.post<{ data: Asegurado }>(`${environment.apiUrl}/asegurados`, datos).pipe(map(({ data }) => data));
  }

  actualizarAsegurado(id: number, datos: Partial<Asegurado>): Observable<Asegurado> {
    return this.http.put<{ data: Asegurado }>(`${environment.apiUrl}/asegurados/${id}`, datos).pipe(map(({ data }) => data));
  }

  crearEmpresa(datos: Partial<Empresa>): Observable<Empresa> {
    return this.http.post<{ data: Empresa }>(`${environment.apiUrl}/empresas`, datos).pipe(map(({ data }) => data));
  }

  actualizarEmpresa(id: number, datos: Partial<Empresa>): Observable<Empresa> {
    return this.http.put<{ data: Empresa }>(`${environment.apiUrl}/empresas/${id}`, datos).pipe(map(({ data }) => data));
  }

  crearBeneficiario(datos: Partial<Beneficiario>): Observable<Beneficiario> {
    return this.http.post<{ data: Beneficiario }>(`${environment.apiUrl}/beneficiarios`, datos).pipe(map(({ data }) => data));
  }

  actualizarBeneficiario(id: number, datos: Partial<Beneficiario>): Observable<Beneficiario> {
    return this.http.put<{ data: Beneficiario }>(`${environment.apiUrl}/beneficiarios/${id}`, datos).pipe(map(({ data }) => data));
  }

  listarBeneficiarios(): Observable<Beneficiario[]> {
    return this.http.get<{ data: Beneficiario[] }>(`${environment.apiUrl}/beneficiarios`).pipe(
      map(({ data }) => data)
    );
  }

  buscarBeneficiarioPorCi(ci: string): Observable<Beneficiario | undefined> {
    return this.listarBeneficiarios().pipe(
      map(lista => lista.find(b => b.bnf_ci === ci))
    );
  }

  beneficiariosDeAsegurado(aseguradoId: number): Observable<Beneficiario[]> {
    return this.listarBeneficiarios().pipe(
      map(lista => lista.filter(b => b.bnf_asegurado_id === aseguradoId && b.bnf_estado === 'activo'))
    );
  }

  listarEmpresas(): Observable<Empresa[]> {
    return this.http.get<{ data: Empresa[] }>(`${environment.apiUrl}/empresas`).pipe(
      map(({ data }) => data)
    );
  }
}
