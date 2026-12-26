export interface Bar {
  /** Desde arriba, en porcentaje del alto del gráfico. */
  top: number;
  size: number;
  down: boolean;
}

/** Dónde va cada barra. Todas salen de la misma línea del cero, y las negativas van hacia abajo. */
export function barsOf(rows: readonly (readonly number[])[]): { zero: number; bars: Bar[][] } {
  const all = rows.flat();
  const most = Math.max(0, ...all);
  const span = most - Math.min(0, ...all);
  const share = (amount: number) => (span > 0 ? (amount / span) * 100 : 0);
  const zero = span > 0 ? share(most) : 100;
  return {
    zero,
    bars: rows.map((values) =>
      values.map((value) => {
        const size = share(Math.abs(value));
        return { top: value < 0 ? zero : zero - size, size, down: value < 0 };
      }),
    ),
  };
}
