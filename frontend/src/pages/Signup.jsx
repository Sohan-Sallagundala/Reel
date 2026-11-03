import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";

export default function Signup() {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const clean = username.toLowerCase().trim();

    if (clean.length < 3) {
      setUsernameStatus(null);
      return;
    }

    const timeout = setTimeout(() => {
      client
        .get("/auth/check-username", {
          params: { username: clean },
        })
        .then((r) =>
          setUsernameStatus(r.data.available ? "available" : "taken"),
        )
        .catch(() => {
          setUsernameStatus(null);
        });
    }, 350);

    return () => clearTimeout(timeout);
  }, [username]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    try {
      const { data } = await client.post("/auth/register", {
        name,
        username,
        email,
        password,
      });

      loginWithToken(data.token, data.user);
      navigate("/onboarding");
    } catch (err) {
      setError(err.response?.data?.error || "signup failed");
    }
  }

  return (
    <div
      className="container"
      style={{
        maxWidth: 420,
        paddingTop: 80,
        paddingBottom: 40,
      }}
    >
      <h1 style={{ marginBottom: 24 }}>Create your account</h1>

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
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <div>
          <input
            className="input"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            required
          />

          {usernameStatus && (
            <div
              style={{
                fontSize: 12,
                marginTop: 4,
                color:
                  usernameStatus === "available"
                    ? "var(--cyan)"
                    : "var(--pink)",
              }}
            >
              {usernameStatus === "available"
                ? "Username available"
                : "Username taken"}
            </div>
          )}
        </div>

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
          Create account
        </button>
      </form>

      <p
        className="text-muted"
        style={{ marginTop: 14, fontSize: 12, lineHeight: 1.6 }}
      >
        REEL. is an independent student project. By creating an account, you
        acknowledge that your account and activity information will be stored
        to provide app features.{" "}
        <Link to="/privacy">Read the Privacy Policy</Link>.
      </p>

      <p className="text-muted" style={{ marginTop: 20 }}>
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}