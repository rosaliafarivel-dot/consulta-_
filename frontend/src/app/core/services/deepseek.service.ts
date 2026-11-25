import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Diagnostico } from '../models/clinico.model';
import { Medicamento } from './clinico.service';

export interface ExtraccionSignosVitales {
  peso?: string;
  talla?: string;
  temperatura?: string;
  presionArterial?: string;
  saturacion?: string;
  frecuenciaCardiaca?: string;
  frecuenciaRespiratoria?: string;
  camposFaltantes: string[];
}

export interface ItemPrescripcionExtraido {
  medicamentoId: number;
  dosis: string;
  frecuencia: string;
  duracion: string;
}

export interface ExtraccionPrescripcion {
  diagnosticoId?: number | null;
  items?: ItemPrescripcionExtraido[];
  camposFaltantes: string[];
}

export interface ExtraccionConsulta {
  subjetivo?: string;
  objetivo?: string;
  analisis?: string;
  plan?: string;
  diagnosticoId?: number | null;
  diagnosticoTipo?: 'definitivo' | 'presuntivo';
  indicaciones?: string;
  camposFaltantes: string[];
}

export interface FormConsulta {
  subjetivo: string;
  objetivo: string;
  analisis: string;
  plan: string;
  diagnosticoId: number | null;
  diagnosticoTipo: 'definitivo' | 'presuntivo';
  indicaciones: string;
}

export interface ExtraccionSolicitudEstudio {
  paciente?: string;
  ci?: string;
  medicoSolicitante?: string;
  urgente?: boolean;
  estudiosMencionados?: string[];
  camposFaltantes: string[];
}

export interface ExtraccionReaccionAdversa {
  paciente?: string;
  medicamentoId?: number | null;
  reaccion?: string;
  gravedad?: string;
  descripcion?: string;
  camposFaltantes: string[];
}

@Injectable({ providedIn: 'root' })
export class DeepseekService {

  constructor(private http: HttpClient) {}

  extraerCampos(
    transcripcion: string,
    diagnosticos: Diagnostico[],
    formActual?: Partial<FormConsulta>
  ): Observable<ExtraccionConsulta> {
    const listaCie10 = diagnosticos
      .slice(0, 200)
      .map(d => `${d.dgn_id}|${d.dgn_codigo_cie10}|${d.dgn_nombre}`)
      .join('\n');

    const estadoActual = formActual
      ? JSON.stringify({
          subjetivo: formActual.subjetivo || '',
          objetivo: formActual.objetivo || '',
          analisis: formActual.analisis || '',
          plan: formActual.plan || '',
          diagnosticoId: formActual.diagnosticoId ?? null,
          diagnosticoTipo: formActual.diagnosticoTipo || 'definitivo',
          indicaciones: formActual.indicaciones || ''
        })
      : '{}';

    const systemPrompt = `Eres un asistente clínico especializado en documentación médica SOAP.
Tu única tarea es extraer información de una transcripción de voz y mapearla a campos de un formulario médico.
Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional, sin markdown.

Campos del formulario SOAP:
- subjetivo: lo que refiere el paciente (motivo de consulta, síntomas)
- objetivo: hallazgos al examen físico
- analisis: interpretación clínica / impresión diagnóstica
- plan: plan de manejo (estudios, seguimiento, derivaciones)
- diagnosticoId: número entero del ID del diagnóstico CIE-10 (de la lista provista)
- diagnosticoTipo: "definitivo" o "presuntivo"
- indicaciones: indicaciones al paciente (cuidados, reposo, dieta)
- camposFaltantes: arreglo con nombres de los campos requeridos aún vacíos (subjetivo, objetivo, analisis, plan, diagnosticoId)

Reglas:
1. Completa solo los campos mencionados en la transcripción. No inventes datos.
2. Si el estado actual ya tiene un campo con valor, NO lo sobreescribas a menos que la transcripción provea información mejor.
3. Para diagnosticoId, elige el ID de la lista CIE-10 que mejor corresponda. Si no hay coincidencia clara, usa null.
4. camposFaltantes debe listar los campos requeridos (subjetivo, objetivo, analisis, plan, diagnosticoId) que sigan nulos/vacíos después de aplicar la extracción. diagnosticoTipo e indicaciones son opcionales: nunca deben incluirse en camposFaltantes.`;

    const userMessage = `Transcripción del médico:
"${transcripcion}"

Estado actual del formulario:
${estadoActual}

Lista de diagnósticos CIE-10 disponibles (formato: id|codigo|nombre):
${listaCie10}

Extrae la información y devuelve el JSON.`;

    return this.extraerJson<ExtraccionConsulta>(systemPrompt, userMessage);
  }

  extraerSignosVitales(
    transcripcion: string,
    formActual?: Partial<ExtraccionSignosVitales>
  ): Observable<ExtraccionSignosVitales> {
    const estadoActual = formActual ? JSON.stringify(formActual) : '{}';

    const systemPrompt = `Eres un asistente clínico especializado en documentación de signos vitales.
Tu única tarea es extraer información de una transcripción de voz y mapearla a campos de un formulario de signos vitales.
Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional, sin markdown.

Campos del formulario:
- peso: en kilogramos, solo el número (ej: "70")
- talla: en centímetros, solo el número (ej: "170")
- temperatura: en grados Celsius, solo el número (ej: "36.5")
- presionArterial: formato "sistólica/diastólica" (ej: "120/80")
- saturacion: porcentaje de saturación de oxígeno, solo el número (ej: "98")
- frecuenciaCardiaca: latidos por minuto, solo el número (ej: "72")
- frecuenciaRespiratoria: respiraciones por minuto, solo el número (ej: "16")
- camposFaltantes: arreglo con nombres de los campos requeridos aún vacíos (peso, talla, temperatura, presionArterial, saturacion, frecuenciaCardiaca, frecuenciaRespiratoria)

Reglas:
1. Completa solo los campos mencionados en la transcripción. No inventes datos.
2. Si el estado actual ya tiene un campo con valor, NO lo sobreescribas.
3. camposFaltantes debe listar los campos que sigan vacíos después de aplicar la extracción.`;

    const userMessage = `Transcripción del médico:
"${transcripcion}"

Estado actual del formulario:
${estadoActual}

Extrae la información y devuelve el JSON.`;

    return this.extraerJson<ExtraccionSignosVitales>(systemPrompt, userMessage);
  }

  extraerPrescripcion(
    transcripcion: string,
    medicamentos: Medicamento[],
    diagnosticos: Diagnostico[]
  ): Observable<ExtraccionPrescripcion> {
    const normalizar = (valor: string) => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const palabras = new Set(normalizar(transcripcion).split(/[^a-z0-9]+/).filter(p => p.length >= 3));
    const puntuacion = (m: Medicamento) => [m.mdm_nombre_comercial, m.mdm_principio_activo]
      .reduce((total, nombre) => total + normalizar(nombre || '').split(/[^a-z0-9]+/)
        .filter(p => p.length >= 3 && palabras.has(p)).length, 0);
    const listaMedicamentos = [...medicamentos].sort((a, b) => puntuacion(b) - puntuacion(a))
      .slice(0, 200)
      .map(m => `${m.mdm_id}|${m.mdm_nombre_comercial}|${m.mdm_principio_activo}|${m.mdm_concentracion}|${m.mdm_forma_farmaceutica}`)
      .join('\n');
    const listaCie10 = diagnosticos
      .slice(0, 200)
      .map(d => `${d.dgn_id}|${d.dgn_codigo_cie10}|${d.dgn_nombre}`)
      .join('\n');

    const systemPrompt = `Eres un asistente clínico especializado en documentación de prescripciones médicas.
Tu única tarea es extraer información de una transcripción de voz y mapearla a una receta médica.
Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional, sin markdown.

Campos a extraer:
- diagnosticoId: número entero del ID del diagnóstico CIE-10 (de la lista provista), o null si no hay coincidencia clara
- items: arreglo de medicamentos mencionados, cada uno con: medicamentoId (número entero, ID de la lista de medicamentos provista), dosis (texto, ej: "1 tableta"), frecuencia (texto, ej: "Cada 8 horas"), duracion (texto, ej: "7 días")
- camposFaltantes: siempre un arreglo vacío []

Reglas:
1. Solo incluye medicamentos que existan en la lista provista (coincidencia por nombre). Si el médico menciona un medicamento que no está en la lista, ignóralo (no lo inventes ni lo aproximes).
2. Incluye el medicamento identificado aunque falte dosis, frecuencia o duración. Deja cada campo ausente como cadena vacía.
3. No inventes datos ni completes indicaciones por conocimiento médico. Si existen varias presentaciones o concentraciones y el dictado no permite distinguirlas, no elijas una arbitrariamente.
4. Identifica el medicamento por nombre comercial o principio activo, únicamente si hay una coincidencia clara.`;

    const userMessage = `Transcripción del médico:
"${transcripcion}"

Lista de medicamentos disponibles (formato: id|nombre comercial|principio activo|concentración|forma):
${listaMedicamentos}

Lista de diagnósticos CIE-10 disponibles (formato: id|codigo|nombre):
${listaCie10}

Extrae la información y devuelve el JSON.`;

    return this.extraerJson<ExtraccionPrescripcion>(systemPrompt, userMessage);
  }

  extraerSolicitudEstudio(
    transcripcion: string,
    catalogoEstudios: string[],
    formActual?: { paciente?: string; ci?: string; medicoSolicitante?: string; urgente?: boolean }
  ): Observable<ExtraccionSolicitudEstudio> {
    const estadoActual = formActual ? JSON.stringify(formActual) : '{}';
    const listaEstudios = catalogoEstudios.slice(0, 200).join('\n');

    const systemPrompt = `Eres un asistente clínico especializado en documentación de solicitudes de estudios complementarios (laboratorio e imagenología).
Tu única tarea es extraer información de una transcripción de voz y mapearla a una solicitud de estudio.
Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional, sin markdown.

Campos a extraer:
- paciente: nombre completo del paciente
- ci: número de carnet de identidad, solo dígitos
- medicoSolicitante: nombre del médico que solicita
- urgente: true si se menciona urgencia/prioridad, false en caso contrario
- estudiosMencionados: arreglo de nombres de estudios mencionados, SOLO si coinciden (o son muy similares) a alguno de la lista provista
- camposFaltantes: arreglo con nombres de los campos requeridos aún vacíos (paciente, ci, medicoSolicitante, estudiosMencionados)

Reglas:
1. Completa solo los campos mencionados en la transcripción. No inventes datos.
2. Si el estado actual ya tiene un campo con valor, NO lo sobreescribas.
3. Solo incluye en estudiosMencionados nombres que existan en la lista provista. Si se menciona un estudio que no está en la lista, ignóralo.
4. camposFaltantes debe listar los campos requeridos que sigan vacíos después de aplicar la extracción.`;

    const userMessage = `Transcripción del médico:
"${transcripcion}"

Estado actual del formulario:
${estadoActual}

Lista de estudios disponibles:
${listaEstudios}

Extrae la información y devuelve el JSON.`;

    return this.extraerJson<ExtraccionSolicitudEstudio>(systemPrompt, userMessage);
  }

  extraerReaccionAdversa(
    transcripcion: string,
    medicamentos: Medicamento[],
    formActual?: { paciente?: string; medicamentoId?: number | null; reaccion?: string; gravedad?: string; descripcion?: string }
  ): Observable<ExtraccionReaccionAdversa> {
    const estadoActual = formActual ? JSON.stringify(formActual) : '{}';
    const listaMedicamentos = medicamentos
      .slice(0, 200)
      .map(m => `${m.mdm_id}|${m.mdm_nombre_comercial}`)
      .join('\n');

    const systemPrompt = `Eres un asistente clínico especializado en farmacovigilancia (reporte de reacciones adversas a medicamentos).
Tu única tarea es extraer información de una transcripción de voz y mapearla a un reporte de reacción adversa.
Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional, sin markdown.

Campos a extraer:
- paciente: nombre completo del paciente
- medicamentoId: número entero del ID del medicamento (de la lista provista) que causó la reacción, o null si no hay coincidencia clara
- reaccion: descripción breve de la reacción (ej: "Erupción cutánea", "Náuseas")
- gravedad: "leve", "moderada" o "grave"
- descripcion: descripción detallada de la reacción y contexto
- camposFaltantes: arreglo con nombres de los campos requeridos aún vacíos (paciente, medicamentoId, reaccion)

Reglas:
1. Completa solo los campos mencionados en la transcripción. No inventes datos.
2. Si el estado actual ya tiene un campo con valor, NO lo sobreescribas.
3. Solo asigna medicamentoId si el medicamento existe en la lista provista (coincidencia por nombre).
4. camposFaltantes debe listar los campos requeridos que sigan vacíos después de aplicar la extracción. gravedad y descripcion son opcionales: nunca deben incluirse en camposFaltantes.`;

    const userMessage = `Transcripción:
"${transcripcion}"

Estado actual del formulario:
${estadoActual}

Lista de medicamentos disponibles (formato: id|nombre):
${listaMedicamentos}

Extrae la información y devuelve el JSON.`;

    return this.extraerJson<ExtraccionReaccionAdversa>(systemPrompt, userMessage);
  }

  private extraerJson<T extends { camposFaltantes: string[] }>(
    systemPrompt: string,
    userMessage: string
  ): Observable<T> {
    return this.http
      .post<{ data: { content: string } }>(`${environment.apiUrl}/ia/extraer`, { systemPrompt, userMessage })
      .pipe(
        map(({ data }) => {
          const parsed = JSON.parse(data.content || '{}') as T;
          if (!Array.isArray(parsed.camposFaltantes)) {
            parsed.camposFaltantes = [];
          }
          return parsed;
        }),
        catchError(err => {
          const msg = err?.error?.error?.message || err?.message || 'Error al contactar el servicio de IA';
          return throwError(() => new Error(msg));
        })
      );
  }
}
