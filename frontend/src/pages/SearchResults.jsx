import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import client from "../api/client";
import MovieCard from "../components/MovieCard.jsx";
import PersonCard from "../components/PersonCard.jsx";

export default function SearchResults() {
  const [params] = useSearchParams();
  const q = params.get("q") || "";

  const [results, setResults] = useState([]);
  const [people, setPeople] = useState([]);
  const [history, setHistory] = useState([]);

  const [loading, setLoading] = useState(true);
  const [clearingHistory, setClearingHistory] = useState(false);

  useEffect(() => {
    setLoading(true);

    Promise.all([
      client.get("/movies/search", {
        params: { q },
      }),

      client.get("/users/search", {
        params: { q },
      }),
    ])
      .then(([movies, users]) => {
        setResults(movies.data);
        setPeople(users.data);
      })
      .catch(() => {
        setResults([]);
        setPeople([]);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [q]);

  useEffect(() => {
    loadSearchHistory();
  }, []);

  async function loadSearchHistory() {
    try {
      const response = await client.get(
        "/movies/search-history"
      );

      setHistory(response.data);
    } catch {
      setHistory([]);
    }
  }

  async function clearSearchHistory() {
    if (history.length === 0) {
      return;
    }

    const confirmed = window.confirm(
      "Clear all your search history?"
    );

    if (!confirmed) {
      return;
    }

    setClearingHistory(true);

    try {
      await client.delete(
        "/movies/search-history"
      );

      setHistory([]);
    } catch (error) {
      console.error(
        "Failed to clear search history:",
        error
      );

      alert(
        "Could not clear search history. Please try again."
      );
    } finally {
      setClearingHistory(false);
    }
  }

  return (
    <div className="container page-container">

      <h1 style={{ marginBottom: 8 }}>
        Results for "{q}"
      </h1>

      <p
        className="text-muted"
        style={{ marginBottom: 28 }}
      >
        {loading
          ? "Searching..."
          : `${results.length} movies, ${people.length} people found`}
      </p>


      
      {people.length > 0 && (
        <div style={{ marginBottom: 36 }}>
          <h3
            style={{
              fontSize: 14,
              marginBottom: 12,
            }}
          >
            People
          </h3>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              maxWidth: 420,
            }}
          >
            {people.map((person) => (
              <PersonCard
                key={person.id}
                person={person}
              />
            ))}
          </div>
        </div>
      )}


      <h3
        style={{
          fontSize: 14,
          marginBottom: 12,
        }}
      >
        Movies
      </h3>

      <div className="movie-grid">
        {results.map((movie) => (
          <MovieCard
            key={movie.id}
            movie={movie}
          />
        ))}
      </div>


      
      {!loading &&
        results.length === 0 &&
        people.length === 0 && (
          <p className="text-muted">
            Nothing matched that search.
          </p>
        )}


   
      {history.length > 0 && (
        <div
          style={{
            marginTop: 48,
            paddingBottom: 30,
          }}
        >

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              marginBottom: 12,
              flexWrap: "wrap",
            }}
          >

            <h3
              style={{
                fontSize: 14,
                margin: 0,
              }}
            >
              Recent searches
            </h3>

            <button
              type="button"
              className="btn"
              onClick={clearSearchHistory}
              disabled={clearingHistory}
              style={{
                fontSize: 12,
                padding: "7px 12px",
              }}
            >
              {clearingHistory
                ? "Clearing..."
                : "Clear search history"}
            </button>

          </div>


          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >

            {history.map((item, index) => (
              <Link
                key={`${item.query}-${index}`}
                to={`/search?q=${encodeURIComponent(
                  item.query
                )}`}
                className="pill"
              >
                {item.query}
              </Link>
            ))}

          </div>

        </div>
      )}

    </div>
  );
}