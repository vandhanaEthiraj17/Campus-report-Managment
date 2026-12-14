import axios from 'axios';

let memoryToken: string | null = null;
try {
  memoryToken = localStorage.getItem('smart_campus_token');
} catch {
  memoryToken = null;
}

const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Set default header immediately if token is available on startup
if (memoryToken) {
  api.defaults.headers.common['Authorization'] = `Bearer ${memoryToken}`;
}

export const setApiAuthToken = (token: string | null) => {
  memoryToken = token;
  try {
    if (token) {
      localStorage.setItem('smart_campus_token', token);
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      localStorage.removeItem('smart_campus_token');
      delete api.defaults.headers.common['Authorization'];
    }
  } catch (err) {
    console.warn('[API Auth] Failed to synchronize token with localStorage', err);
  }
};

export const getApiAuthToken = (): string | null => {
  if (memoryToken) return memoryToken;
  try {
    const stored = localStorage.getItem('smart_campus_token');
    if (stored) {
      memoryToken = stored;
      return stored;
    }
  } catch {
    // ignore
  }
  return null;
};

// Interceptor to inject JWT token
api.interceptors.request.use(
  (config) => {
    const token = getApiAuthToken();
    if (token) {
      // Set Authorization using Axios 1.x set method and fallback properties
      if (config.headers && typeof (config.headers as any).set === 'function') {
        (config.headers as any).set('Authorization', `Bearer ${token}`);
      } else {
        config.headers = config.headers || {};
        (config.headers as any).Authorization = `Bearer ${token}`;
      }
    }
    // For FormData uploads, remove explicit Content-Type so Axios/browser sets boundary correctly
    if (config.data instanceof FormData) {
      if (config.headers && typeof (config.headers as any).delete === 'function') {
        (config.headers as any).delete('Content-Type');
      }
      delete (config.headers as any)['Content-Type'];
      delete (config.headers as any)['content-type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Global response interceptor for 401 unauth handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const url = String(error.config?.url || '');
      const isAuthEndpoint =
        url.includes('/auth/login') ||
        url.includes('/auth/register') ||
        url.includes('/auth/verify') ||
        url.includes('/auth/request-otp');

      // Do not treat login/register credential errors as session invalidations
      if (!isAuthEndpoint) {
        setApiAuthToken(null);
        try {
          localStorage.removeItem('smart_campus_user');
        } catch {}
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('smartcampus:unauthorized', {
              detail: { message: error.response?.data?.message || 'Session expired' },
            })
          );
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;
