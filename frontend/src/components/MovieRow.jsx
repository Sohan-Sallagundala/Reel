import React from "react";
import MovieCard from "./MovieCard.jsx";

export default function MovieRow({ title, movies }) {
  if (!movies || !movies.length) return null;
  return (
    <div style={{ marginBottom: 36 }}>
      <h2 style={{ marginBottom: 16, fontSize: 18 }}>{title}</h2>
      <div
        style={{
          display: "flex",
          gap: 16,
          overflowX: "auto",
          paddingBottom: 8,
        }}
      >
        {movies.map((m) => (
          <MovieCard key={m.id} movie={m} />
        ))}
      </div>
    </div>
  );
}
