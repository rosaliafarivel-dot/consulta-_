"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tiposPdf = void 0;
exports.datosPdfPortal = datosPdfPortal;
const numero_a_letras_util_1 = require("../../../core/utils/numero-a-letras.util");
const portal_documentos_plantilla_1 = require("../portal-empleador/services/portal-documentos-plantilla");
exports.tiposPdf = {
    COT01: 'COT_01', PLANILLAS: 'PLANILLA_SUELDOS', LIQUIDACION: 'LIQUIDACION_MORA',
};
function datosPdfPortal(expediente) {
    const { portal, gestion, mes } = expediente;
    const { empresa, trabajadores, totales, liquidacion } = portal;
    const formulario = portal.formulario || {};
    const bajoSmn = trabajadores.filter(t => t.esMenorSmn);
    const totalDiferenciaSmn = Number(bajoSmn.reduce((total, t) => total + t.diferenciaSmn, 0).toFixed(2));
    const res = liquidacion.resultado;
    const importe = res.totalLiquidacionMora;
    const sinAporte = { nro: 0, totalPlanilla: 0, importe: 0 };
    const permanentes = trabajadores.filter(t => t.tipoPersonal !== 'RENTISTA');
    const rentistas = trabajadores.filter(t => t.tipoPersonal === 'RENTISTA');
    const subtotal = (grupo) => ({ nro: grupo.length,
        totalPlanilla: grupo.reduce((total, t) => total + t.totalGanado, 0),
        importe: grupo.reduce((total, t) => total + t.aporteTotalTrabajador - t.aporteDiferencia10, 0) });
    return {
        codigoTramiteCut: expediente.codigo, gestion, mes,
        nombreMes: new Intl.DateTimeFormat('es-BO', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(gestion, mes - 1, 1))),
        fechaDeclaracionTexto: new Intl.DateTimeFormat('es-BO', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/La_Paz' }).format(new Date(expediente.presentadaEn)),
        empresa: { ...empresa, ...formulario.empresaContacto, tipoEmpresa: empresa.sector },
        representanteLegal: formulario.representanteLegal || { nombre: '', ci: '' },
        tipoTramiteCot01: formulario.tipoTramiteCot01 || 'REGULAR', formCot02Nro: formulario.formCot02Nro,
        formCot03Nro: formulario.formCot03Nro, formularioInspeccion: formulario.formularioInspeccion,
        smnVigente: trabajadores[0].smnVigente,
        trabajadores, trabajadoresBajoSmn: bajoSmn,
        totales: { ...totales, totalDiferenciaSmn, totalOtrosDescuentos: totales.totalOtrosDesc },
        seccionC: formulario.seccionC || {
            permanentes: subtotal(permanentes), rentistas: subtotal(rentistas), eventuales: sinAporte, voluntarios: sinAporte, transferencia: sinAporte,
            diferenciaSmn: { nro: bajoSmn.length, totalPlanilla: totalDiferenciaSmn, importe: totales.subtotalPlanillaDiferencia },
            totalCotizaciones: { nro: trabajadores.length, totalPlanilla: totales.totalGanadoGlobal + totalDiferenciaSmn, importe: res.aporteBaseMora },
        },
        mora: (0, portal_documentos_plantilla_1.moraPdfPortal)(liquidacion, formulario.regionalMora),
        grupo: portal.grupo,
        sigep: portal.sigep || null,
        importeTotalACancelar: importe, importeTotalEnLetras: formulario.importeTotalEnLetras || (0, numero_a_letras_util_1.numeroALetras)(importe),
    };
}
