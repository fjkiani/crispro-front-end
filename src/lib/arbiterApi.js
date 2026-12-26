import { API_ROOT } from './apiConfig';
import { apiGet, apiPost } from './patientApi';

/** GET /api/v1/patients/{id}/mans-preparedness */
export async function fetchMansPreparedness(patientId) {
  return apiGet(`/api/v1/patients/${encodeURIComponent(patientId)}/mans-preparedness`);
}

export { API_ROOT };