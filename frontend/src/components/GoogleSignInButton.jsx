import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";

export default function GoogleSignInButton() {
  const ref = useRef(null);
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!window.google || !ref.current) return;

    window.google.accounts.id.initialize({
      client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
      callback: async (response) => {
        const { data } = await client.post("/auth/google", { idToken: response.credential });
        loginWithToken(data.token, data.user);
        navigate(data.user.onboarded ? "/" : "/onboarding");
      },
    });

    window.google.accounts.id.renderButton(ref.current, { theme: "filled_black", shape: "pill" });
  }, []);

  return <div ref={ref} style={{ display: "flex", justifyContent: "center" }} />;
}
