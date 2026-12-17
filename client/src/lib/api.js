const BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const TOKEN_KEY = 'sweety.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Error carrying the API's message and the field it is about. */
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message || 'Something went wrong. Please try again.');
    this.status = status;
    this.field = body?.error?.field;
    this.details = body?.error?.details;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

async function request(method, path, body) {
  const headers = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, { error: { message: 'Cannot reach the server. Check that the API is running.' } });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(res.status, data);
  }
  return data;
}

const qs = (params = {}) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
};

export const api = {
  register: (body) => request('POST', '/auth/register', body),
  login: (body) => request('POST', '/auth/login', body),
  me: () => request('GET', '/auth/me'),

  listReadings: (params) => request('GET', `/readings${qs(params)}`),
  createReading: (body) => request('POST', '/readings', body),
  updateReading: (id, body) => request('PUT', `/readings/${id}`, body),
  deleteReading: (id) => request('DELETE', `/readings/${id}`),
  async downloadCsv(params) {
    const res = await fetch(`${BASE}/readings/export.csv${qs(params)}`, {
      headers: { Authorization: `Bearer ${tokenStore.get()}` },
    });
    if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
    return res.blob();
  },

  report: (type, date) => request('GET', `/reports/${type}${qs({ date })}`),

  listDoctors: () => request('GET', '/care-team/doctors'),
  addDoctor: (doctorEmail) => request('POST', '/care-team/doctors', { doctorEmail }),
  removeDoctor: (id) => request('DELETE', `/care-team/doctors/${id}`),
  reminders: () => request('GET', '/care-team/reminders'),

  patients: () => request('GET', '/doctor/patients'),
  patientReport: (patientId, type, date) => request('GET', `/doctor/patients/${patientId}/reports/${type}${qs({ date })}`),
  patientReadings: (patientId, params) => request('GET', `/doctor/patients/${patientId}/readings${qs(params)}`),

  // Optional AI features
  aiStatus: () => request('GET', '/ai/status'),
  patientExplainReport: (patientId, type, date) =>
    request('POST', `/doctor/patients/${patientId}/reports/${type}/explain${qs({ date })}`),
  explainReport: (type, date) => request('POST', `/ai/reports/${type}/explain${qs({ date })}`),
  parseReading: (text) => request('POST', '/ai/parse-reading', { text }),
  chatHistory: () => request('GET', '/ai/chat'),
  sendChat: (message) => request('POST', '/ai/chat', { message }),
  clearChat: () => request('DELETE', '/ai/chat'),
  deleteMemory: (id) => request('DELETE', `/ai/memories/${id}`),
};
