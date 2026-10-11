import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "../api/client";

const GENRES = [
  "Action",
  "Comedy",
  "Drama",
  "Science Fiction",
  "Horror",
  "Romance",
  "Thriller",
];
const RUNTIMES = [
  { label: "Any length", value: null },
  { label: "Under 90 min", value: 90 },
  { label: "Under 2 hours", value: 120 },
];

export default function MoodPicker() {
  const [genre, setGenre] = useState(null);
  const [runtime, setRuntime] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handlePick() {
    setLoading(true);
    try {
      const { data } = await client.post("/recommendations/mood", {
        genres: genre ? [genre] : [],
        maxRuntime: runtime,
      });
      navigate(`/movies/${data.id}`);
    } catch (err) {
      alert("Couldn't find a match, try different filters.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 36, padding: 20 }}>
      <h2 style={{ fontSize: 16, marginBottom: 12 }}>
        What should I watch tonight?
      </h2>
      <div
        style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}
      >
        {GENRES.map((g) => (
          <button
            key={g}
            className="btn"
            onClick={() => setGenre(genre === g ? null : g)}
            style={
              genre === g
                ? { background: "var(--purple)", borderColor: "var(--purple)" }
                : {}
            }
          >
            {g}
          </button>
        ))}
      </div>
      <div
        style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}
      >
        {RUNTIMES.map((r) => (
          <button
            key={r.label}
            className="btn"
            onClick={() => setRuntime(r.value)}
            style={
              runtime === r.value
                ? { background: "var(--purple)", borderColor: "var(--purple)" }
                : {}
            }
          >
            {r.label}
          </button>
        ))}
      </div>
      <button
        className="btn btn-primary"
        onClick={handlePick}
        disabled={loading}
      >
        {loading ? "Finding something..." : "Surprise me"}
      </button>
    </div>
  );
}
