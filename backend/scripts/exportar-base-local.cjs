/**
 * Exporta la base local definida en `backend/.env` a `backend/prisma/backup_integra.sql`
 * sin requerir permisos CREATEDB, sincroniza la clave demo de sellado de recibos
 * (`configuracion-demo.json`), verifica ausencia de secretos/tokens y actualiza
 * `accesos-demo.json` y `base-compartida.manifest.json`.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

const backendDir = path.resolve(__dirname, '..');
const envPath = path.join(backendDir, '.env');
require('dotenv').config({ path: envPath });

const dbUrl = process.env.DATABASE_URL;
assert(dbUrl, 'Falta DATABASE_URL en backend/.env');
const parsed = new URL(dbUrl);
assert(['localhost', '127.0.0.1'].includes(parsed.hostname), 'Requiere PostgreSQL local.');
const sourceDb = decodeURIComponent(parsed.pathname.replace(/^\//, ''));

const configDemo = require('../demo/configuracion-demo.json');
if (!process.env.RECIBO_SELLADO_CLAVE) {
  const envActual = fs.readFileSync(envPath, 'utf8');
  if (!/^RECIBO_SELLADO_CLAVE=/m.test(envActual)) {
    fs.appendFileSync(envPath, `\nRECIBO_SELLADO_CLAVE="${configDemo.claveSelladoRecibos}"\n`, 'utf8');
  }
  process.env.RECIBO_SELLADO_CLAVE = configDemo.claveSelladoRecibos;
}

function resolverBinarioPg(bin) {
  const candidatos = [bin];
  if (process.platform === 'win32') {
    for (const ver of ['18', '17', '16', '15', '14']) {
      candidatos.push(`C:\\Program Files\\PostgreSQL\\${ver}\\bin\\${bin}.exe`);
    }
  }
  for (const c of candidatos) {
    const r = spawnSync(c, ['--version'], { encoding: 'utf8', windowsHide: true });
    if (r.status === 0) return c;
  }
  throw new Error(`No se encontró ${bin}.`);
}

function ejecutarPg(bin, extraArgs, database) {
  const ejecutable = resolverBinarioPg(bin);
  const envPg = { ...process.env, PGPASSWORD: decodeURIComponent(parsed.password || '') };
  const baseArgs = [
    '-h', parsed.hostname,
    '-p', parsed.port || '5432',
    '-U', decodeURIComponent(parsed.username || 'postgres'),
    '-d', database,
    ...extraArgs,
  ];
  const res = spawnSync(ejecutable, baseArgs, { env: envPg, encoding: 'utf8', windowsHide: true });
  if (res.status !== 0) {
    throw new Error(`Error en ${bin}: ${res.stderr || res.stdout}`);
  }
  return res;
}

function ordenar(v) {
  return Array.isArray(v)
    ? v.map(ordenar)
    : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])]))
    : v;
}

async function armarAccesosDemo(prismaClient) {
  const repoRoot = path.resolve(backendDir, '..');
  const usuariosJsonPath = path.join(repoRoot, 'frontend', 'src', 'assets', 'data', 'usuarios.json');
  const mapaJson = new Map();
  if (fs.existsSync(usuariosJsonPath)) {
    const parsedJson = JSON.parse(fs.readFileSync(usuariosJsonPath, 'utf8'));
    for (const item of parsedJson.usuarios || []) {
      if (item.srs_usuario && item.srs_contrasena) {
        mapaJson.set(item.srs_usuario, item.srs_contrasena);
      }
    }
  }
  const clavesIntegraCandidatas = ['Admin@2026', 'admin123', 'Integra2026*', 'Medico@2026', 'Enfermera@2026', 'Farmacia@2026', 'Asuss@2026', '12345678'];
  const usuarios = await prismaClient.usuario.findMany({
    where: { estado: 'activo' },
    include: { rol: true },
    orderBy: { id: 'asc' },
    take: 30,
  });
  const integra = [];
  for (const u of usuarios) {
    let claveEncontrada = null;
    const candidatos = [...new Set([mapaJson.get(u.usuario), ...clavesIntegraCandidatas].filter(Boolean))];
    for (const cand of candidatos) {
      if (u.passwordHash && (await bcrypt.compare(cand, u.passwordHash))) {
        claveEncontrada = cand;
        break;
      }
    }
    if (claveEncontrada) {
      integra.push({
        usuario: u.usuario,
        nombre: [u.nombres, u.apellidos].filter(Boolean).join(' ').trim() || u.usuario,
        rol: u.rol?.nombre || String(u.rolId),
        estado: u.estado,
        contrasena: claveEncontrada,
      });
    }
  }

  const clavesPortalCandidatas = ['12345678', 'Portal@2026', 'Portal2026*', 'Demo@2026'];
  const accesos = await prismaClient.accesoPortal.findMany({
    include: { empresa: true },
    orderBy: { empresaId: 'asc' },
  });
  const portal = [];
  for (const a of accesos) {
    let clave = null;
    for (const cand of clavesPortalCandidatas) {
      if (a.passwordHash && (await bcrypt.compare(cand, a.passwordHash))) {
        clave = cand;
        break;
      }
    }
    portal.push({
      empresaId: a.empresaId,
      empresa: a.empresa.razonSocial,
      nit: a.empresa.nit,
      numeroPatronal: a.numeroPatronal,
      tipoEmpresa: a.empresa.tipoEmpresa,
      fechaAfiliacion: a.empresa.fechaAfiliacion ? a.empresa.fechaAfiliacion.toISOString().slice(0, 10) : null,
      activo: a.activo,
      debeCambiarPassword: a.debeCambiarPassword,
      contrasena: clave || '12345678',
    });
  }

  return {
    version: 2,
    uso: 'Credenciales compartidas exclusivamente para la base de demostracion del repositorio (INTEGRA + Portal del Empleador).',
    integra,
    portal,
  };
}

async function main() {
  const prisma = new PrismaClient();
  const sqlOutPath = path.join(backendDir, 'prisma', 'backup_integra.sql.gz');
  const legacySqlPath = path.join(backendDir, 'prisma', 'backup_integra.sql');
  if (fs.existsSync(legacySqlPath)) fs.unlinkSync(legacySqlPath);
  const demoDir = path.join(backendDir, 'demo');
  fs.mkdirSync(demoDir, { recursive: true });

  try {
    console.log('1. Verificando credenciales demo y sincronizando sellos AF-06 con clave demo compartida...');
    const accesos = await armarAccesosDemo(prisma);
    const claveEfectiva = process.env.RECIBO_SELLADO_CLAVE;
    const servicioRecibos = require('../src/modules/gestion-planillas/recibos');
    const recibos = await prisma.reciboGestion.findMany();

    await prisma.$executeRawUnsafe('ALTER TABLE public."gestion_recibos" DISABLE TRIGGER USER;');
    try {
      for (const r of recibos) {
        const selloEsperado = crypto
          .createHmac('sha256', claveEfectiva)
          .update('INTEGRA:RECIBO:v1\n' + JSON.stringify(ordenar(r.datos)))
          .digest('hex');
        if (r.sello !== selloEsperado) {
          const contenido = await servicioRecibos.documento(r.datos, selloEsperado);
          const complementaria = r.complementaria ? await servicioRecibos.documento(r.datos, selloEsperado, true) : null;
          await prisma.reciboGestion.update({
            where: { id: r.id },
            data: { sello: selloEsperado, contenido, complementaria },
          });
        }
      }
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE public."gestion_recibos" ENABLE TRIGGER USER;');
    }

    console.log(`2. Generando backend/prisma/backup_integra.sql desde "${sourceDb}"...`);
    const tmpDumpPath = path.join(os.tmpdir(), `integra_export_${Date.now()}.sql`);
    ejecutarPg(
      'pg_dump',
      ['--format=plain', '--schema=public', '--no-owner', '--no-acl', '--no-comments', '--file', tmpDumpPath],
      sourceDb
    );

    let sql = fs
      .readFileSync(tmpDumpPath, 'utf8')
      .replace(/\r\n/g, '\n')
      .replace(/^CREATE SCHEMA public;$/gm, 'CREATE SCHEMA IF NOT EXISTS public;')
      .replace(/^\\restrict .*$/gm, '')
      .replace(/^\\unrestrict .*$/gm, '');
    fs.unlinkSync(tmpDumpPath);

    const secretos = [
      process.env.JWT_SECRET,
      decodeURIComponent(parsed.password || ''),
      process.env.OPENAI_API_KEY,
      process.env.DEEPSEEK_API_KEY,
      process.env.GROQ_API_KEY,
    ].filter((s) => s && s.length >= 12 && !s.startsWith('REPLACE_') && !s.startsWith('replace-'));

    const snapshotPath = path.join(demoDir, 'csc-cotizaciones-snapshot.json');
    const snapshotTexto = fs.existsSync(snapshotPath) ? fs.readFileSync(snapshotPath, 'utf8') : '';

    for (const sec of secretos) {
      assert(!sql.includes(sec), 'Se detectó una clave privada del entorno en backup_integra.sql.');
      if (snapshotTexto) {
        assert(!snapshotTexto.includes(sec), 'Se detectó una clave privada del entorno en csc-cotizaciones-snapshot.json.');
      }
    }
    assert(!/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(sql), 'El SQL contiene un token JWT.');

    const gzBuffer = zlib.gzipSync(Buffer.from(sql, 'utf8'), { level: 9 });
    fs.writeFileSync(sqlOutPath, gzBuffer);

    const sha256 = crypto.createHash('sha256').update(gzBuffer).digest('hex');
    const [{ empresas: empresasCount, personas: personasCount, planillas: planillasCount }] =
      await prisma.$queryRawUnsafe(`
        SELECT
          (SELECT count(*)::int FROM public.empresas) AS empresas,
          (SELECT count(*)::int FROM public.personas) AS personas,
          (SELECT count(*)::int FROM public.planillas_salarios) AS planillas
      `);

    const manifiesto = {
      version: 2,
      tipo: 'BASE_COMPARTIDA_INTEGRANET_COTIZACIONES_PORTAL',
      exportadaEn: new Date().toISOString(),
      archivo: 'backend/prisma/backup_integra.sql.gz',
      compresion: 'gzip',
      sha256,
      bytes: gzBuffer.byteLength,
      resumen: {
        empresas: empresasCount,
        personas: personasCount,
        planillas: planillasCount,
        recibos: recibos.length,
        accesosIntegra: accesos.integra.length,
        accesosPortal: accesos.portal.length,
      },
    };

    fs.writeFileSync(path.join(demoDir, 'accesos-demo.json'), JSON.stringify(accesos, null, 2) + '\n', 'utf8');
    fs.writeFileSync(path.join(demoDir, 'base-compartida.manifest.json'), JSON.stringify(manifiesto, null, 2) + '\n', 'utf8');

    console.log('Exportación y verificación de seguridad completadas:', JSON.stringify(manifiesto.resumen));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.stack || err.message || err);
  process.exitCode = 1;
});
