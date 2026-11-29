'use strict';
const { igual, Pendiente } = require('./aplicador');
const q = s => '"' + s.replace(/"/g, '""') + '"';

function validarCopia(nombre) {
  if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(nombre || '')) throw Error('SOLO_COPIA_DE_REVISION');
}

// Adaptador PostgreSQL deliberadamente limitado a simulación en una copia.
// Las correspondencias y políticas vienen de una conciliación revisada; no se
// generan por compartir IDs. No incluye ninguna vía para escribir en integra.
function crearAlmacenCopia(prisma, opciones) {
  validarCopia(opciones.base);
  const meta = new Map(opciones.metadatos.map(m => [m.modelo, m]));
  const { canon } = require('./aplicador');
  const mapas = new Map();
  for (const a of opciones.identidades) {
    if (!['principal', 'hospital'].includes(a.origen) || a.verificada !== true) throw Error('MAPA_NO_VERIFICADO');
    const k = canon([a.origen, a.modelo, a.claveOrigen]);
    if (mapas.has(k) && !igual(mapas.get(k), a.claveLocal)) throw Error('MAPA_AMBIGUO');
    mapas.set(k, a.claveLocal);
  }
  const conPk = (m, pk) => {
    if (!meta.has(m.modelo) || meta.get(m.modelo) !== m || !igual(Object.keys(pk).sort(), m.claves.slice().sort()))
      throw Error('METADATOS_INVALIDOS');
    return `public.${q(m.tabla)} t CROSS JOIN jsonb_populate_record(NULL::public.${q(m.tabla)},$1::jsonb) k
      WHERE ${m.claves.map(c => `t.${q(c)}=k.${q(c)}`).join(' AND ')}`;
  };
  return {
    async transaccion(fn) {
      const rollback = Symbol('SIMULACION_REVERTIDA');
      try {
        return await prisma.$transaction(async tx => {
          const [db] = await tx.$queryRawUnsafe('SELECT current_database() AS nombre');
          if (db.nombre !== opciones.base) throw Error('DESTINO_DISTINTO_DE_COPIA');
          await tx.$executeRawUnsafe("SET LOCAL lock_timeout='2s'");
          const aplicados = new Set();
          const almacen = {
            metadatos: async nombre => meta.get(nombre),
            politica: async nombre => opciones.politicas[nombre],
            identidad: async (origen, modelo, pk) => mapas.get(canon([origen, modelo, pk])),
            existe: async (m, pk) => (await tx.$queryRawUnsafe(`SELECT 1 AS existe FROM ${conPk(m, pk)} LIMIT 1`, JSON.stringify(pk))).length === 1,
            bloquear: async (m, pk) => {
              const ns = m.campos.filter(f => f.tipo === 'Json').map(f =>
                `CASE WHEN t.${q(f.columna)} IS NULL THEN '${f.columna.replace(/'/g, "''")}'::text END`);
              const filas = await tx.$queryRawUnsafe(`SELECT to_jsonb(t) AS fila,
                ${ns.length ? `array_remove(ARRAY[${ns.join(',')}],NULL)` : 'ARRAY[]::text[]'} AS "sqlNull"
                FROM ${conPk(m, pk)} FOR UPDATE OF t`, JSON.stringify(pk));
              if (filas.length > 1) throw Error('CLAVE_NO_UNICA');
              return filas[0];
            },
            autorizar: async (_e, m, antes, despues, actual) => {
              if (m.global) return true;
              if (!m.columnaSede || opciones.hospitalLocal == null) return false;
              // Sólo registros cuya pertenencia anterior al hospital está
              // comprobada. Se permite una transferencia que salga de él.
              return igual(antes[m.columnaSede], opciones.hospitalLocal)
                && igual(actual[m.columnaSede], opciones.hospitalLocal);
            },
            suprimirRecaptura: () => tx.$executeRawUnsafe("SET LOCAL integra.sync_aplicando_remoto='1'"),
            aplicado: async id => aplicados.has(id),
            marcarAplicado: async id => { aplicados.add(id); },
            actualizar: async plan => {
              const columnas = Object.keys(plan.cambios);
              if (!columnas.length) return;
              if (columnas.some(c => plan.meta.claves.includes(c) || !plan.meta.campos.some(f => f.columna === c)))
                throw Error('COLUMNA_NO_ADMITIDA');
              // populate_record transforma JSON null en NULL SQL. Para Json,
              // la marca explícita conserva la diferencia al escribir.
              const expr = c => plan.meta.campos.find(f => f.columna === c).tipo === 'Json'
                && plan.cambios[c] === null && plan.nulosJson[c] === false ? "'null'::jsonb" : `n.${q(c)}`;
              const n = await tx.$executeRawUnsafe(`UPDATE public.${q(plan.meta.tabla)} t
                SET ${columnas.map(c => `${q(c)}=${expr(c)}`).join(',')}
                FROM jsonb_populate_record(NULL::public.${q(plan.meta.tabla)},$1::jsonb) k,
                     jsonb_populate_record(NULL::public.${q(plan.meta.tabla)},$2::jsonb) n
                WHERE ${plan.meta.claves.map(c => `t.${q(c)}=k.${q(c)}`).join(' AND ')}`,
              JSON.stringify(plan.pk), JSON.stringify(plan.cambios));
              if (n !== 1) throw new Pendiente('REGISTRO_NO_ACTUALIZADO');
            }
          };
          const resultado = await fn(almacen);
          throw { rollback, resultado }; // SIEMPRE rollback, incluidos los acuses.
        }, { isolationLevel: 'Serializable', timeout: 30000 });
      } catch (e) {
        if (e.rollback === rollback) return { ...e.resultado, simulacionRevertida: true };
        throw e;
      }
    }
  };
}
module.exports = { validarCopia, crearAlmacenCopia };
