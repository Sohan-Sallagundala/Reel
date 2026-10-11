import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";
import MoviePicker from "../components/MoviePicker.jsx";

const GENRES = [
  "Action",
  "Comedy",
  "Drama",
  "Science Fiction",
  "Horror",
  "Romance",
  "Thriller",
  "Animation",
  "Documentary",
  "Fantasy",
];

export default function Onboarding() {
  const [genres, setGenres] = useState([]);
  const [directors, setDirectors] = useState("");
  const [movies, setMovies] = useState([]);
  const { setUser } = useAuth();
  const navigate = useNavigate();

  function toggleGenre(g) {
    setGenres((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g],
    );
  }

  async function handleSubmit() {
    const { data } = await client.post("/onboarding", {
      favoriteGenres: genres,
      favoriteDirectors: directors
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean),
      favoriteMovieIds: movies.map((m) => m.id),
    });
    setUser(data);
    navigate("/");
  }

  return (
    <div
      className="container"
      style={{ maxWidth: 640, paddingTop: 60, paddingBottom: 60 }}
    >
      <h1>Tell us what you like</h1>
      <p className="text-muted">
        This helps Reel recommend movies before you've rated anything.
      </p>

      <h3 style={{ marginTop: 32, marginBottom: 12 }}>Favorite genres</h3>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {GENRES.map((g) => (
          <button
            key={g}
            onClick={() => toggleGenre(g)}
            className="btn"
            style={
              genres.includes(g)
                ? { background: "var(--purple)", borderColor: "var(--purple)" }
                : {}
            }
          >
            {g}
          </button>
        ))}
      </div>

      <h3 style={{ marginTop: 32, marginBottom: 12 }}>Favorite directors</h3>
      <input
        className="input"
        placeholder="e.g. Christopher Nolan, Denis Villeneuve"
        value={directors}
        onChange={(e) => setDirectors(e.target.value)}
      />

      <h3 style={{ marginTop: 32, marginBottom: 12 }}>A few movies you love</h3>
      <MoviePicker selected={movies} onChange={setMovies} />

      <button
        className="btn btn-primary"
        style={{ marginTop: 32 }}
        onClick={handleSubmit}
      >
        Finish setup
      </button>
    </div>
  );
}
