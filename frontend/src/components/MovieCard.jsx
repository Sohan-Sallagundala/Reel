import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";

function getPosterUrl(path) {
  if (!path) return null;

  if (
    path.startsWith("http://") ||
    path.startsWith("https://")
  ) {
    return path;
  }

  if (path.startsWith("/")) {
    return `https://image.tmdb.org/t/p/w500${path}`;
  }

  return path;
}

export default function MovieCard({ movie }) {
  const initialPoster = getPosterUrl(movie?.posterPath);

  const [poster, setPoster] = useState(initialPoster);
  const [fallbackTried, setFallbackTried] = useState(false);

  useEffect(() => {
    setPoster(getPosterUrl(movie?.posterPath));
    setFallbackTried(false);
  }, [movie?.id, movie?.posterPath]);

  const tryOmdbFallback = async () => {
    if (fallbackTried) {
      setPoster(null);
      return;
    }

    setFallbackTried(true);

    try {
      const r = await client.get(`/movies/${movie.id}/omdb`);

      const omdbPoster = getPosterUrl(r.data?.poster);

      if (omdbPoster) {
        setPoster(omdbPoster);
      } else {
        setPoster(null);
      }
    } catch {
      setPoster(null);
    }
  };

  return (
    <Link
      to={`/movies/${movie.id}`}
      className="card movie-card"
      style={{
        padding: 12,
      }}
    >
      <div
        style={{
          background: "var(--card-raised)",
          borderRadius: 10,
          height: 220,
          marginBottom: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          color: "var(--muted)",
          fontSize: 12,
          textAlign: "center",
        }}
      >
        {poster ? (
          <img
            src={poster}
            alt={movie.title}
            onError={() => {
              tryOmdbFallback();
            }}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ) : (
          movie.title
        )}
      </div>

      <div
        style={{
          fontSize: 13,
          fontWeight: 500,
        }}
      >
        {movie.title}
      </div>

      {movie.similarity != null && (
        <div
          className="text-muted"
          style={{
            fontSize: 12,
            marginTop: 4,
          }}
        >
        </div>
      )}

      {movie.rating != null && (
        <div
          className="text-muted"
          style={{
            fontSize: 12,
            marginTop: 4,
          }}
        >
          {movie.rating}★
        </div>
      )}
    </Link>
  );
}