import React, { useEffect, useState } from "react";
import client from "../api/client";
import MovieCard from "../components/MovieCard.jsx";

const ACTIVE_STYLE = { background: "var(--purple)", borderColor: "var(--purple)" };

export default function Explore() {
  const [genres, setGenres] = useState([]);
  const [activeGenre, setActiveGenre] = useState(null);
  const [sort, setSort] = useState("top");
  const [movies, setMovies] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client.get("/movies/genres").then((r) => setGenres(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    client
      .get("/movies/browse", { params: { genre: activeGenre, sort, page } })
      .then((r) => setMovies(r.data))
      .finally(() => setLoading(false));
  }, [activeGenre, sort, page]);

  function changeGenre(g) {
    setActiveGenre(g);
    setPage(1);
  }

  function changeSort(s) {
    setSort(s);
    setPage(1);
  }

  return (
    <div className="container page-container">
      <h1 style={{ marginBottom: 20 }}>Explore</h1>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <button className="btn" onClick={() => changeSort("top")} style={sort === "top" ? ACTIVE_STYLE : {}}>
          Top rated
        </button>
        <button className="btn" onClick={() => changeSort("most")} style={sort === "most" ? ACTIVE_STYLE : {}}>
          Most popular
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 28 }}>
        <button className="btn" onClick={() => changeGenre(null)} style={!activeGenre ? ACTIVE_STYLE : {}}>
          All genres
        </button>
        {genres.map((g) => (
          <button key={g} className="btn" onClick={() => changeGenre(g)} style={activeGenre === g ? ACTIVE_STYLE : {}}>
            {g}
          </button>
        ))}
      </div>

      <div className="movie-grid">
        {movies.map((m) => (
          <MovieCard key={m.id} movie={m} />
        ))}
      </div>

      {!loading && movies.length === 0 && <p className="text-muted">No movies match these filters.</p>}

      <div style={{ display: "flex", gap: 10, marginTop: 28, justifyContent: "center" }}>
        <button className="btn" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
          Previous
        </button>
        <button className="btn" disabled={movies.length === 0} onClick={() => setPage((p) => p + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
