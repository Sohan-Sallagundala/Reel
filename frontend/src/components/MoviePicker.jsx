import React, { useState } from "react";
import client from "../api/client";

export default function MoviePicker({ selected, onChange }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);

  async function search(q) {
    setQuery(q);
    if (q.length < 2) return setResults([]); //cuz we don't do searches for a/b like single letters
    const { data } = await client.get("/movies/search", { params: { q } });
    setResults(data.slice(0, 8));
  }

  function toggle(movie) {
    const exists = selected.find((m) => m.id === movie.id);
    if (exists) onChange(selected.filter((m) => m.id !== movie.id));
    else onChange([...selected, movie]);
  }

  return (
    <div>
      <input
        className="input"
        placeholder="Search for a movie..."
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {results.length > 0 && (
        <div className="card" style={{ marginTop: 8, padding: 8 }}>
          {results.map((m) => (
            <div
              key={m.id}
              onClick={() => toggle(m)}
              style={{
                padding: "8px 10px",
                cursor: "pointer",
                borderRadius: 8,
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "var(--card-raised)")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              {m.title} {selected.find((s) => s.id === m.id) ? "✓" : ""}
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        {selected.map((m) => (
          <span key={m.id} className="pill">
            {m.title}
          </span>
        ))}
      </div>
    </div>
  );
}
