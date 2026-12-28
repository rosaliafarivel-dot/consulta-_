import { Component } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';

interface AccesoVigencia {
  titulo: string;
  descripcion: string;
  icono: string;
  ruta: string;
}

@Component({
  standalone: false,
  selector: 'app-inicio-vigencia',
  templateUrl: './inicio-vigencia.page.html',
  styleUrls: ['./inicio-vigencia.page.scss']
})
export class InicioVigenciaPage {
  readonly accesos: AccesoVigencia[];

  constructor(auth: AuthService) {
    const accesos: AccesoVigencia[] = [
      {
        titulo: 'Consulta de derechos',
        descripcion: 'Consulta titulares y beneficiarios, su afiliación y el estado de sus derechos.',
        icono: 'search-outline',
        ruta: '/vigencia-derechos/consulta'
      },
      {
        titulo: 'Bajas médicas (CIT)',
        descripcion: 'Registra y consulta certificados de incapacidad temporal y sus estados.',
        icono: 'medkit-outline',
        ruta: '/vigencia-derechos/incapacidades'
      },
      {
        titulo: 'Reportes',
        descripcion: 'Genera cuadros mensuales, informes de vigencia y reportes familiares.',
        icono: 'document-text-outline',
        ruta: '/vigencia-derechos/reportes'
      }
    ];

    if (auth.obtenerRolActual()?.rls_codigo === 'admin') {
      accesos.push({
        titulo: 'Historial de actividad',
        descripcion: 'Revisa las acciones registradas y el historial de cambios del módulo.',
        icono: 'time-outline',
        ruta: '/vigencia-derechos/historial-de-actividad'
      });
    }
    this.accesos = accesos;
  }
}
