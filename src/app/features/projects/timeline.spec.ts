import { calendar, rangeOf, timeline } from './timeline';

const RANGE = { start: '2026-12-01', end: '2026-12-10' };

describe('el plazo', () => {
  it('cuenta el primer día y el último', () => {
    expect(timeline(RANGE, '2026-12-01')).toMatchObject({
      percent: 10,
      progress: 'Va 1 de 10 días.',
      outlook: 'En tiempo: faltan 9 días.',
    });
    expect(timeline(RANGE, '2026-12-10')).toMatchObject({
      percent: 100,
      outlook: 'Queda poco: termina hoy.',
    });
  });

  it('verde, ámbar desde el 80 % y rojo solo si se pasó', () => {
    const level = (day: string) => timeline(RANGE, `2026-12-${day}`).level;
    expect(['07', '08', '10', '11'].map(level)).toEqual(['low', 'medium', 'medium', 'high']);
    expect(timeline(RANGE, '2026-12-09').outlook).toBe('Queda poco: falta 1 día.');
    expect(timeline(RANGE, '2026-12-11')).toMatchObject({
      percent: 100,
      progress: 'Van 11 días de 10 previstos.',
      outlook: 'Fuera de plazo: 1 día de retraso.',
    });
  });

  it('antes de empezar dice cuánto falta para empezar', () => {
    expect(timeline(RANGE, '2026-11-28')).toMatchObject({
      percent: 0,
      progress: '',
      outlook: 'Empieza en 3 días.',
    });
  });

  it('la fecha que falta sale de los trabajos', () => {
    const of = (startDate?: string, endDate?: string, items: [string?, string?][] = []) =>
      rangeOf({
        project: { id: 'p', name: 'Casa', status: 'IDEA', startDate, endDate },
        paid: 0,
        areas: [],
        plannedPayments: [],
        unassignedItems: items.map(([from, to], i) => ({
          item: { id: `${i}`, name: 'x', sortOrder: 0, startDate: from, endDate: to },
          paid: 0,
          status: 'PENDING',
        })),
      });
    expect(of('2026-12-01', '2026-12-10')).toEqual(RANGE);
    expect(of('2026-12-01', undefined, [['2026-12-03', '2026-12-10'], ['2026-12-04']])).toEqual(
      RANGE,
    );
    expect(of(undefined, '2026-12-10', [['2026-12-01', '2026-12-05']])).toEqual(RANGE);
    expect(of('2026-12-01')).toBeUndefined();
    expect(of('2027-01-01', undefined, [['2026-12-03', '2026-12-10']])).toBeUndefined();
  });
});

describe('el calendario', () => {
  const kinds = (today?: string) =>
    calendar({ start: '2026-12-30', end: '2027-01-02' }, today, 'MONDAY').flatMap(({ days }) =>
      days.flatMap((day) =>
        day && day.kind !== 'none' ? [`${day.date.slice(5)} ${day.kind}`] : [],
      ),
    );

  it('separa lo que ya pasó de lo que falta', () => {
    expect(kinds('2026-12-31')).toEqual(['12-30 past', '12-31 past', '01-01 left', '01-02 left']);
    expect(kinds()).toEqual(['12-30 left', '12-31 left', '01-01 left', '01-02 left']);
  });

  it('marca los días de retraso', () => {
    expect(kinds('2027-01-04').slice(-3)).toEqual(['01-02 past', '01-03 late', '01-04 late']);
  });

  it('cada mes empieza en su día de la semana', () => {
    // El 1 de diciembre de 2026 es martes
    const holes = (startsOn: 'MONDAY' | 'SUNDAY') =>
      calendar(RANGE, undefined, startsOn)[0].days.findIndex((day) => day);
    expect([holes('MONDAY'), holes('SUNDAY')]).toEqual([1, 2]);
  });
});
