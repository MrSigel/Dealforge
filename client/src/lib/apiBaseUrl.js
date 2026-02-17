const explicitBaseUrl = import.meta.env.VITE_API_BASE_URL;

const defaultBaseUrl = import.meta.env.DEV
  ? `http://${window.location.hostname}:3000/api`
  : '/api';

const normalizedBaseUrl = explicitBaseUrl
  ? explicitBaseUrl.replace(/\/+$/, '')
  : defaultBaseUrl;

export default normalizedBaseUrl;
