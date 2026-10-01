const { importarFarmadoc, verificarConflictos, leerDatosFarmadoc, rolesNecesarios } = require('./farmadoc.importar');

/** Prisma "grabador": anota el orden de cada escritura y qué ids ya existen. */
function prismaGrabador(usuariosExistentes = []) {
  const log = [];
  const modelo = (nombre) => ({
    upsert: jest.fn(async (a) => { log.push([nombre, 'upsert', a.where]); return {}; }),
    deleteMany: jest.fn(async () => { log.push([nombre, 'deleteMany']); return { count: 0 }; }),
    create: jest.fn(async () => { log.push([nombre, 'create']); return {}; }),
    createMany: jest.fn(async () => { log.push([nombre, 'createMany']); return {}; }),
  });
  const p = {
    rol: modelo('rol'), farmadocDepartamento: modelo('departamento'), farmadocSucursal: modelo('sucursal'),
    farmadocCategoria: modelo('categoria'), farmadocInsumo: modelo('insumo'), farmadocPermiso: modelo('permiso'),
    usuario: { ...modelo('usuario'), findUnique: jest.fn(async ({ where }) => usuariosExistentes.find((u) => u.id === where.id) ?? null),
      findFirst: jest.fn(async ({ where }) => usuariosExistentes.find((u) => u.id !== where.NOT.id && where.OR.some((c) => (c.usuario && c.usuario === u.usuario) || (c.email && c.email === u.email))) ?? null) },
    farmadocPerfil: modelo('perfil'), farmadocMovimiento: modelo('movimiento'), farmadocMovimientoLinea: modelo('linea'),
    farmadocNotificacion: modelo('notificacion'), eventoTrazabilidad: modelo('trazabilidad'),
    $executeRawUnsafe: jest.fn(async (sql) => { log.push(['sql', sql]); }),
  };
  return { p, log };
}

const datos = leerDatosFarmadoc();
const orden = (log, nombre) => log.findIndex((e) => e[0] === nombre);
const ultimo = (log, nombre) => log.map((e) => e[0]).lastIndexOf(nombre);

describe('importarFarmadoc', () => {
  it('respeta el orden de dependencias entre tablas (ninguna FK apunta a algo todavía no insertado)', async () => {
    const { p, log } = prismaGrabador();
    await importarFarmadoc(p, datos, () => {});
    const antes = (a, b) => expect(ultimo(log, a)).toBeLessThan(orden(log, b));
    antes('rol', 'permiso');            // permisos -> roles
    antes('rol', 'usuario');            // usuarios -> roles
    antes('departamento', 'sucursal');  // sucursales -> departamentos
    antes('categoria', 'insumo');       // insumos -> categorías
    antes('sucursal', 'perfil');        // perfiles -> sucursales
    // perfiles -> usuarios: se importan por pares, cada perfil justo después de SU usuario
    const idxUsuarios = log.map((e, i) => (e[0] === 'usuario' ? i : -1)).filter((i) => i >= 0);
    const idxPerfiles = log.map((e, i) => (e[0] === 'perfil' ? i : -1)).filter((i) => i >= 0);
    expect(idxPerfiles).toHaveLength(idxUsuarios.length);
    idxPerfiles.forEach((ip, n) => expect(ip).toBeGreaterThan(idxUsuarios[n]));
    antes('usuario', 'movimiento');     // movimientos -> usuarios (creador/validador)
    antes('sucursal', 'movimiento');    // movimientos -> sucursales
    antes('insumo', 'linea');           // líneas -> insumos
    // líneas -> movimientos: intercalados (cada movimiento seguido de su detalle), así que lo
    // que no puede pasar es que una línea aparezca antes de que exista algún movimiento
    expect(orden(log, 'movimiento')).toBeLessThan(orden(log, 'linea'));
    antes('usuario', 'notificacion');   // notificaciones -> usuarios
  });

  it('importa todo el volumen del JSON y devuelve el resumen', async () => {
    const { p } = prismaGrabador();
    const r = await importarFarmadoc(p, datos, () => {});
    expect(r).toMatchObject({ departamentos: 12, sucursales: 13, categorias: 8, insumos: 9, usuarios: 42, movimientos: 13, notificaciones: 18, registros_de_acceso: 39 });
    expect(p.farmadocMovimientoLinea.upsert).toHaveBeenCalledTimes(datos.movimientos.reduce((n, m) => n + m.lineas.length, 0));
    expect(p.farmadocPerfil.upsert).toHaveBeenCalledTimes(42);
  });

  it('es idempotente: todo catálogo/usuario/movimiento va por upsert con su id original (no create)', async () => {
    const { p } = prismaGrabador();
    await importarFarmadoc(p, datos, () => {});
    expect(p.farmadocInsumo.create).not.toHaveBeenCalled();
    expect(p.farmadocInsumo.upsert.mock.calls.map((c) => c[0].where.id)).toEqual(datos.insumos.map((i) => i.fdi_id));
    expect(p.usuario.upsert.mock.calls[0][0].create.id).toBe(datos.usuarios[0].srs_id);
  });

  it('reemplaza (no duplica) las notificaciones migradas y la bitácora legada al reimportar', async () => {
    const { p } = prismaGrabador();
    await importarFarmadoc(p, datos, () => {});
    expect(p.farmadocNotificacion.deleteMany.mock.calls[0][0].where.tipo).toBeNull(); // sólo las migradas; no toca las de los jobs
    expect(p.eventoTrazabilidad.deleteMany.mock.calls[0][0]).toEqual({ where: { ip: 'legado-farmadoc' } });
  });

  it('nunca importa contraseñas en texto plano: todas son hashes bcrypt', () => {
    for (const u of datos.usuarios) expect(u.srs_password_hash).toMatch(/^\$2[aby]\$\d\d\$.{53}$/);
  });

  it('adelanta las secuencias de las tablas con ids explícitos (si no, el próximo INSERT choca)', async () => {
    const { p, log } = prismaGrabador();
    await importarFarmadoc(p, datos, () => {});
    const sql = log.filter((e) => e[0] === 'sql').map((e) => e[1]).join('\n');
    for (const t of ['usuarios', 'farmadoc_movimientos', 'farmadoc_insumos', 'farmadoc_notificaciones']) expect(sql).toContain(`'${t}'`);
  });

  it('también crea el rol "Supervisor de Farmacia" que usan los datos', () => {
    expect(rolesNecesarios(datos).map((r) => r.rls_codigo)).toEqual(expect.arrayContaining(['admin', 'farmaceutico', 'supervisor_farmacia']));
  });
});

describe('verificarConflictos', () => {
  it('sin usuarios previos no hay conflictos', async () => {
    expect(await verificarConflictos(prismaGrabador().p, datos)).toEqual([]);
  });

  it('reimportar sobre una base que ya tiene Farmadoc NO es un conflicto (mismo id y mismo login)', async () => {
    const existentes = datos.usuarios.map((u) => ({ id: u.srs_id, usuario: u.srs_usuario, email: u.srs_email }));
    expect(await verificarConflictos(prismaGrabador(existentes).p, datos)).toEqual([]);
  });

  it('detecta un id ocupado por otro usuario y un login que ya pertenece a otro id', async () => {
    const u0 = datos.usuarios[0];
    const choqueId = [{ id: u0.srs_id, usuario: 'otra.persona', email: 'otra@x.com' }];
    expect((await verificarConflictos(prismaGrabador(choqueId).p, datos))[0]).toMatch(/ya lo usa el usuario "otra.persona"/);
    const choqueLogin = [{ id: 5, usuario: u0.srs_usuario, email: 'zzz@x.com' }];
    expect((await verificarConflictos(prismaGrabador(choqueLogin).p, datos)).join(' ')).toMatch(/ya existe en otro usuario \(id 5\)/);
  });
});
