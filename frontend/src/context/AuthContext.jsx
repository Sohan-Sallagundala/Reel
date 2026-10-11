import React, { createContext, useContext, useEffect, useState } from "react";
import client from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("reel_token");
    if (!token) {
      setLoading(false);
      return;
    }
    client
      .get("/auth/me")
      .then((res) => setUser(res.data))
      .catch(() => localStorage.removeItem("reel_token"))
      .finally(() => setLoading(false));
  }, []);

  function loginWithToken(token, userData) {
    localStorage.setItem("reel_token", token);
    setUser(userData);
  }

  function logout() {
    localStorage.removeItem("reel_token");
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, setUser, loading, loginWithToken, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
