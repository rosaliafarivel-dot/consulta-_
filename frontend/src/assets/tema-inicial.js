(function () {
  let preferencia;
  try {
    preferencia = JSON.parse(localStorage.getItem('integra_tema'));
  } catch {
    preferencia = null;
  }
  const oscuro = preferencia === 'oscuro' ||
    (preferencia !== 'claro' && matchMedia('(prefers-color-scheme: dark)').matches);

  const base = new URL(document.baseURI).pathname;
  const ruta = location.pathname.slice(base.length).replace(/^\/+/, '');
  const integra = !/^(?:portal-empleador|verificar\/documento)(?:[\/;]|$)/.test(ruta);
  const raiz = document.documentElement;
  raiz.classList.toggle('tema-integra', integra);
  raiz.classList.toggle('ion-palette-dark', oscuro);
  const color = integra ? (oscuro ? '#221C17' : '#F3EFE7') : (oscuro ? '#16121F' : '#F5F3F8');
  document.querySelector('meta[name="theme-color"]').content = color;
})();
