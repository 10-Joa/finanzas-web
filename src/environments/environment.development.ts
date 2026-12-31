/** Desarrollo: el API corre aparte y solo acepta a `http://localhost:4200` (FRONTEND_URL del backend). */
export const environment = {
  apiUrl: 'http://localhost:8080/api/v1',
  wakeUrl: null as string | null,
  countVisits: false as boolean,
};
