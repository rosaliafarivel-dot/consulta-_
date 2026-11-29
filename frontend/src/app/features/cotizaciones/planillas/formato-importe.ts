const bolivianos = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatoImporte(valor: string) {
  const [entero, centavos = '00'] = valor.split('.');
  // El entero de los importes oficiales entre las gestiones admitidas cabe en un entero exacto de JavaScript.
  return 'Bs ' + bolivianos.formatToParts(Number(entero)).map(p => p.type === 'fraction' ? centavos.padEnd(2, '0') : p.value).join('');
}
