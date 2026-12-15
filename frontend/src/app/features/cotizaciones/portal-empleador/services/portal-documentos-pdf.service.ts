import { Injectable } from '@angular/core';
import { PortalDocumentosPlantilla } from './portal-documentos-plantilla';

export * from './portal-documentos-plantilla';

@Injectable({ providedIn: 'root' })
export class PortalDocumentosPdfService extends PortalDocumentosPlantilla {
  constructor() { super(); }
}