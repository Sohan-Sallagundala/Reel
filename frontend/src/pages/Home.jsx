import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";
import MovieRow from "../components/MovieRow.jsx";
import MoodPicker from "../components/MoodPicker.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function Home() {
  const { user } = useAuth();

  const [pick, setPick] = useState(null);
  const [forYou, setForYou] = useState([]);
  const [tasteSection, setTasteSection] = useState({
    title: "",
    movies: [],
  });
  const [myLists, setMyLists] = useState([]);
  const [classics, setClassics] = useState([]);

  useEffect(() => {
    client
      .get("/movies/top-rated", {
        params: {
          limit: 10,
          minRatings: 100,
        },
      })
      .then((r) => setClassics(r.data))
      .catch(() => {});

    if (!user) return;

    client
      .get("/recommendations/movie-of-the-day")
      .then((r) => setPick(r.data))
      .catch(() => {});

    client
      .get("/recommendations/personalized", {
        params: { limit: 20 },
      })
      .then((r) =>
        setTasteSection({
          title: r.data.title || "Picked for your taste",
          movies: r.data.movies || [],
        })
      )
      .catch(() => {});

    client
      .get("/recommendations/for-you")
      .then((r) => setForYou(r.data))
      .catch(() => {});

    client
      .get("/watchlists/mine")
      .then((r) => setMyLists(r.data))
      .catch(() => {});
  }, [user]);

  const requireLogin = () => {
    if (!user) {
      alert("Sign in to use these features.");
      return false;
    }

    return true;
  };

  return (
    <div className="container page-container">
      {pick && (
        <Link
          to={`/movies/${pick.id}`}
          className="card"
          style={{
            display: "block",
            marginBottom: 40,
            background:
              "linear-gradient(135deg, rgba(139,92,246,0.25), rgba(255,43,214,0.15))",
            padding: "clamp(18px, 5vw, 32px)",
          }}
        >
          <div className="pill" style={{ marginBottom: 12 }}>
            Your pick for today
          </div>

          <h1 style={{ fontSize: "clamp(20px, 5vw, 28px)" }}>
            {pick.title}
          </h1>

          <p
            className="text-muted"
            style={{ maxWidth: 600, marginTop: 8 }}
          >
            {pick.overview}
          </p>
        </Link>
      )}

      <div
        style={{
          display: "flex",
          gap: 10,
          marginBottom: 20,
          flexWrap: "wrap",
        }}
      >
        <button
          className="btn"
          onClick={async () => {
            if (!requireLogin()) return;

            const r = await client.post("/recommendations/random");

            if (r.data?.id) {
              window.location.href = `/movies/${r.data.id}`;
            }
          }}
        >
          Random recommendation
        </button>
      </div>

      <div
        onClickCapture={(e) => {
          if (!user) {
            e.preventDefault();
            e.stopPropagation();
            alert("Sign in to use these features.");
          }
        }}
      >
        <MoodPicker />
      </div>

      {user && (
        <>
          <MovieRow
            title={tasteSection.title}
            movies={tasteSection.movies}
          />

          <MovieRow
            title="Recommended for you"
            movies={forYou}
          />
        </>
      )}

      <MovieRow
        title="Classics & all-time favorites"
        movies={classics}
      />

      {user && myLists.length > 0 && (
        <div style={{ marginBottom: 36 }}>
          <h2 style={{ marginBottom: 16, fontSize: 18 }}>
            Your watchlists
          </h2>

          <div
            style={{
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            {myLists.map((l) => (
              <Link
                key={l._id}
                to={`/watchlists/${l._id}`}
                className="card"
                style={{ padding: 16 }}
              >
                {l.name}{" "}
                <span className="text-muted">
                  ({l.movieIds.length})
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}