import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function Navbar() {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  function handleSearchSubmit(e) {
    e.preventDefault();

    if (!query.trim()) return;

    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  }

  return (
    <nav
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        background: "rgba(8,7,13,0.6)",
        backdropFilter: "blur(20px)",
        borderBottom: "1px solid var(--border-soft)",
      }}
    >
      <div
        className="container"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
          padding: "14px 40px",
        }}
      >
        <Link to="/" className="brand">
          <span className="brand-title">Reel</span>
          <span className="brand-subtitle">By the Lisan al-Gaib</span>
        </Link>

        <Link to="/explore" className="btn">
          Explore
        </Link>

        <form
          onSubmit={handleSearchSubmit}
          style={{
            marginLeft: "auto",
            flex: "1 1 180px",
            maxWidth: 280,
          }}
        >
          <input
            className="input"
            style={{
              width: "100%",
              borderRadius: 999,
              padding: "10px 18px",
            }}
            placeholder="Search movies or people..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>

        {user ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <Link to="/watchlists" className="btn">
              Lists
            </Link>

            <Link to={`/profile/${user.id}`} className="btn">
              {user.name}
            </Link>

            <button className="btn" onClick={logout}>
              Log out
            </button>
          </div>
        ) : (
          <Link to="/login" className="btn btn-primary">
            Sign in
          </Link>
        )}
      </div>
    </nav>
  );
}
