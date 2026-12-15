const documentos = require('./documentos.service');

function emitirReporte({ tipo, titulo, nombre, datos, usuario, renderizar, empresaId, gestion }) {
  const { consultadoEn, pagina, paginas, tamano, ...fuente } = datos;
  const { pagina: paginaFiltro, tamano: tamanoFiltro, ...filtros } = datos.filtros ?? {};
  fuente.filtros = filtros;
  return documentos.emitir({
    origen: 'REPORTES_COTIZACIONES',
    referencia: documentos.revisionDe({ tipo, empresaId, gestion, filtros }),
    empresaId, gestion, tipo, titulo, nombre,
    revision: documentos.revisionDe(fuente),
    usuarioId: usuario.id,
    renderizar: () => renderizar(datos),
  });
}

module.exports = { emitirReporte };
