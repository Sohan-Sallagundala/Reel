import React, { useEffect, useState } from "react";
import client from "../api/client";
import MovieCard from "../components/MovieCard.jsx";

const ACTIVE_STYLE = {
  background: "var(--purple)",
  borderColor: "var(--purple)",
};

const getPosterUrl = (path) => {
  if (!path) return null;

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  if (path.startsWith("/")) {
    return `https://image.tmdb.org/t/p/w500${path}`;
  }

  return path;
};

export default function Explore() {
  const [genres, setGenres] = useState([]);
  const [activeGenre, setActiveGenre] = useState(null);

  const [sort, setSort] = useState("most");

  const [movies, setMovies] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client
      .get("/movies/genres")
      .then((r) => setGenres(r.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadMovies() {
      setLoading(true);

      try {
        const r = await client.get("/movies/browse", {
          params: {
            genre: activeGenre,
            sort,
            page,
          },
        });

        if (cancelled) return;

        const baseMovies = Array.isArray(r.data) ? r.data : [];

        // First use TMDB posters.
        const moviesWithPosters = baseMovies.map((movie) => ({
          ...movie,
          posterPath: getPosterUrl(movie.posterPath),
        }));

        setMovies(moviesWithPosters);

        // Find movies that don't have a TMDB poster.
        const missingPosterMovies = moviesWithPosters.filter(
          (movie) => !movie.posterPath
        );

        if (missingPosterMovies.length === 0) {
          return;
        }

        // Ask OMDb only for movies missing a poster.
        const fallbackResults = await Promise.allSettled(
          missingPosterMovies.map(async (movie) => {
            try {
              const response = await client.get(
                `/movies/${movie.id}/omdb`
              );

              const omdbPoster = getPosterUrl(
                response.data?.poster
              );

              return {
                id: movie.id,
                posterPath: omdbPoster,
              };
            } catch {
              return {
                id: movie.id,
                posterPath: null,
              };
            }
          })
        );

        if (cancelled) return;

        const fallbackMap = new Map();

        fallbackResults.forEach((result) => {
          if (result.status === "fulfilled") {
            fallbackMap.set(
              result.value.id,
              result.value.posterPath
            );
          }
        });

        setMovies((currentMovies) =>
          currentMovies.map((movie) => {
            if (!movie.posterPath && fallbackMap.has(movie.id)) {
              return {
                ...movie,
                posterPath: fallbackMap.get(movie.id),
              };
            }

            return movie;
          })
        );
      } catch (err) {
        if (!cancelled) {
          setMovies([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadMovies();

    return () => {
      cancelled = true;
    };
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

      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <button
          className="btn"
          onClick={() => changeSort("most")}
          style={sort === "most" ? ACTIVE_STYLE : {}}
        >
          Most popular
        </button>

        <button
          className="btn"
          onClick={() => changeSort("top")}
          style={sort === "top" ? ACTIVE_STYLE : {}}
        >
          Top rated
        </button>
      </div>

      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 28,
        }}
      >
        <button
          className="btn"
          onClick={() => changeGenre(null)}
          style={!activeGenre ? ACTIVE_STYLE : {}}
        >
          All genres
        </button>

        {genres.map((g) => (
          <button
            key={g}
            className="btn"
            onClick={() => changeGenre(g)}
            style={activeGenre === g ? ACTIVE_STYLE : {}}
          >
            {g}
          </button>
        ))}
      </div>

      {loading && (
        <p className="text-muted">
          Loading movies...
        </p>
      )}

      <div className="movie-grid">
        {movies.map((m) => (
          <MovieCard
            key={m.id}
            movie={m}
          />
        ))}
      </div>

      {!loading && movies.length === 0 && (
        <p className="text-muted">
          No movies match these filters.
        </p>
      )}

      <div
        style={{
          display: "flex",
          gap: 10,
          marginTop: 28,
          justifyContent: "center",
        }}
      >
        <button
          className="btn"
          disabled={page === 1 || loading}
          onClick={() => setPage((p) => p - 1)}
        >
          Previous
        </button>

        <button
          className="btn"
          disabled={movies.length === 0 || loading}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}