/** La web publicada llama directo al API. La dirección la escribe `node tools/published.mjs https://…`, aquí y en `vercel.json`. */
const API = 'https://finanzas-backend-1v5q.onrender.com';

export const environment = {
  apiUrl: `${API}/api/v1`,
  wakeUrl: `${API}/actuator/health/liveness` as string | null,
  countVisits: true as boolean,
};
