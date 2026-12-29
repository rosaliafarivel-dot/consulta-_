/** Rangos de los signos vitales, iguales a los del sistema original. */
const v = (nivel, texto = '') => ({ nivel, texto });

/** Recorre los límites en orden: el primero que cumpla da la valoración. */
const primero = (casos) => casos.find(([cumple]) => cumple)[1];

function valorar(s) {
  const { sistolica: ps, diastolica: pd, cardiaca: fc, respiratoria: fr, temperatura: t, saturacion: sat, imc } = s;
  return {
    presion: primero([
      [ps < 80 || pd < 50, v('critico', 'Hipotensión severa: riesgo de shock, mareos intensos y síncope')],
      [ps < 90 || pd < 60, v('regular', 'Hipotensión: puede causar mareos, fatiga y visión borrosa')],
      [ps <= 120 && pd <= 80, v('normal')],
      [ps <= 129 && pd <= 80, v('regular', 'Presión elevada: riesgo de desarrollar hipertensión si no se controla')],
      // El original pide cualquiera de las dos cifras; aquí ambas, para no mostrar como leve una cifra crítica.
      [ps <= 139 && pd <= 89, v('regular', 'Hipertensión grado 1: iniciar cambios en estilo de vida y monitoreo')],
      [ps <= 180 && pd <= 120, v('critico', 'Hipertensión grado 2: riesgo cardiovascular alto, requiere tratamiento')],
      [true, v('critico', 'Crisis hipertensiva: riesgo de daño orgánico, atención inmediata')],
    ]),
    cardiaca: primero([
      [fc < 50, v('critico', 'Bradicardia severa: riesgo de síncope y fallo cardíaco')],
      [fc < 60, v('regular', 'Bradicardia: frecuencia baja, valorar si es deportista o sintomático')],
      [fc <= 100, v('normal')],
      [fc <= 120, v('regular', 'Taquicardia leve: puede indicar estrés, ansiedad o deshidratación')],
      [true, v('critico', 'Taquicardia significativa: evaluar causa, riesgo de arritmia')],
    ]),
    respiratoria: primero([
      [fr < 10, v('critico', 'Bradipnea severa: riesgo de hipoxia e insuficiencia respiratoria')],
      [fr < 12, v('regular', 'Bradipnea: frecuencia respiratoria baja, vigilar nivel de conciencia')],
      [fr <= 20, v('normal')],
      [fr <= 24, v('regular', 'Taquipnea leve: puede indicar ansiedad, fiebre o dolor')],
      [true, v('critico', 'Taquipnea: dificultad respiratoria, evaluar causa subyacente')],
    ]),
    temperatura: primero([
      [t < 35, v('critico', 'Hipotermia: riesgo de arritmia y fallo orgánico')],
      [t < 36, v('regular', 'Temperatura baja: posible hipotermia leve, abrigar y monitorear')],
      [t <= 37.5, v('normal')],
      [t <= 38, v('regular', 'Febrícula: estado subfebril, vigilar evolución')],
      [t <= 39, v('critico', 'Fiebre: proceso infeccioso o inflamatorio, investigar causa')],
      [true, v('critico', 'Fiebre alta: riesgo de convulsiones, requiere tratamiento urgente')],
    ]),
    saturacion: primero([
      [sat >= 95, v('normal')],
      [sat >= 90, v('regular', 'Saturación baja: hipoxemia leve, considerar oxígeno suplementario')],
      [sat >= 85, v('critico', 'Hipoxemia moderada: requiere oxígeno suplementario inmediato')],
      [true, v('critico', 'Hipoxemia severa: insuficiencia respiratoria, atención de emergencia')],
    ]),
    imc: primero([
      [imc < 16, v('critico', 'Delgadez severa')], [imc < 17, v('regular', 'Delgadez moderada')], [imc < 18.5, v('regular', 'Bajo peso')], [imc < 25, v('normal', 'Peso normal')],
      [imc < 30, v('regular', 'Sobrepeso')], [imc < 35, v('regular', 'Obesidad I')], [imc < 40, v('critico', 'Obesidad II')], [true, v('critico', 'Obesidad III')],
    ]),
  };
}

const calcularImc = (peso, talla) => Math.round((peso / (talla * talla)) * 100) / 100;

module.exports = { valorar, calcularImc };
