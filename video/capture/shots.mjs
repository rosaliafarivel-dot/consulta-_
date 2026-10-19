// Shot list for the promo video. `name` becomes <name>.png in public/capturas/
// and is referenced from src/timeline.ts.

export const SHOTS = [
  // Capítulo 1 — La llegada
  { name: 'afiliacion-validar-derechos', route: '/afiliacion/validar-derechos' },
  { name: 'reserva-fichas-nueva', route: '/reserva-fichas/nueva' },
  {
    name: 'reserva-fichas-agenda',
    route: '/reserva-fichas/agenda',
    // La agenda abre en la fecha de hoy, que no tiene reservas sembradas.
    preparar: async pagina => {
      const fecha = pagina.locator('input[type="date"]').first();
      await fecha.fill('2026-09-15');
      await fecha.dispatchEvent('change');
      await pagina.waitForTimeout(800);
    },
  },
  { name: 'reserva-fichas-planificacion', route: '/reserva-fichas/planificacion' },
  { name: 'reserva-fichas-consultorios', route: '/reserva-fichas/consultorios' },
  { name: 'reserva-fichas-indicadores', route: '/reserva-fichas/indicadores' },

  // Capítulo 2 — La consulta
  { name: 'consulta-externa-admision', route: '/consulta-externa/admision' },
  { name: 'consulta-externa-signos-vitales', route: '/consulta-externa/signos-vitales' },
  { name: 'consulta-externa-consulta', route: '/consulta-externa/consulta' },
  { name: 'consulta-externa-prescripcion', route: '/consulta-externa/prescripcion' },
  { name: 'consulta-externa-interconsultas', route: '/consulta-externa/interconsultas' },

  // Capítulo 3 — El diagnóstico
  { name: 'laboratorio-solicitudes', route: '/examenes-diagnostico/laboratorio/solicitudes' },
  { name: 'laboratorio-muestras', route: '/examenes-diagnostico/laboratorio/muestras' },
  { name: 'laboratorio-resultados', route: '/examenes-diagnostico/laboratorio/resultados' },
  { name: 'imagenologia-programacion', route: '/examenes-diagnostico/imagenologia/programacion' },
  { name: 'imagenologia-informes', route: '/examenes-diagnostico/imagenologia/informes' },

  // Capítulo 4 — La hospitalización
  { name: 'internacion-camas', route: '/internacion/camas' },
  { name: 'internacion-ingresos', route: '/internacion/ingresos' },
  { name: 'internacion-evolucion', route: '/internacion/evolucion' },
  { name: 'internacion-kardex', route: '/internacion/kardex' },
  { name: 'internacion-dietas', route: '/internacion/dietas' },
  { name: 'quirurgico-programacion', route: '/quirurgico/programacion' },
  { name: 'quirurgico-quirofanos', route: '/quirurgico/quirofanos' },
  { name: 'quirurgico-preoperatorio', route: '/quirurgico/preoperatorio' },
  { name: 'quirurgico-intraoperatorio', route: '/quirurgico/intraoperatorio' },
  { name: 'quirurgico-postoperatorio', route: '/quirurgico/postoperatorio' },
  { name: 'uti-monitoreo', route: '/uti/monitoreo' },

  // Capítulo 5 — Farmacia y logística
  { name: 'farmacia-dispensacion', route: '/farmacia/dispensacion' },
  { name: 'farmacia-inventario', route: '/farmacia/inventario' },
  { name: 'farmacia-farmacovigilancia', route: '/farmacia/farmacovigilancia' },
  { name: 'almacenes-remisiones', route: '/almacenes/remisiones' },
  { name: 'banco-sangre-inventario', route: '/banco-sangre/inventario' },

  // Capítulo 6 — Gestión y supervisión
  { name: 'historia-clinica-trazabilidad', route: '/historia-clinica/trazabilidad' },
  { name: 'seguridad-roles', route: '/seguridad/roles' },
  { name: 'seguridad-permisos', route: '/seguridad/permisos' },
  { name: 'configurar-interoperabilidad', route: '/configurar/interoperabilidad' },
  { name: 'asuss-tablero', route: '/asuss/tablero' },
  { name: 'asuss-dashboard', route: '/asuss/dashboard' },

  // Escena 6 — mosaico de módulos
  { name: 'mosaico-vacunacion', route: '/vacunacion/aplicaciones' },
  { name: 'mosaico-epidemiologia', route: '/epidemiologia/notificaciones' },
  { name: 'mosaico-ambulancias', route: '/ambulancias/flota' },
  { name: 'mosaico-odontologia', route: '/odontologia/consultas' },
  { name: 'mosaico-trabajo-social', route: '/trabajo-social/casos' },
  { name: 'mosaico-personal-salud', route: '/personal-salud/medicos' },
  { name: 'mosaico-beneficiarios', route: '/afiliacion/beneficiarios' },
  { name: 'mosaico-empresas', route: '/afiliacion/empresas' },
  { name: 'mosaico-especialidades', route: '/reserva-fichas/especialidades' },
  { name: 'mosaico-ausencias', route: '/reserva-fichas/ausencias' },
  { name: 'mosaico-catalogo-lab', route: '/examenes-diagnostico/laboratorio/catalogo' },
  { name: 'mosaico-equipamiento', route: '/examenes-diagnostico/imagenologia/equipamiento' },
  { name: 'mosaico-emergencias', route: '/emergencias/triaje' },
  { name: 'mosaico-uti-camas', route: '/uti/camas' },
  { name: 'mosaico-almacenes-gestion', route: '/almacenes/gestion' },
  { name: 'mosaico-farmacia-catalogo', route: '/farmacia/catalogo' },
  { name: 'mosaico-banco-sangre-donantes', route: '/banco-sangre/donantes' },
  { name: 'mosaico-historia-clinica-buscar', route: '/historia-clinica/buscar' },
  { name: 'mosaico-seguridad-usuarios', route: '/seguridad/usuarios' },
  { name: 'mosaico-landing', route: '/landing' },
];
