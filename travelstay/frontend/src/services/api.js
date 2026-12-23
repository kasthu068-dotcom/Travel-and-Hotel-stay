import axios from "axios";

// One axios instance for the whole app. The base URL comes from VITE_API_URL.
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api" });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("ts_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // Expired or invalid session: drop it and let AuthContext redirect.
    if (err.response?.status === 401 && localStorage.getItem("ts_token")) {
      localStorage.removeItem("ts_token");
      localStorage.removeItem("ts_user");
      window.dispatchEvent(new Event("ts-logout"));
    }
    return Promise.reject(err);
  }
);

const data = (promise) => promise.then((r) => r.data.data);

export const http = {
  get: (url, params) => data(api.get(url, { params })),
  post: (url, body) => data(api.post(url, body)),
  put: (url, body) => data(api.put(url, body)),
  patch: (url, body) => data(api.patch(url, body)),
  del: (url) => data(api.delete(url)),
};

export const errMsg = (e) => e.response?.data?.message || (e.request ? "Cannot reach the server. Is the backend running?" : e.message) || "Something went wrong";
export const fieldErrors = (e) => e.response?.data?.errors || {};
export default api;
