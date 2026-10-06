import React, { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";
import MovieRow from "../components/MovieRow.jsx";
import RatingStars from "../components/RatingStars.jsx";
import TrailerPlayer from "../components/TrailerPlayer.jsx";

const getPosterUrl = (path) =>
  !path
    ? null
    : path.startsWith("http")
      ? path
      : path.startsWith("/")
        ? `https://image.tmdb.org/t/p/w500${path}`
        : path;

const formatDate = (date) => {
  if (!date) return null;

  const d = new Date(date);

  return Number.isNaN(d.getTime())
    ? date
    : d.toLocaleDateString("en-IN", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
};

export default function MovieDetail() {
  const { id } = useParams();
  const { user } = useAuth();

  const [data, setData] = useState({
    movie: null,
    similar: [],
    reviews: [],
    providers: null,
    poster: null,
  });

  const [reviewText, setReviewText] = useState("");
  const [similarLoading, setSimilarLoading] = useState(true);

  const load = useCallback(() => {
    let retryTimer;
    let cancelled = false;

    client
      .get(`/movies/${id}`)
      .then((r) => {
        if (cancelled) return;

        const movie = r.data;
        const mainPoster = getPosterUrl(movie?.posterPath);

        if (mainPoster) {
          setData((d) => ({
            ...d,
            movie,
            poster: mainPoster,
          }));
        } else {
          client
            .get(`/movies/${id}/omdb`)
            .then((omdb) => {
              if (cancelled) return;

              setData((d) => ({
                ...d,
                movie,
                poster: getPosterUrl(omdb.data?.poster),
              }));
            })
            .catch(() => {
              if (cancelled) return;

              setData((d) => ({
                ...d,
                movie,
                poster: null,
              }));
            });
        }
      })
      .catch(() => {
        if (cancelled) return;

        setData((d) => ({
          ...d,
          movie: null,
        }));
      });

    setSimilarLoading(true);

    const fetchSimilar = async () => {
      if (cancelled) return;

      try {
        const r = await client.get(`/movies/${id}/similar`, {
          params: { limit: 3 },
        });

        if (cancelled) return;

        const movies = Array.isArray(r.data)
          ? r.data.slice(0, 3)
          : [];

        if (movies.length === 0) {
          retryTimer = setTimeout(fetchSimilar, 3000);
          return;
        }

        setData((d) => ({
          ...d,
          similar: movies,
        }));

        setSimilarLoading(false);
      } catch (err) {
        if (cancelled) return;

        retryTimer = setTimeout(fetchSimilar, 3000);
      }
    };

    fetchSimilar();

    client
      .get(`/movies/${id}/reviews`)
      .then((r) => {
        if (cancelled) return;

        setData((d) => ({
          ...d,
          reviews: Array.isArray(r.data) ? r.data : [],
        }));
      })
      .catch(() => {
        if (cancelled) return;

        setData((d) => ({
          ...d,
          reviews: [],
        }));
      });

    client
      .get(`/movies/${id}/watch-providers?region=IN`)
      .then((r) => {
        if (cancelled) return;

        setData((d) => ({
          ...d,
          providers: r.data,
        }));
      })
      .catch(() => {
        if (cancelled) return;

        setData((d) => ({
          ...d,
          providers: null,
        }));
      });

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, [id]);

  useEffect(() => {
    const cleanup = load();

    return () => {
      if (typeof cleanup === "function") {
        cleanup();
      }
    };
  }, [id, load]);

  const apiCall = async (endpoint, body) => {
    if (!user) return;

    try {
      await client.post(endpoint, body);
      load();
    } catch (err) {
      console.error(err);
    }
  };

  const submitReview = async () => {
    if (!user || !reviewText.trim()) return;

    await apiCall(`/movies/${id}/reviews`, {
      text: reviewText,
      rating: movie?.myRating,
    });

    setReviewText("");
  };

  const {
    movie,
    similar,
    reviews,
    providers,
    poster,
  } = data;

  if (!movie) {
    return (
      <div className="container page-container">
        Loading...
      </div>
    );
  }

  return (
    <div
      className="container page-container"
      style={{ maxWidth: 900 }}
    >
      <div
        style={{
          display: "flex",
          gap: 20,
          alignItems: "flex-start",
          flexWrap: "wrap",
        }}
      >
        {poster ? (
          <img
            src={poster}
            alt={movie.title}
            onError={(e) =>
              (e.currentTarget.style.display = "none")
            }
            style={{
              width: 180,
              height: 270,
              objectFit: "cover",
              borderRadius: 12,
            }}
          />
        ) : (
          <div
            style={{
              width: 180,
              height: 270,
              borderRadius: 12,
              background: "var(--card-raised)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--muted)",
              fontSize: 13,
              textAlign: "center",
              padding: 10,
            }}
          >
            Poster unavailable
          </div>
        )}

        <div style={{ flex: 1, minWidth: 250 }}>
          <h1>{movie.title}</h1>

          {movie.tagline && (
            <p
              className="text-muted"
              style={{
                fontStyle: "italic",
                marginTop: 8,
              }}
            >
              {movie.tagline}
            </p>
          )}

          <div
            style={{
              display: "flex",
              gap: 16,
              flexWrap: "wrap",
              marginTop: 14,
            }}
          >
            {movie.voteAverage != null && (
              <div className="text-muted">
                TMDB: <strong>{movie.voteAverage}</strong>/10
              </div>
            )}

            {movie.imdbRating != null && (
              <div className="text-muted">
                IMDb: <strong>{movie.imdbRating}</strong>/10
              </div>
            )}

            {movie.imdbVotes && (
              <div className="text-muted">
                {movie.imdbVotes} IMDb votes
              </div>
            )}
          </div>
        </div>
      </div>

      {movie.genres?.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            margin: "18px 0",
          }}
        >
          {movie.genres.map((g) => (
            <span key={g} className="pill">
              {g}
            </span>
          ))}
        </div>
      )}

      {movie.overview && (
        <div>
          <h3 style={{ fontSize: 16 }}>Overview</h3>

          <p
            style={{
              maxWidth: 700,
              lineHeight: 1.6,
            }}
          >
            {movie.overview}
          </p>
        </div>
      )}

      <div
        className="card"
        style={{
          marginTop: 18,
          padding: 18,
        }}
      >
        <h3
          style={{
            fontSize: 16,
            marginBottom: 12,
          }}
        >
          Movie information
        </h3>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 12,
            fontSize: 13,
          }}
        >
          <InfoItem
            label="Director"
            value={movie.director}
          />

          <InfoItem
            label="Runtime"
            value={
              movie.runtime != null
                ? `${movie.runtime} minutes`
                : null
            }
          />

          <InfoItem
            label="Release date"
            value={formatDate(movie.releaseDate)}
          />

          <InfoItem
            label="Country"
            value={movie.countries?.join(", ")}
          />

          <InfoItem
            label="Language"
            value={movie.languages?.join(", ")}
          />
        </div>
      </div>

      {movie.cast?.length > 0 && (
        <div
          className="card"
          style={{
            marginTop: 18,
            padding: 18,
          }}
        >
          <h3
            style={{
              fontSize: 16,
              marginBottom: 12,
            }}
          >
            Cast
          </h3>

          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            {movie.cast.map((person) => (
              <span key={person} className="pill">
                {person}
              </span>
            ))}
          </div>
        </div>
      )}

      <div
        className="card"
        style={{
          marginTop: 24,
          padding: 18,
        }}
      >
        {user ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 20,
              flexWrap: "wrap",
            }}
          >
            <div>
              <div
                className="text-muted"
                style={{
                  fontSize: 12,
                  marginBottom: 6,
                }}
              >
                Your rating
              </div>

              <RatingStars
                value={movie.myRating || 0}
                onChange={(v) =>
                  apiCall(`/movies/${id}/rating`, {
                    value: v,
                  })
                }
              />
            </div>

            <button
              className="btn"
              onClick={() =>
                apiCall(`/movies/${id}/watched`)
              }
            >
              {movie.watched
                ? "✓ Watched"
                : "Mark as watched"}
            </button>

            <button
              className="btn"
              onClick={() =>
                apiCall(`/movies/${id}/rewatch`)
              }
            >
              Rewatched ({movie.myRewatchCount || 0})
            </button>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <span
              className="text-muted"
              style={{ fontSize: 13 }}
            >
              Sign in to rate, mark as watched, or track rewatches.
            </span>

            <Link
              to="/login"
              className="btn btn-primary"
            >
              Sign in
            </Link>
          </div>
        )}

        {movie.rewatch?.watcherCount > 0 && (
          <div
            className="text-muted"
            style={{
              marginTop: 12,
              fontSize: 13,
            }}
          >
            {movie.rewatch.watcherCount} people rewatched it a
            median of {movie.rewatch.medianRewatches} time(s)
          </div>
        )}

        {movie.communityAvgRating != null && (
          <div
            className="text-muted"
            style={{
              marginTop: 6,
              fontSize: 13,
            }}
          >
            Reel community: {movie.communityAvgRating}★ (
            {movie.communityNumRatings || 0} ratings)
          </div>
        )}

        {movie.avgRating != null && (
          <div
            className="text-muted"
            style={{
              marginTop: 6,
              fontSize: 13,
            }}
          >
            Reel average: {movie.avgRating}★{" "}
            {movie.numRatings != null &&
              `(${movie.numRatings} ratings)`}
          </div>
        )}
      </div>

      {providers?.providers?.length > 0 && (
        <div
          className="card"
          style={{
            marginTop: 18,
            padding: 16,
          }}
        >
          <h3
            style={{
              fontSize: 14,
              marginBottom: 10,
            }}
          >
            Where to watch in {providers.region}
          </h3>

          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            {providers.providers.map((p) => (
              <span className="pill" key={p.id}>
                {p.name}
              </span>
            ))}
          </div>

          {providers.link && (
            <a
              className="text-muted"
              href={providers.link}
              target="_blank"
              rel="noreferrer"
              style={{
                display: "inline-block",
                marginTop: 10,
              }}
            >
              View availability
            </a>
          )}
        </div>
      )}

      <TrailerPlayer movieId={id} />

      <div
        className="card"
        style={{
          marginTop: 24,
          padding: 18,
        }}
      >
        <h2
          style={{
            fontSize: 18,
            marginBottom: 6,
          }}
        >
          Top 3 recommendations
        </h2>

        <p
          className="text-muted"
          style={{
            fontSize: 13,
            marginBottom: 14,
          }}
        >
          From the recommendation engine, based on this film.
        </p>

        {similarLoading ? (
          <div className="similar-loading">
            <div className="similar-spinner"></div>
            <span>Finding your next watch...</span>
          </div>
        ) : similar.length > 0 ? (
          <MovieRow
            title="Similar films"
            movies={similar}
          />
        ) : (
          <p
            className="text-muted"
            style={{ fontSize: 13 }}
          >
            No recommendations available.
          </p>
        )}
      </div>

      <div style={{ marginTop: 28 }}>
        <h3
          style={{
            fontSize: 14,
            marginBottom: 10,
          }}
        >
          Write a review
        </h3>

        {user ? (
          <>
            <textarea
              className="input"
              rows={3}
              value={reviewText}
              onChange={(e) =>
                setReviewText(e.target.value)
              }
              placeholder="What did you think?"
            />

            <button
              className="btn btn-primary"
              style={{ marginTop: 10 }}
              onClick={submitReview}
            >
              Post review
            </button>
          </>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <span
              className="text-muted"
              style={{ fontSize: 13 }}
            >
              Sign in to write a review.
            </span>

            <Link
              to="/login"
              className="btn btn-primary"
            >
              Sign in
            </Link>
          </div>
        )}

        {reviews.map((r) => (
          <div
            key={r.id}
            className="card"
            style={{
              marginTop: 14,
              padding: 14,
            }}
          >
            <div
              style={{
                fontWeight: 500,
                fontSize: 13,
              }}
            >
              {r.user?.name || "User"}
            </div>

            {r.rating != null && (
              <div
                className="text-muted"
                style={{ fontSize: 12 }}
              >
                {r.rating}★
              </div>
            )}

            <p
              style={{
                marginTop: 6,
                fontSize: 13,
              }}
            >
              {r.text}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function InfoItem({ label, value }) {
  if (!value) return null;

  return (
    <div>
      <span className="text-muted">{label}</span>
      <br />
      <strong>{value}</strong>
    </div>
  );
}