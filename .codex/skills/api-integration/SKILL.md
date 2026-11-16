---
name: api-integration
description: Desarrolla conexiones con APIs y servicios externos o internos. Diseña endpoints en Express, clientes HTTP en Angular, manejo de errores, interceptores, DTOs, timeouts y normalización de respuestas. Úsalo al integrar servicios frontend/backend o APIs externas (ASUSS, SIN, Segip, bancos).
---

# Skill: API Integration (Integrador de APIs y Servicios)

Esta skill establece las normas y procedimientos para conectar el frontend de Angular con el backend de Node.js/Express, así como para consumir servicios externos institucionales (ASUSS, SIN, Segip, entidades financieras). Es compatible con **Antigravity** y **Codex**.

---

## 1. Patrones de Integración en el Backend (Express)

### A. Estructura Estándar de Respuesta HTTP
Todas las respuestas de API deben seguir un formato coherente:
```json
{
  "ok": true,
  "data": { ... },
  "mensaje": "Operación completada exitosamente",
  "meta": { "total": 100, "page": 1 }
}
```
En caso de error:
```json
{
  "ok": false,
  "error": "DESCRIPCION_DEL_ERROR",
  "detalles": [ "Campo requerido: numeroPatronal" ],
  "codigoEstado": 400
}
```

### B. Manejo de Errores y Validaciones
- Validar siempre los parámetros de entrada (`req.body`, `req.params`, `req.query`) antes de ejecutar la lógica de negocio.
- Usar bloques `try/catch` con propagación limpia al middleware global de errores (`next(error)`).
- Devolver los códigos HTTP semánticos correctos: `200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `500 Internal Server Error`.

---

## 2. Patrones de Integración en el Frontend (Angular 18)

### A. Servicios de Consumo HTTP
- Utilizar `HttpClient` inyectado en servicios dedicados de Angular (ej. `CotizacionesApiService`).
- Definir tipos e interfaces estrictas para cada petición y respuesta (nunca usar `Observable<any>` salvo justificación de prototipado rápido).
- Implementar manejo reactivo de errores mediante el operador `catchError` de RxJS:
```typescript
getTramitePorCut(cut: string): Observable<CotizacionTramiteDto> {
  return this.http.get<ApiResponse<CotizacionTramiteDto>>(`${this.apiUrl}/tramites/${cut}`).pipe(
    map(res => res.data),
    catchError(err => {
      console.error('Error al consultar trámite por CUT:', err);
      return throwError(() => new Error(err.error?.mensaje || 'Error de comunicación con el servidor'));
    })
  );
}
```

### B. Interceptores y Headers
- Configurar cabeceras obligatorias (`Content-Type: application/json`).
- Si la ruta requiere autenticación, inyectar el token Bearer o sesión correspondiente desde `StorageService`.

---

## 3. Checklist de Integración de API
- [ ] ¿El endpoint está probado con `curl`, Postman o tests automatizados antes de integrarlo en la UI?
- [ ] ¿Se contempla el estado de carga (`loading = true/false`) en la interfaz de Angular durante la petición?
- [ ] ¿Se muestra un mensaje amigable al usuario (toast, alert) cuando la API responde con un error?
- [ ] ¿Los timeouts y reintentos están previstos para llamadas a servicios externos lentos?
- [ ] ¿Los datos sensibles o contraseñas no se envían por query params en peticiones GET?
