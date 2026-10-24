import axios from "axios";

const baseURL = import.meta.env.VITE_API_URL || "http://localhost:4000";

const API = axios.create({
  baseURL,
  // Sends the httpOnly refresh-token cookie to /api/auth/refresh
  withCredentials: true,

  headers: {
    "Content-Type": "application/json",
  },
});

API.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const AUTH_CALL = /\/api\/(auth|user)\/(login|register|refresh|change-password|logout)/;

const endSession = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.assign("/login");
};

// One refresh at a time; concurrent 401s wait for the same attempt
let refreshing = null;
const refreshAccessToken = () => {
  refreshing ||= axios
    .post(`${baseURL}/api/auth/refresh`, {}, { withCredentials: true })
    .then(({ data }) => {
      localStorage.setItem("token", data.token);
      return data.token;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

// An expired access token is renewed silently from the refresh cookie and the
// request retried once; if that fails too, the user goes back to login.
API.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    const hadToken = !!localStorage.getItem("token");
    if (response?.status !== 401 || !hadToken || AUTH_CALL.test(config?.url || "") || config?._retried) {
      return Promise.reject(error);
    }

    try {
      const token = await refreshAccessToken();
      config._retried = true;
      config.headers.Authorization = `Bearer ${token}`;
      return API(config);
    } catch {
      endSession();
      return Promise.reject(error);
    }
  }
);

export default API;
