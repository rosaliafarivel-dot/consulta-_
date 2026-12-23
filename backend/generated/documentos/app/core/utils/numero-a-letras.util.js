"use strict";
/**
 * Utilidad para convertir importes numéricos a su representación oficial en palabras (Bolivianos).
 * Formato estándar institucional: "DOS MIL CIENTO VEINTICINCO 60/100 BS."
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.numeroALetras = numeroALetras;
function unidades(num) {
    switch (num) {
        case 1: return 'UN';
        case 2: return 'DOS';
        case 3: return 'TRES';
        case 4: return 'CUATRO';
        case 5: return 'CINCO';
        case 6: return 'SEIS';
        case 7: return 'SIETE';
        case 8: return 'OCHO';
        case 9: return 'NUEVE';
        default: return '';
    }
}
function decenasYUnidades(num) {
    if (num < 10)
        return unidades(num);
    if (num === 10)
        return 'DIEZ';
    if (num === 11)
        return 'ONCE';
    if (num === 12)
        return 'DOCE';
    if (num === 13)
        return 'TRECE';
    if (num === 14)
        return 'CATORCE';
    if (num === 15)
        return 'QUINCE';
    if (num === 16)
        return 'DIECISEIS';
    if (num === 17)
        return 'DIECISIETE';
    if (num === 18)
        return 'DIECIOCHO';
    if (num === 19)
        return 'DIECINUEVE';
    if (num === 20)
        return 'VEINTE';
    if (num > 20 && num < 30) {
        return 'VEINTI' + unidades(num - 20);
    }
    if (num === 30)
        return 'TREINTA';
    if (num === 40)
        return 'CUARENTA';
    if (num === 50)
        return 'CINCUENTA';
    if (num === 60)
        return 'SESENTA';
    if (num === 70)
        return 'SETENTA';
    if (num === 80)
        return 'OCHENTA';
    if (num === 90)
        return 'NOVENTA';
    const decena = Math.floor(num / 10) * 10;
    const unidad = num % 10;
    return decenasYUnidades(decena) + ' Y ' + unidades(unidad);
}
function centenas(num) {
    if (num === 100)
        return 'CIEN';
    if (num < 100)
        return decenasYUnidades(num);
    if (num > 100 && num < 200) {
        return 'CIENTO ' + decenasYUnidades(num - 100);
    }
    if (num >= 200 && num < 300) {
        return 'DOSCIENTOS' + (num % 100 > 0 ? ' ' + decenasYUnidades(num % 100) : '');
    }
    if (num >= 300 && num < 400) {
        return 'TRESCIENTOS' + (num % 100 > 0 ? ' ' + decenasYUnidades(num % 100) : '');
    }
    if (num >= 400 && num < 500) {
        return 'CUATROCIENTOS' + (num % 100 > 0 ? ' ' + decenasYUnidades(num % 100) : '');
    }
    if (num >= 500 && num < 600) {
        return 'QUINIENTOS' + (num % 100 > 0 ? ' ' + decenasYUnidades(num % 100) : '');
    }
    if (num >= 600 && num < 700) {
        return 'SEISCIENTOS' + (num % 100 > 0 ? ' ' + decenasYUnidades(num % 100) : '');
    }
    if (num >= 700 && num < 800) {
        return 'SETECIENTOS' + (num % 100 > 0 ? ' ' + decenasYUnidades(num % 100) : '');
    }
    if (num >= 800 && num < 900) {
        return 'OCHOCIENTOS' + (num % 100 > 0 ? ' ' + decenasYUnidades(num % 100) : '');
    }
    if (num >= 900 && num < 1000) {
        return 'NOVECIENTOS' + (num % 100 > 0 ? ' ' + decenasYUnidades(num % 100) : '');
    }
    return '';
}
function seccionMiles(num) {
    const miles = Math.floor(num / 1000);
    const resto = num % 1000;
    let strMiles = '';
    let strResto = '';
    if (miles === 1) {
        strMiles = 'MIL';
    }
    else if (miles > 1) {
        strMiles = centenas(miles) + ' MIL';
    }
    if (resto > 0) {
        strResto = centenas(resto);
    }
    if (strMiles && strResto) {
        return strMiles + ' ' + strResto;
    }
    return strMiles || strResto || '';
}
function seccionMillones(num) {
    const millones = Math.floor(num / 1000000);
    const resto = num % 1000000;
    let strMillones = '';
    let strResto = '';
    if (millones === 1) {
        strMillones = 'UN MILLON';
    }
    else if (millones > 1) {
        strMillones = centenas(millones) + ' MILLONES';
    }
    if (resto > 0) {
        strResto = seccionMiles(resto);
    }
    if (strMillones && strResto) {
        return strMillones + ' ' + strResto;
    }
    return strMillones || strResto || '';
}
function numeroALetras(monto) {
    if (isNaN(monto) || monto === null || monto === undefined) {
        return 'CERO 00/100 BS.';
    }
    const valAbs = Math.abs(monto);
    const enteros = Math.floor(valAbs);
    const centavos = Math.round((valAbs - enteros) * 100);
    const centavosStr = String(centavos).padStart(2, '0') + '/100 BS.';
    if (enteros === 0) {
        return `CERO ${centavosStr}`;
    }
    let palabras = '';
    if (enteros < 1000) {
        palabras = centenas(enteros);
    }
    else if (enteros < 1000000) {
        palabras = seccionMiles(enteros);
    }
    else {
        palabras = seccionMillones(enteros);
    }
    return `${palabras.trim()} ${centavosStr}`;
}
