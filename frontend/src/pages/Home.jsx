import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";
import MovieRow from "../components/MovieRow.jsx";
import MoodPicker from "../components/MoodPicker.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const LOADING_LINES = [
  "Lisan al-Gaib is opening a portal to THE PARADISE...",
  "Loki is holding the timeline hostage. Please wait...",
  "The algorithm is cooking. Please do not disturb...",
  "Wait, Nolan just broke another imax camera...",
  "Searching for your next personality...",
  "Loading cinema. Touch grass meanwhile.",
  "Tyler Durden is making a soap. Please wait...",
  "Restoring the synderverse...",
  "Random loading line...",
  "The algorithm is cooking. Please do not disturb.",
  "Calculating total number of spiderman reboots...",
  "opening a warmhole to a parallel universe...",
  "Making a russian movie on a $2 budget...",
];

const FRAME_COUNT = 4;
const HOLES_PER_FRAME = 4;

function FilmFrame({ index }) {
  return (
    <div className="film-frame">
      <div className="film-rail">
        {Array.from({ length: HOLES_PER_FRAME }).map((_, i) => (
          <div key={i} className="film-hole"></div>
        ))}
      </div>

      <div className={`film-picture film-picture-${index % 4}`}></div>

      <div className="film-rail">
        {Array.from({ length: HOLES_PER_FRAME }).map((_, i) => (
          <div key={i} className="film-hole"></div>
        ))}
      </div>
    </div>
  );
}

function LoadingScreen() {
  const [line, setLine] = useState(LOADING_LINES[0]);

  useEffect(() => {
    const interval = setInterval(() => {
      setLine(
        LOADING_LINES[
          Math.floor(Math.random() * LOADING_LINES.length)
        ]
      );
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="cinephile-loading">
      <div className="film-strip-wrap">
        <div className="film-track">
          {Array.from({ length: FRAME_COUNT * 2 }).map((_, i) => (
            <FilmFrame key={i} index={i % FRAME_COUNT} />
          ))}
        </div>
      </div>

      <div className="loading-content">
        <div className="loading-title">
          REEL<span>.</span>
        </div>

        <div className="loading-line" key={line}>
          {line}
        </div>

        <div className="loading-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [pick, setPick] = useState(null);
  const [forYou, setForYou] = useState([]);
  const [tasteSection, setTasteSection] = useState({
    title: "",
    movies: [],
  });
  const [myLists, setMyLists] = useState([]);
  const [classics, setClassics] = useState([]);

  useEffect(() => {
    setLoading(true);

    const requests = [
      client
        .get("/movies/top-rated", {
          params: {
            limit: 10,
            minRatings: 100,
          },
        })
        .then((r) => setClassics(r.data))
        .catch(() => {}),
    ];

    if (user) {
      requests.push(
        client
          .get("/recommendations/movie-of-the-day")
          .then((r) => setPick(r.data))
          .catch(() => {}),

        client
          .get("/recommendations/personalized", {
            params: { limit: 20 },
          })
          .then((r) =>
            setTasteSection({
              title:
                r.data.title ||
                "Picked for your taste",
              movies:
                r.data.movies || [],
            })
          )
          .catch(() => {}),

        client
          .get("/recommendations/for-you")
          .then((r) => setForYou(r.data))
          .catch(() => {}),

        client
          .get("/watchlists/mine")
          .then((r) => setMyLists(r.data))
          .catch(() => {})
      );
    }

    Promise.allSettled(requests).finally(() => {
      setLoading(false);
    });
  }, [user]);

  const requireLogin = () => {
    if (!user) {
      alert("Sign in to use these features.");
      return false;
    }

    return true;
  };

  if (loading) {
    return <LoadingScreen />;
  }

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

            const r = await client.post(
              "/recommendations/random"
            );

            if (r.data?.id) {
              window.location.href =
                `/movies/${r.data.id}`;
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