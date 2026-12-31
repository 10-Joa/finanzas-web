/** El piloto y las pruebas: el API se sirve en el mismo dominio que la web, detrás del proxy. */
export const environment = {
  apiUrl: '/api/v1',
  /** Dirección que dice si el servidor está despierto, o `null` si nunca se duerme. */
  wakeUrl: null as string | null,
  /** Contar las visitas en Vercel. Solo existe en la web publicada. */
  countVisits: false as boolean,
};
