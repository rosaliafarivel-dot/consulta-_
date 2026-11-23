/** Une las fases ya verificadas en una transacción: clasificar antes de ocultar sedes. */
const fs = require('fs');
const path = require('path');
const archivos = ['01_principal_y_desarrollo.sql', '03_afiliados_por_sede.sql', '04_sedes_todos_modulos.sql', '02_solo_hospital.sql'];

function sinTransaccion(texto, archivo) {
  if ((texto.match(/^BEGIN;\s*$/gm) || []).length !== 1 || (texto.match(/^COMMIT;\s*$/gm) || []).length !== 1) {
    throw new Error('Se esperaba una sola transacción exterior en ' + archivo);
  }
  return texto.replace(/^BEGIN;\s*$/m, '-- Transacción exterior del paquete hospitalario.').replace(/^COMMIT;\s*$/m, '-- Se confirma al finalizar todas las fases.');
}

function generar() {
  const directorio = path.resolve(__dirname, '../../deploy/sedes');
  const fases = archivos.map(archivo => `\n-- FASE ${archivo}\n` + sinTransaccion(fs.readFileSync(path.join(directorio, archivo), 'utf8'), archivo));
  const sql = `-- INTEGRA: preparar la copia del HOSPITAL DE OBRAJES conservando datos.
-- Sólo hospital, con respaldo previo y backend detenido. No ejecutar en principal/Windows.
-- Clasifica la copia completa y luego limita el catálogo activo al hospital.
-- No borra los registros de otras sedes ni implementa sincronización.
-- Incluye una sola transacción: ante un error, ROLLBACK y revisar.
SELECT current_database() AS base, inet_server_addr() AS servidor;
BEGIN;
SET LOCAL lock_timeout = '10s';
${fases.join('\n')}

-- La copia pudo conservar la configuración del central: desactivarla aquí.
CREATE TABLE IF NOT EXISTS public.integra_configuracion_servidor (
  id smallint PRIMARY KEY CHECK (id = 1),
  nombre text NOT NULL DEFAULT 'Servidor principal',
  perfil text NOT NULL CHECK (perfil IN ('principal', 'sucursal')),
  habilitado boolean NOT NULL DEFAULT false,
  base_datos text NOT NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.integra_configuracion_servidor
 (id, nombre, perfil, habilitado, base_datos, actualizado_en)
VALUES (1, 'Hospital de Obrajes', 'sucursal', false, current_database(), now())
ON CONFLICT (id) DO UPDATE SET nombre=EXCLUDED.nombre, perfil=EXCLUDED.perfil,
 habilitado=EXCLUDED.habilitado, base_datos=EXCLUDED.base_datos, actualizado_en=now();

DO $comprobar_hospital$
BEGIN
 IF (SELECT count(*) FROM establecimientos WHERE stb_estado='activo') <> 1 OR
    NOT EXISTS (SELECT 1 FROM establecimientos WHERE stb_estado='activo' AND
      stb_nombre='Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.') THEN
  RAISE EXCEPTION 'El catálogo final no quedó limitado al hospital; se revierte todo';
 END IF;
 IF (SELECT count(*) FROM farmadoc_sucursales WHERE fds_activo) <> 1 THEN
  RAISE EXCEPTION 'Farmacia no quedó con una sucursal activa; se revierte todo';
 END IF;
END $comprobar_hospital$;
COMMIT;
SELECT stb_id, stb_nombre, stb_estado FROM establecimientos WHERE stb_estado='activo';
SELECT nombre, perfil, habilitado FROM public.integra_configuracion_servidor WHERE id=1;
`;
  const destino = path.join(directorio, '07_preparar_hospital_desde_copia.sql');
  fs.writeFileSync(destino, sql);
  return destino;
}
if (require.main === module) console.log(generar());
module.exports = { generar, sinTransaccion };
