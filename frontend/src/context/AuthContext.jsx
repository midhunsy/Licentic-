import { createContext, useContext, useState } from "react";
import API from "../api/axiosInstance";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [user, setUser] = useState(() => {
    const storedUser = localStorage.getItem("user");
    return storedUser ? JSON.parse(storedUser) : null;
  });

  const login = (userData, jwtToken = null ) => {
    setUser(userData);
    setToken(jwtToken);

    if (userData) {
      localStorage.setItem("user", JSON.stringify(userData));
    }
    if (jwtToken) {
      localStorage.setItem("token", jwtToken);
    }
  };

  // Merges fresh profile fields (e.g. staff permissions) without touching the session
  const updateUser = (fields) => {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, ...fields };
      localStorage.setItem("user", JSON.stringify(next));
      return next;
    });
  };

  const logout = () => {
    // Clears the httpOnly download cookie; local state is cleared regardless
    API.post("/api/auth/logout").catch(() => {});
    setUser(null);
    setToken(null);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
  };

  const isAuthenticated = !!token;

  return (
    <AuthContext.Provider
      value={{ user, token, login, logout, updateUser, isAuthenticated }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
