const day = 86_400_000;
const tolerance = 0.000001;

function numberBetween(value, min, max, label) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${label} debe estar entre ${min} y ${max}.`);
  }
  return value;
}

function mean(rows, maximum, totalWeight) {
  numberBetween(maximum, 0.01, 1000, 'La nota máxima');
  const totals = rows.reduce((sum, { grade, weight }) => {
    const validGrade = numberBetween(grade, 0, maximum, 'Cada nota');
    const validWeight = numberBetween(weight, 0.01, totalWeight, 'Cada peso');
    return { points: sum.points + validGrade * validWeight, weight: sum.weight + validWeight };
  }, { points: 0, weight: 0 });
  if (!totals.weight) throw new RangeError('Agrega al menos una nota con su peso.');
  return totals;
}

export function weightedAverage(rows, maximum) {
  const { points, weight } = mean(rows, maximum, 1000);
  return points / weight;
}

export function requiredGrade(rows, maximum, target) {
  numberBetween(target, 0, maximum, 'La meta');
  const { points, weight } = mean(rows, maximum, 100);
  if (weight >= 100 - tolerance) {
    throw new RangeError('Los pesos registrados deben sumar menos de 100 % para dejar una parte pendiente.');
  }
  const pending = 100 - weight;
  const needed = (target * 100 - points) / pending;
  return { needed: needed > tolerance ? needed : 0, pending, possible: needed <= maximum + tolerance };
}

export function semesterScenario(rows, maximum) {
  const { points, weight } = mean(rows, maximum, 100);
  if (Math.abs(weight - 100) > tolerance) throw new RangeError('Los pesos deben sumar 100 %.');
  return points / weight;
}

export function attendance(total, attended, goal) {
  if (!Number.isInteger(total) || !Number.isInteger(attended)) {
    throw new RangeError('Las sesiones deben expresarse como números enteros.');
  }
  numberBetween(total, 1, 10000, 'El total de sesiones');
  numberBetween(attended, 0, total, 'Las asistencias');
  numberBetween(goal, 0, 100, 'La meta de asistencia');
  const minimum = Math.max(0, Math.ceil(total * goal / 100 - tolerance));
  return { rate: attended / total * 100, minimum, difference: attended - minimum };
}

export function budget(income, expenses) {
  numberBetween(income, 0, 1_000_000_000, 'El ingreso');
  const cents = expenses.reduce((sum, expense) => {
    numberBetween(expense, 0, 1_000_000_000, 'Cada gasto');
    return sum + Math.round(expense * 100);
  }, 0);
  return { expenses: cents / 100, balance: (Math.round(income * 100) - cents) / 100 };
}

function asUtc(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Ingresa una fecha válida.');
  const date = new Date(`${value}T00:00:00Z`);
  const time = date.getTime();
  if (!Number.isFinite(time) || date.toISOString().slice(0, 10) !== value) {
    throw new RangeError('Ingresa una fecha válida.');
  }
  return time;
}

export function countAcademicDays(start, end, excludedDates = []) {
  const first = asUtc(start);
  const last = asUtc(end);
  if (last < first) throw new RangeError('La fecha final debe ser igual o posterior a la inicial.');
  const count = (last - first) / day + 1;
  if (count > 3660) throw new RangeError('Selecciona un intervalo de hasta 3660 días.');
  const exclusions = new Set(excludedDates.map(asUtc));
  let weekdays = 0;
  for (let time = first; time <= last; time += day) {
    const weekday = new Date(time).getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !exclusions.has(time)) weekdays += 1;
  }
  return { count, weekdays };
}
