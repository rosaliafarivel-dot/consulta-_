'use strict';

const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { normalizarTipoDocumento, tiposEquivalentes } = require('../../utils/documento-identidad');
const { normalizarGrupo } = require('../../utils/sangre');
const { generarMatriculaUnica } = require('../../utils/matricula');
const { matriculaTomada } = require('../../utils/unicidad-matricula');
const {
  MAPA_ESTADO_CIVIL_BD,
  MAPA_SEXO_BD,
  validarLote,
  limpiarEspacios,
} = require('./catalogos');
const { parsearExcel, generarPlantillaExcel } = require('./excel');

const ENTE_GESTOR_DEFECTO = 'Caja de Salud de Caminos y R.A.';

function normalizarPatronalParaComparar(valor) {
  return limpiarEspacios(valor).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function obtenerEmpresa(db, empresaId) {
  const empresa = await db.empresa.findUnique({
    where: { id: empresaId },
    select: {
      id: true,
      razonSocial: true,
      nit: true,
      numeroPatronal: true,
      tipoEmpleador: true,
      regionalPatronal: true,
      estado: true,
    },
  });
  if (!empresa) {
    throw new ApiError(404, 'empresa_no_encontrada', 'No se encontró la empresa autenticada en INTEGRA.');
  }
  return empresa;
}

function contextoEmpresa(tipoEmpleador) {
  return String(tipoEmpleador || '').trim().toUpperCase() === 'PUBLICO' ? 'PUBLICO' : 'PRIVADO';
}

async function obtenerEstado(empresaId) {
  const [empresa, registro] = await Promise.all([
    obtenerEmpresa(prisma, empresaId),
    prisma.portalCargaInicialAfiliacion.findUnique({
      where: { empresaId },
    }),
  ]);

  return {
    cargaInicialCompletada: Boolean(registro),
    registro: registro ? {
      id: registro.id,
      empresaId: registro.empresaId,
      numeroPatronal: registro.numeroPatronal,
      tipoEmpleador: registro.tipoEmpleador,
      totalProcesados: registro.totalProcesados,
      totalCreados: registro.totalCreados,
      totalVinculados: registro.totalVinculados,
      nombreArchivo: registro.nombreArchivo,
      usuario: registro.usuario,
      completadoEn: registro.completadoEn,
    } : null,
    empresa: {
      id: empresa.id,
      razonSocial: empresa.razonSocial,
      nit: empresa.nit,
      numeroPatronal: empresa.numeroPatronal,
      tipoEmpleador: empresa.tipoEmpleador,
      contextoEmpresa: contextoEmpresa(empresa.tipoEmpleador),
    },
  };
}

async function asegurarNoCompletada(db, empresaId) {
  const existente = await db.portalCargaInicialAfiliacion.findUnique({
    where: { empresaId },
    select: { id: true, completadoEn: true, totalProcesados: true },
  });
  if (existente) {
    throw new ApiError(
      409,
      'carga_inicial_ya_completada',
      'Esta empresa ya completó su Afiliación Masiva Inicial. Esta operación solo está permitida una única vez por empleador.',
      { completadoEn: existente.completadoEn, totalProcesados: existente.totalProcesados },
    );
  }
}

function clavePersonaNormalizada(tipoDoc, numDoc, complemento) {
  const t = normalizarTipoDocumento(tipoDoc || 'CI');
  const n = limpiarEspacios(numDoc).toUpperCase();
  const c = limpiarEspacios(complemento).toUpperCase();
  return `${t}|${n}|${c}`;
}

async function buscarPersonaPorDocumento(db, fila) {
  const tipos = tiposEquivalentes(fila.documento);
  const comp = fila.complemento ? fila.complemento.toUpperCase() : null;

  return db.persona.findFirst({
    where: {
      tipoDocumento: { in: tipos },
      numeroDocumento: fila.numeroDocumento,
      OR: comp
        ? [{ complemento: comp }]
        : [{ complemento: null }, { complemento: '' }],
    },
    include: {
      domicilioZona: true,
    },
  });
}

async function preverificarExistencia(db, empresaId, filas) {
  const nums = [...new Set(filas.map(f => f.numeroDocumento).filter(Boolean))];
  const mapaPersonas = new Map();
  const setAfiliadasEmpresa = new Set();

  if (nums.length > 0) {
    const personas = await db.persona.findMany({
      where: { numeroDocumento: { in: nums } },
      select: {
        id: true,
        tipoDocumento: true,
        numeroDocumento: true,
        complemento: true,
        afiliaciones: {
          where: {
            empleadorId: empresaId,
            estado: { in: ['ACTIVA', 'ACTIVO'] },
          },
          select: { id: true },
          take: 1,
        },
      },
    });
    for (const p of personas) {
      const k = clavePersonaNormalizada(p.tipoDocumento, p.numeroDocumento, p.complemento);
      mapaPersonas.set(k, p);
      if (p.afiliaciones.length > 0) {
        setAfiliadasEmpresa.add(p.id);
      }
    }
  }

  let existentesEnIntegra = 0;
  let nuevosAfiliados = 0;

  const enriquecidas = filas.map(f => {
    const k = clavePersonaNormalizada(f.documento, f.numeroDocumento, f.complemento);
    const p = mapaPersonas.get(k);
    if (p) {
      existentesEnIntegra += 1;
      const yaVinculado = setAfiliadasEmpresa.has(p.id);
      return {
        ...f,
        existeEnIntegra: true,
        personaIdExistente: p.id,
        yaAfiliadoEmpresa: yaVinculado,
        estadoIntegra: yaVinculado ? 'YA_VINCULADO' : 'EXISTENTE',
        etiquetaIntegra: yaVinculado
          ? 'Ya registrado y afiliado a su empresa'
          : 'Ya registrado en INTEGRA — se vinculará al empleador',
      };
    }
    nuevosAfiliados += 1;
    return {
      ...f,
      existeEnIntegra: false,
      personaIdExistente: null,
      yaAfiliadoEmpresa: false,
      estadoIntegra: 'NUEVO',
      etiquetaIntegra: 'Nuevo afiliado',
    };
  });

  return {
    filas: enriquecidas,
    existentesEnIntegra,
    nuevosAfiliados,
  };
}

function evaluarAdvertenciasMetadatos(metadatos, empresa) {
  const advertencias = [];
  if (!metadatos) return advertencias;
  const nitDoc = normalizarPatronalParaComparar(metadatos.patronalNit);
  const nitEmp = normalizarPatronalParaComparar(empresa.nit);
  const patEmp = normalizarPatronalParaComparar(empresa.numeroPatronal);

  if (nitDoc && nitDoc !== nitEmp && nitDoc !== patEmp) {
    advertencias.push(
      `El N° Patronal / NIT del archivo ("${metadatos.patronalNit}") no coincide con la sesión activa (${empresa.numeroPatronal || empresa.nit}). Se procesará igualmente bajo la empresa autenticada.`,
    );
  }
  return advertencias;
}

async function generarPlantillaParaEmpresa(empresaId) {
  const empresa = await obtenerEmpresa(prisma, empresaId);
  return generarPlantillaExcel(empresa);
}

async function previsualizar(portal, buffer, nombreArchivo) {
  const empresaId = portal.empresaId;
  await asegurarNoCompletada(prisma, empresaId);
  const empresa = await obtenerEmpresa(prisma, empresaId);

  const parsed = await parsearExcel(buffer);
  const advertencias = evaluarAdvertenciasMetadatos(parsed.metadatos, empresa);
  const verificado = await preverificarExistencia(prisma, empresaId, parsed.filas);

  return {
    nombreArchivo: limpiarEspacios(nombreArchivo) || 'Planilla_Afiliacion.xlsx',
    metadatos: parsed.metadatos,
    advertencias,
    empresa: {
      id: empresa.id,
      razonSocial: empresa.razonSocial,
      nit: empresa.nit,
      numeroPatronal: empresa.numeroPatronal,
      tipoEmpleador: empresa.tipoEmpleador,
      contextoEmpresa: contextoEmpresa(empresa.tipoEmpleador),
    },
    resumen: {
      ...parsed.resumen,
      existentesEnIntegra: verificado.existentesEnIntegra,
      nuevosAfiliados: verificado.nuevosAfiliados,
    },
    filas: verificado.filas,
  };
}

async function preverificarFilas(portal, filasEntrada) {
  const empresaId = portal.empresaId;
  await asegurarNoCompletada(prisma, empresaId);

  if (!Array.isArray(filasEntrada)) {
    throw new ApiError(400, 'datos_invalidos', 'Se esperaba una lista de filas para validar.');
  }
  const validado = validarLote(filasEntrada);
  const verificado = await preverificarExistencia(prisma, empresaId, validado.filas);

  return {
    resumen: {
      ...validado.resumen,
      existentesEnIntegra: verificado.existentesEnIntegra,
      nuevosAfiliados: verificado.nuevosAfiliados,
    },
    filas: verificado.filas,
  };
}

async function confirmar(portal, payload = {}) {
  const empresaId = portal.empresaId;
  await asegurarNoCompletada(prisma, empresaId);

  const filasEntrada = Array.isArray(payload.filas) ? payload.filas : [];
  if (filasEntrada.length === 0) {
    throw new ApiError(422, 'sin_registros', 'Debe incluir al menos un trabajador para confirmar la afiliación masiva.');
  }
  if (filasEntrada.length > 2000) {
    throw new ApiError(422, 'demasiadas_filas', 'La carga inicial admite hasta 2000 trabajadores.');
  }

  // Re-validación estricta en servidor (nunca confiar solo en el frontend)
  const validado = validarLote(filasEntrada);
  if (validado.resumen.conErrores > 0) {
    throw new ApiError(
      422,
      'registros_con_errores',
      `Existen ${validado.resumen.conErrores} registro(s) con errores bloqueantes. Corríjalos antes de confirmar.`,
      { resumen: validado.resumen, filas: validado.filas },
    );
  }

  const empresa = await obtenerEmpresa(prisma, empresaId);
  const hoyIso = new Date().toISOString().slice(0, 10);
  const fechaRef = new Date(`${hoyIso}T00:00:00.000Z`);
  const nombreArchivo = limpiarEspacios(payload.nombreArchivo).slice(0, 255) || null;
  const usuarioActor = limpiarEspacios(portal.usuario || portal.numeroPatronal || `empresa-${empresaId}`).slice(0, 120);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      // Doble verificación atómica dentro de la transacción
      const yaExisteCarga = await tx.portalCargaInicialAfiliacion.findUnique({
        where: { empresaId },
        select: { id: true },
      });
      if (yaExisteCarga) {
        throw new ApiError(
          409,
          'carga_inicial_ya_completada',
          'Esta empresa ya completó su Afiliación Masiva Inicial.',
        );
      }

      // Resolver la sede de afiliación de la empresa para que los trabajadores sean visibles en INTEGRA
      const afilConSede = await tx.afiliacion.findFirst({
        where: { empleadorId: empresa.id, sedeId: { not: null } },
        orderBy: { id: 'desc' },
        select: { sedeId: true },
      });
      let sedeIdEmpresa = afilConSede?.sedeId ?? null;
      if (!sedeIdEmpresa && empresa.regionalPatronal) {
        const sedeMatch = await tx.establecimiento.findFirst({
          where: {
            estado: 'activo',
            OR: [
              { departamento: { equals: empresa.regionalPatronal, mode: 'insensitive' } },
              { ciudad: { equals: empresa.regionalPatronal, mode: 'insensitive' } },
              { nombre: { contains: empresa.regionalPatronal, mode: 'insensitive' } },
            ],
          },
          orderBy: { id: 'asc' },
          select: { id: true },
        });
        sedeIdEmpresa = sedeMatch?.id ?? null;
      }

      let totalCreados = 0;
      let totalVinculados = 0;
      let totalYaAfiliados = 0;

      for (const f of validado.filas) {
        const tipoDocDb = normalizarTipoDocumento(f.documento);
        const complementoDb = f.complemento ? f.complemento.toUpperCase() : null;
        const sexoDb = MAPA_SEXO_BD[f.sexo];
        const estadoCivilDb = MAPA_ESTADO_CIVIL_BD[f.estadoCivil] || f.estadoCivil;
        const grupoSangDb = f.tipoSangre && f.tipoSangre !== 'NO CONOCE'
          ? normalizarGrupo(f.tipoSangre)
          : null;
        const fechaNacDb = new Date(`${f.fechaNacimiento}T00:00:00.000Z`);

        let persona = await buscarPersonaPorDocumento(tx, f);

        if (!persona) {
          const dataPersona = {
            tipoDocumento: tipoDocDb,
            numeroDocumento: f.numeroDocumento,
            complemento: complementoDb,
            lugarExpedicion: f.lugarExpedicion,
            nombres: f.nombres,
            primerApellido: f.primerApellido,
            segundoApellido: f.segundoApellido || null,
            fechaNacimiento: fechaNacDb,
            sexo: sexoDb,
            estadoCivil: estadoCivilDb,
            nacionalidad: f.nacionalidad,
            telefono: f.telefonoFijo || null,
            telefonoMovil: f.telefonoMovil || null,
            direccion: f.direccion || null,
            grupoSanguineo: grupoSangDb,
            correoContacto: f.correoElectronico || null,
            estadoIdentidad: 'PENDIENTE',
            ...(sedeIdEmpresa ? { establecimientoId: sedeIdEmpresa } : {}),
          };
          dataPersona.matricula = await generarMatriculaUnica(
            dataPersona,
            m => matriculaTomada(m, tx),
          );

          persona = await tx.persona.create({ data: dataPersona });
          if (f.zona) {
            await tx.personaZona.create({
              data: { personaId: persona.id, sedeId: sedeIdEmpresa, zona: f.zona },
            });
          }
          totalCreados += 1;
        } else {
          // Actualizar únicamente campos opcionales vacíos sin sobreescribir datos existentes
          const patch = {};
          if (!persona.lugarExpedicion && f.lugarExpedicion) patch.lugarExpedicion = f.lugarExpedicion;
          if (!persona.segundoApellido && f.segundoApellido) patch.segundoApellido = f.segundoApellido;
          if (!persona.estadoCivil && estadoCivilDb) patch.estadoCivil = estadoCivilDb;
          if (!persona.nacionalidad && f.nacionalidad) patch.nacionalidad = f.nacionalidad;
          if (!persona.telefono && f.telefonoFijo) patch.telefono = f.telefonoFijo;
          if (!persona.telefonoMovil && f.telefonoMovil) patch.telefonoMovil = f.telefonoMovil;
          if (!persona.direccion && f.direccion) patch.direccion = f.direccion;
          if (!persona.grupoSanguineo && grupoSangDb) patch.grupoSanguineo = grupoSangDb;
          if (!persona.correoContacto && f.correoElectronico) patch.correoContacto = f.correoElectronico;
          if (!persona.matricula) {
            const mat = await generarMatriculaUnica(
              {
                fechaNacimiento: persona.fechaNacimiento,
                primerApellido: persona.primerApellido,
                segundoApellido: persona.segundoApellido,
                nombres: persona.nombres,
                sexo: persona.sexo,
              },
              m => matriculaTomada(m, tx),
            );
            if (mat) patch.matricula = mat;
          }

          if (Object.keys(patch).length > 0) {
            persona = await tx.persona.update({
              where: { id: persona.id },
              data: patch,
            });
          }
          if (f.zona && !persona.domicilioZona?.zona) {
            await tx.personaZona.upsert({
              where: { personaId: persona.id },
              create: { personaId: persona.id, sedeId: sedeIdEmpresa, zona: f.zona },
              update: { zona: f.zona },
            });
          }
          totalVinculados += 1;
        }

        // Asegurar vínculo laboral activo en Afiliacion para la empresa autenticada
        const afiliacionActiva = await tx.afiliacion.findFirst({
          where: {
            personaId: persona.id,
            empleadorId: empresa.id,
            estado: { in: ['ACTIVA', 'ACTIVO'] },
            fechaFin: null,
          },
          select: { id: true },
        });

        if (!afiliacionActiva) {
          // Respetar el índice único parcial de INTEGRA (una afiliación vigente con fechaFin = null por persona)
          const vigenteOtra = await tx.afiliacion.findFirst({
            where: {
              personaId: persona.id,
              fechaFin: null,
            },
            select: { id: true, fechaInicio: true },
          });
          if (vigenteOtra) {
            const ayer = new Date(fechaRef.getTime() - 86400000);
            const fechaCierre = vigenteOtra.fechaInicio && vigenteOtra.fechaInicio > ayer
              ? vigenteOtra.fechaInicio
              : ayer;
            await tx.afiliacion.update({
              where: { id: vigenteOtra.id },
              data: {
                fechaFin: fechaCierre,
                estado: 'INACTIVA',
                motivo: 'Cambio de entidad empleadora (Afiliación masiva inicial — Portal del Empleador)',
              },
            });
          }

          await tx.afiliacion.create({
            data: {
              personaId: persona.id,
              empleadorId: empresa.id,
              numeroPatronal: empresa.numeroPatronal || empresa.nit,
              enteGestor: ENTE_GESTOR_DEFECTO,
              condicion: 'TRABAJADOR',
              regional: empresa.regionalPatronal || null,
              ...(sedeIdEmpresa ? { sedeId: sedeIdEmpresa } : {}),
              fechaInicio: fechaRef,
              fechaIngresoTrabajo: fechaRef,
              estado: 'ACTIVA',
              motivo: 'Afiliación masiva inicial — Portal del Empleador',
            },
          });
        } else {
          totalYaAfiliados += 1;
        }
      }

      const registro = await tx.portalCargaInicialAfiliacion.create({
        data: {
          empresaId: empresa.id,
          numeroPatronal: empresa.numeroPatronal || empresa.nit,
          tipoEmpleador: empresa.tipoEmpleador,
          totalProcesados: validado.filas.length,
          totalCreados,
          totalVinculados,
          nombreArchivo,
          usuario: usuarioActor,
          metadatos: payload.metadatos || null,
        },
      });

      return {
        cargaInicialCompletada: true,
        registro,
        resumen: {
          totalProcesados: validado.filas.length,
          totalCreados,
          totalVinculados,
          totalYaAfiliados,
        },
        empresa: {
          id: empresa.id,
          razonSocial: empresa.razonSocial,
          nit: empresa.nit,
          numeroPatronal: empresa.numeroPatronal,
          tipoEmpleador: empresa.tipoEmpleador,
          contextoEmpresa: contextoEmpresa(empresa.tipoEmpleador),
        },
      };
    }, { timeout: 60000 });

    return resultado;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err?.code === 'P2002') {
      const target = String(err?.meta?.target || '');
      if (target.includes('empresa_id') || target.includes('portal_carga_inicial')) {
        throw new ApiError(
          409,
          'carga_inicial_ya_completada',
          'Esta empresa ya completó su Afiliación Masiva Inicial.',
        );
      }
      throw new ApiError(409, 'registro_duplicado_detalle', `Conflicto de unicidad en: ${target}`);
    }
    throw err;
  }
}

module.exports = {
  obtenerEstado,
  generarPlantillaParaEmpresa,
  previsualizar,
  preverificarFilas,
  confirmar,
};
