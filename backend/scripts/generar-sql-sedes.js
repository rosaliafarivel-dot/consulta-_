/** Genera archivos autocontenidos para Query Tool de pgAdmin; no conecta a la base. */
const fs = require('fs');
const path = require('path');
const catalogo = require('../config/sedes-institucionales.json');

function generarSql(soloHospital) {
  const sedes = soloHospital ? catalogo.sedes.filter(s => s.codigo === catalogo.sedeHospital) : catalogo.sedes;
  const json = JSON.stringify(sedes).replace(/'/g, "''");
  const institucion = catalogo.institucion.replace(/'/g, "''");
  return `-- INTEGRA: ${soloHospital ? 'CATALOGO DEL HOSPITAL DE OBRAJES' : 'CATALOGO PRINCIPAL Y DESARROLLO: TODAS LAS SEDES'}
-- Ejecutar completo en Query Tool, en la base destino correcta y con respaldo previo.
-- ${soloHospital ? 'SOLO en el servidor hospitalario. NO ejecutar en principal ni desarrollo.' : 'El mismo archivo sirve para principal y desarrollo, cada uno en su propia base.'}
-- Cambia catalogos activos. No elimina ni filtra pacientes, usuarios o movimientos.
-- No implementa sincronizacion ni aislamiento de datos entre servidores.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;
LOCK TABLE establecimientos, farmadoc_departamentos, farmadoc_sucursales IN SHARE ROW EXCLUSIVE MODE;

DO $sedes$
DECLARE
  sedes jsonb := '${json}'::jsonb;
  sede jsonb;
  establecimiento_id integer;
  departamento_id integer;
  sucursal_id integer;
  coincidencias integer;
  departamentos_elegidos integer[] := '{}';
  establecimientos_elegidos integer[] := '{}';
  sucursales_elegidas integer[] := '{}';
BEGIN
  FOR sede IN SELECT value FROM jsonb_array_elements(sedes) LOOP
    SELECT count(*), min(stb_id) INTO coincidencias, establecimiento_id
      FROM establecimientos WHERE stb_nombre = sede->>'nombre';
    IF coincidencias > 1 THEN
      RAISE EXCEPTION 'Establecimiento duplicado: %. No se aplicaron cambios.', sede->>'nombre';
    END IF;
    IF establecimiento_id IS NULL THEN
      INSERT INTO establecimientos
        (stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion,
         stb_telefono, stb_nivel, stb_ente_gestor, stb_estado)
      VALUES (sede->>'nombre', sede->>'tipo', sede->>'departamento', sede->>'ciudad',
        sede->>'direccion', sede->>'telefono', sede->>'nivel', '${institucion}', 'activo')
      RETURNING stb_id INTO establecimiento_id;
    ELSE
      UPDATE establecimientos SET stb_tipo = sede->>'tipo', stb_departamento = sede->>'departamento',
        stb_ciudad = sede->>'ciudad',
        stb_direccion = COALESCE(NULLIF(sede->>'direccion', ''), stb_direccion),
        stb_telefono = COALESCE(NULLIF(sede->>'telefono', ''), stb_telefono),
        stb_nivel = COALESCE(NULLIF(sede->>'nivel', ''), stb_nivel),
        stb_ente_gestor = '${institucion}', stb_estado = 'activo'
      WHERE stb_id = establecimiento_id;
    END IF;
    establecimientos_elegidos := array_append(establecimientos_elegidos, establecimiento_id);

    INSERT INTO farmadoc_departamentos (fdd_nombre, fdd_activo)
      VALUES (sede->>'departamento', true)
      ON CONFLICT (fdd_nombre) DO UPDATE SET fdd_activo = true
      RETURNING fdd_id INTO departamento_id;
    departamentos_elegidos := array_append(departamentos_elegidos, departamento_id);

    SELECT count(*), min(fds_id) INTO coincidencias, sucursal_id
      FROM farmadoc_sucursales
      WHERE fds_departamento_id = departamento_id AND
        (fds_nombre = sede->>'nombre' OR fds_nombre IN
          (SELECT jsonb_array_elements_text(sede->'aliasFarmacia')));
    IF coincidencias > 1 THEN
      RAISE EXCEPTION 'Sucursales ambiguas para %. No se aplicaron cambios.', sede->>'nombre';
    END IF;
    IF sucursal_id IS NULL THEN
      INSERT INTO farmadoc_sucursales (fds_nombre, fds_departamento_id, fds_direccion, fds_activo)
        VALUES (sede->>'nombre', departamento_id, NULLIF(sede->>'direccion', ''), true)
        RETURNING fds_id INTO sucursal_id;
    ELSE
      UPDATE farmadoc_sucursales SET fds_nombre = sede->>'nombre', fds_activo = true,
        fds_direccion = COALESCE(NULLIF(sede->>'direccion', ''), fds_direccion)
        WHERE fds_id = sucursal_id;
    END IF;
    sucursales_elegidas := array_append(sucursales_elegidas, sucursal_id);
  END LOOP;

  UPDATE establecimientos SET stb_estado = 'inactivo'
    WHERE NOT (stb_id = ANY(establecimientos_elegidos)) AND stb_estado <> 'inactivo';
  UPDATE farmadoc_sucursales SET fds_activo = false
    WHERE NOT (fds_id = ANY(sucursales_elegidas)) AND fds_activo;
  UPDATE farmadoc_departamentos SET fdd_activo = false
    WHERE NOT (fdd_id = ANY(departamentos_elegidos)) AND fdd_activo;

  IF (SELECT count(*) FROM establecimientos WHERE stb_estado = 'activo') <> ${sedes.length}
    OR (SELECT count(*) FROM farmadoc_sucursales WHERE fds_activo) <> ${sedes.length} THEN
    RAISE EXCEPTION 'No coincide la cantidad de sedes activas. No se aplicaron cambios.';
  END IF;
END;
$sedes$;

COMMIT;

-- Resultado esperado: ${sedes.length} establecimientos y ${sedes.length} sucursales activas.
SELECT current_database() AS base_aplicada, stb_id, stb_nombre, stb_estado
  FROM public.establecimientos WHERE stb_estado = 'activo' ORDER BY stb_nombre;
SELECT fds_id, fds_nombre, fds_activo FROM public.farmadoc_sucursales
  WHERE fds_activo ORDER BY fds_nombre;
`;
}

if (require.main === module) {
  const destino = path.join(__dirname, '..', '..', 'deploy', 'sedes');
  fs.mkdirSync(destino, { recursive: true });
  for (const [nombre, hospital] of [['01_principal_y_desarrollo.sql', false], ['02_solo_hospital.sql', true]]) {
    fs.writeFileSync(path.join(destino, nombre), generarSql(hospital), 'utf8');
    console.log(nombre);
  }
}
module.exports = { generarSql };
