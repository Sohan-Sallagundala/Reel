import React, { useEffect, useState } from "react";
import client from "../api/client";

export default function TrailerPlayer({ movieId }) {
  const [trailer, setTrailer] = useState(null);

  useEffect(() => {
    client
      .get(`/movies/${movieId}/trailer`)
      .then((r) => setTrailer(r.data))
      .catch(() => {});
  }, [movieId]);

  if (!trailer?.key) return null;

  return (
    <div style={{ marginTop: 20, aspectRatio: "16/9", maxWidth: 700 }}>
      <iframe
        width="100%"
        height="100%"
        src={`https://www.youtube.com/embed/${trailer.key}`}
        title="Trailer"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        style={{ border: "none", borderRadius: 12 }}
      />
    </div>
  );
}
