const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const frontend = path.resolve(__dirname, '../../frontend/src');
const salida = path.resolve(__dirname, '../generated/documentos');
const plantillas = [
  'app/core/utils/numero-a-letras.util.ts',
  'app/features/cotizaciones/portal-empleador/services/portal-documentos-plantilla.ts',
  'app/features/cotizaciones/planillas/documentos-portal.ts',
  'app/features/cotizaciones/convenios/convenios-plantillas.ts',
];

for (const archivo of plantillas) {
  const source = fs.readFileSync(path.join(frontend, archivo), 'utf8');
  const compilado = ts.transpileModule(source, {
    fileName: archivo,
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  if (compilado.diagnostics.length) {
    throw new Error(compilado.diagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n'));
  }
  const destino = path.join(salida, archivo.replace(/\.ts$/, '.js'));
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, compilado.outputText);
  console.log(`Compilado: ${path.relative(path.resolve(__dirname, '..'), destino)}`);
}
