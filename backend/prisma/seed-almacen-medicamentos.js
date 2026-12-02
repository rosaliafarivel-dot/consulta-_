/**
 * Script Seed Inicial — Módulo Almacén de Medicamentos (mdl_id: 26)
 * Ejecutar dentro de integra-csc-desarrollo/backend:
 *   node prisma/seed-almacen-medicamentos.js
 *
 * Carga de forma idempotente:
 *  - Las 20 partidas presupuestarias oficiales (desde catalogo_clasificacion_institucional.json)
 *  - Productos base de ejemplo (LINAME)
 *  - Proveedores oficiales iniciales
 *  - Unidades solicitantes iniciales por sede (Establecimiento)
 */

const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const CATALOGO_CANDIDATOS = [
  path.join(__dirname, '../src/modules/almacen-medicamentos/catalogo_clasificacion_institucional.json'),
  path.join(__dirname, '../02-backend/modules/almacen-medicamentos/catalogo_clasificacion_institucional.json'),
];

const PARTIDAS_OFICIALES_CODIGO = [
  { codigo: '34200', nombre: 'MEDICAMENTOS' },
  { codigo: '32100', nombre: 'PAPEL' },
  { codigo: '33100', nombre: 'HILADOS, TELAS, FIBRAS Y ALGODÓN' },
  { codigo: '33200', nombre: 'CONFECCIONES TEXTILES' },
  { codigo: '33300', nombre: 'PRENDAS DE VESTIR' },
  { codigo: '33400', nombre: 'CALZADOS' },
  { codigo: '34210', nombre: 'PRODUCTOS QUÍMICOS Y FARMACÉUTICOS' },
  { codigo: '34220', nombre: 'SOLUCIONES ANTISÉPTICAS' },
  { codigo: '34230', nombre: 'MATERIAL DE CURACIÓN' },
  { codigo: '34240', nombre: 'MATERIAL DE LABORATORIO Y REACTIVOS' },
  { codigo: '34250', nombre: 'MATERIAL DENTAL' },
  { codigo: '34260', nombre: 'PLACAS RADIOGRÁFICAS' },
  { codigo: '34400', nombre: 'PRODUCTOS DE MINERALES NO METÁLICOS Y PLÁSTICOS' },
  { codigo: '39500', nombre: 'INSUMOS MÉDICOS' },
  { codigo: '39510', nombre: 'INSTRUMENTAL MENOR MÉDICO QUIRÚRGICO' },
  { codigo: '39520', nombre: 'ÚTILES DE ESCRITORIO Y OFICINA' },
  { codigo: '39700', nombre: 'ÚTILES Y MATERIALES ELÉCTRICOS' },
  { codigo: '39800', nombre: 'OTROS REPUESTOS Y ACCESORIOS' },
  { codigo: '39990', nombre: 'OTROS MATERIALES Y SUMINISTROS' },
  { codigo: '39530', nombre: 'MATERIAL DE PRÓTESIS Y ORTOPEDIA' },
];

const PRODUCTOS_BASE = [
  {
    codigo: 'N0208',
    partidaCodigo: '34200',
    nombre: 'PARACETAMOL',
    tipoProducto: 'MEDICAMENTO',
    grupoProducto: 'MEDICAMENTOS',
    concentracion: '500 mg',
    formaFarmaceutica: 'Comprimido',
    unidadPresentacion: 'Caja x 100',
    stockMinimo: 200,
  },
  {
    codigo: 'A0205',
    partidaCodigo: '34200',
    nombre: 'OMEPRAZOL',
    tipoProducto: 'MEDICAMENTO',
    grupoProducto: 'MEDICAMENTOS',
    concentracion: '20 mg',
    formaFarmaceutica: 'Cápsula',
    unidadPresentacion: 'Caja x 100',
    stockMinimo: 150,
  },
  {
    codigo: 'J0105',
    partidaCodigo: '34200',
    nombre: 'AMOXICILINA',
    tipoProducto: 'MEDICAMENTO',
    grupoProducto: 'MEDICAMENTOS',
    concentracion: '500 mg',
    formaFarmaceutica: 'Cápsula',
    unidadPresentacion: 'Caja x 100',
    stockMinimo: 150,
  },
  {
    codigo: 'M0104',
    partidaCodigo: '34200',
    nombre: 'IBUPROFENO',
    tipoProducto: 'MEDICAMENTO',
    grupoProducto: 'MEDICAMENTOS',
    concentracion: '400 mg',
    formaFarmaceutica: 'Comprimido',
    unidadPresentacion: 'Caja x 100',
    stockMinimo: 100,
  },
  {
    codigo: 'A0304',
    partidaCodigo: '34200',
    nombre: 'BUTILBROMURO DE HIOSCINA',
    tipoProducto: 'MEDICAMENTO',
    grupoProducto: 'MEDICAMENTOS',
    concentracion: '10 mg',
    formaFarmaceutica: 'Comprimido',
    unidadPresentacion: 'Caja x 100',
    stockMinimo: 50,
  },
];

const PROVEEDORES_BASE = [
  'LABORATORIOS BAGÓ BOLIVIA S.A.',
  'DROGUERIA INTI S.A.',
  'LABORATORIOS VITA S.A.',
  'LABORATORIOS IFA S.A.',
  'LABORATORIOS ALFA S.A.',
  'LABORATORIOS FARMACEUTICOS LAFAR S.A.',
  'TERAPEUTICA BOLIVIANA SOCIEDAD ANONIMA (TERBOL S.A.)',
  'MEGALABS BOLIVIA S.R.L.',
  'TECNOFARMA S.A.',
  'LABORATORIOS DELTA S.A.',
  'CORPORACION MERCANTIL SUDAMERICANA LTDA.',
  'DISORTHMED S.R.L.',
  'FARMEDICAL S.R.L.',
  'VARIOS PACIENTES',
];

const UNIDADES_SOLICITANTES = [
  'FARMACIA - HOSPITAL',
  'QUIROFANO - HOSPITAL',
  'HEMODIALISIS - HOSPITAL',
  'ENFERMERIA - HOSPITAL',
  'NUTRICION - HOSPITAL',
  'FISIOTERAPIA - HOSPITAL',
  'LABORATORIO - HOSPITAL',
  'RX - HOSPITAL',
  'ECOGRAFIA - HOSPITAL',
  'ODONTOLOGIA - HOSPITAL',
  'FARMACIA - POLICONSULTORIO CENTRAL',
  'ENFERMERIA - POLICONSULTORIO CENTRAL',
  'LABORATORIO - POLICONSULTORIO CENTRAL',
  'RX - POLICONSULTORIO CENTRAL',
  'ECOGRAFIA - POLICONSULTORIO CENTRAL',
  'FISIOTERAPIA - POLICONSULTORIO CENTRAL',
  'ODONTOLOGIA - POLICONSULTORIO CENTRAL',
  'FARMACIA - POLICONSULTORIO EL ALTO',
  'LABORATORIO - POLICONSULTORIO EL ALTO',
  'ENFERMERIA - POLICONSULTORIO EL ALTO',
  'FISIOTERAPIA - POLICONSULTORIO EL ALTO',
  'ODONTOLOGIA - POLICONSULTORIO EL ALTO',
  'CONSULTORIO SEDEM',
  'CONSULTORIO SEDCAM',
  'CONSULTORIO ABC',
  'CAMPAMENTO SAN BUENA AVENTURA',
  'REEMBOLSO INTERNO',
];

function cargarGruposDesdeCatalogo() {
  for (const ruta of CATALOGO_CANDIDATOS) {
    if (fs.existsSync(ruta)) {
      const json = JSON.parse(fs.readFileSync(ruta, 'utf8'));
      if (Array.isArray(json.grupos) && json.grupos.length > 0) {
        return json.grupos;
      }
    }
  }
  return PARTIDAS_OFICIALES_CODIGO.map((p) => p.nombre);
}

async function main() {
  console.log('Iniciando seed de Almacén de Medicamentos (mdl_id: 26)...');

  // 1. Partidas presupuestarias (20 grupos oficiales)
  const gruposOficiales = cargarGruposDesdeCatalogo();
  const mapaPartidas = new Map();

  for (let i = 0; i < gruposOficiales.length; i += 1) {
    const nombre = gruposOficiales[i];
    const definicion = PARTIDAS_OFICIALES_CODIGO.find((p) => p.nombre === nombre);
    const codigo = definicion ? definicion.codigo : `39${String(i + 1).padStart(3, '0')}`;

    const partida = await prisma.almMedPartida.upsert({
      where: { codigo },
      update: { nombre, estado: 'activo' },
      create: { codigo, nombre, estado: 'activo' },
    });
    mapaPartidas.set(codigo, partida.id);
  }
  console.log(`✔ ${mapaPartidas.size} partidas presupuestarias sincronizadas.`);

  // 2. Productos base
  for (const prod of PRODUCTOS_BASE) {
    const partidaId = mapaPartidas.get(prod.partidaCodigo) || null;
    await prisma.almMedProducto.upsert({
      where: { codigo: prod.codigo },
      update: {
        nombre: prod.nombre,
        partidaId,
        tipoProducto: prod.tipoProducto,
        grupoProducto: prod.grupoProducto,
        concentracion: prod.concentracion,
        formaFarmaceutica: prod.formaFarmaceutica,
        unidadPresentacion: prod.unidadPresentacion,
        stockMinimo: prod.stockMinimo,
        estado: 'activo',
      },
      create: {
        codigo: prod.codigo,
        partidaId,
        nombre: prod.nombre,
        tipoProducto: prod.tipoProducto,
        grupoProducto: prod.grupoProducto,
        concentracion: prod.concentracion,
        formaFarmaceutica: prod.formaFarmaceutica,
        unidadPresentacion: prod.unidadPresentacion,
        stockMinimo: prod.stockMinimo,
        estado: 'activo',
      },
    });
  }
  console.log(`✔ ${PRODUCTOS_BASE.length} productos base sincronizados.`);

  // 3. Proveedores base
  for (const nombre of PROVEEDORES_BASE) {
    await prisma.almMedProveedor.upsert({
      where: { nombre },
      update: { estado: 'activo' },
      create: { nombre, estado: 'activo' },
    });
  }
  console.log(`✔ ${PROVEEDORES_BASE.length} proveedores base sincronizados.`);

  // 4. Unidades solicitantes por cada Establecimiento activo en INTEGRA
  const sedes = await prisma.establecimiento.findMany({
    where: { estado: 'activo' },
    select: { id: true, nombre: true },
  });

  const sedesDestino = sedes.length > 0 ? sedes : [{ id: null, nombre: 'Sin sede' }];
  let totalUnidades = 0;

  for (const sede of sedesDestino) {
    for (const nombre of UNIDADES_SOLICITANTES) {
      const existe = await prisma.almMedUnidadDestino.findFirst({
        where: { sedeId: sede.id, nombre },
        select: { id: true },
      });
      if (!existe) {
        await prisma.almMedUnidadDestino.create({
          data: {
            sedeId: sede.id,
            nombre,
            tipo: nombre === 'REEMBOLSO INTERNO' ? 'REEMBOLSO' : 'UNIDAD_SOLICITANTE',
            estado: 'activo',
          },
        });
        totalUnidades += 1;
      }
    }
  }
  console.log(`✔ ${totalUnidades} unidades solicitantes creadas en ${sedesDestino.length} sede(s).`);
}

main()
  .catch((err) => {
    console.error('Error ejecutando seed-almacen-medicamentos:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
