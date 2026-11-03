import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    try {
      const { data } = await client.post("/auth/login", {
        email,
        password,
      });

      loginWithToken(data.token, data.user);
      navigate(data.user.onboarded ? "/" : "/onboarding");
    } catch (err) {
      setError(err.response?.data?.error || "login failed");
    }
  }

  return (
    <div className="container" style={{ maxWidth: 420, paddingTop: 80 }}>
      <h1 style={{ marginBottom: 24 }}>Welcome back</h1>

      <form
        onSubmit={handleSubmit}
        className="card"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <input
          className="input"
          placeholder="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <input
          className="input"
          placeholder="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        {error && <p style={{ color: "var(--pink)" }}>{error}</p>}

        <button className="btn btn-primary" type="submit">
          Sign in
        </button>
      </form>

      <p
        className="text-muted"
        style={{ marginTop: 14, fontSize: 12, lineHeight: 1.6 }}
      >
        REEL. is an independent student project. Account information is stored
        to provide app features.{" "}
        <Link to="/privacy">Read the Privacy Policy</Link>.
      </p>

      <p className="text-muted" style={{ marginTop: 20 }}>
        No account? <Link to="/signup">Sign up</Link>
      </p>
    </div>
  );
}