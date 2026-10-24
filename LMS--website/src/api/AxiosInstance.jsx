import axios from "axios";

// Same-origin by default: nginx proxies /api to the backend. Override with VITE_API_URL.
const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "",

  headers: {
    "Content-Type": "application/json",
  },
});

export default API;
