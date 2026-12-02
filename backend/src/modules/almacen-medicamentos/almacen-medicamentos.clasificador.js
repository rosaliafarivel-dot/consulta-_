/**
 * Clasificador institucional de inventario (20 grupos oficiales + subgrupos de laboratorio).
 * Equivalente a App\Services\ClasificadorInventarioService en Laravel.
 */

const fs = require('fs');
const path = require('path');

const CATALOGO_PATH = path.join(__dirname, 'catalogo_clasificacion_institucional.json');

let cacheFuente = null;

function cargarFuenteUnica() {
  if (cacheFuente) return cacheFuente;

  if (!fs.existsSync(CATALOGO_PATH)) {
    throw new Error(`No se encontró el catálogo institucional en ${CATALOGO_PATH}`);
  }

  const contenido = fs.readFileSync(CATALOGO_PATH, 'utf8');
  const fuente = JSON.parse(contenido);

  if (!fuente || !Array.isArray(fuente.grupos) || !Array.isArray(fuente.subgrupos_laboratorio) || !fuente.por_codigo) {
    throw new Error('El catálogo institucional de clasificación no tiene una estructura válida.');
  }

  cacheFuente = fuente;
  return cacheFuente;
}

function normalizarCodigo(codigo) {
  return String(codigo ?? '')
    .trim()
    .toUpperCase()
    .replace(/\.0$/, '');
}

function normalizarTexto(texto) {
  const limpio = String(texto ?? '').trim();
  if (!limpio) return '';
  return limpio
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['`´]/g, '')
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function grupos() {
  return cargarFuenteUnica().grupos;
}

function subgruposLaboratorio() {
  return cargarFuenteUnica().subgrupos_laboratorio;
}

function clasificar(codigo, grupoProducto = null) {
  const fuente = cargarFuenteUnica();
  const codigoNorm = normalizarCodigo(codigo);

  if (codigoNorm && fuente.por_codigo[codigoNorm]) {
    return {
      ...fuente.por_codigo[codigoNorm],
      clasificado: true,
    };
  }

  const grupoOrigen = normalizarTexto(grupoProducto);
  if (grupoOrigen) {
    for (const grupo of fuente.grupos) {
      if (normalizarTexto(grupo) === grupoOrigen) {
        return { grupo, subgrupo: null, clasificado: true };
      }
    }

    for (const subgrupo of fuente.subgrupos_laboratorio) {
      if (normalizarTexto(subgrupo) === grupoOrigen) {
        return {
          grupo: 'MATERIAL DE LABORATORIO Y REACTIVOS',
          subgrupo,
          clasificado: true,
        };
      }
    }
  }

  return {
    grupo: 'OTROS MATERIALES Y SUMINISTROS',
    subgrupo: null,
    clasificado: false,
  };
}

module.exports = {
  clasificar,
  grupos,
  subgruposLaboratorio,
  normalizarCodigo,
  normalizarTexto,
};
