import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";
import MoviePicker from "../components/MoviePicker.jsx";
import MovieRow from "../components/MovieRow.jsx";

export default function WatchlistDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [recs, setRecs] = useState([]);
  const [addMovies, setAddMovies] = useState([]);
  const [collaboratorId, setCollaboratorId] = useState("");

  function load() {
    client
      .get(`/watchlists/${id}`)
      .then((r) => setList(r.data))
      .catch((err) => setError(err.response?.data?.error || "unavailable"));
  }

  useEffect(load, [id]);

  useEffect(() => {
    client
      .get(`/recommendations/watchlist/${id}`)
      .then((r) => setRecs(r.data))
      .catch(() => {});
  }, [id]);

  const userId = user?.id || user?._id;
  const isOwner = list && user && String(list.owner) === String(userId);
  const isCollaborator =
    list &&
    user &&
    list.collaborators?.some((collabId) => String(collabId) === String(userId));
  const canEdit = isOwner || isCollaborator; // Both owner and collaborator can modify movies

  async function addSelected() {
    await Promise.all(
      addMovies.map((m) =>
        client.post(`/watchlists/${id}/movies`, { movieId: m.id }),
      ),
    );
    setAddMovies([]);
    load();
  }

  async function removeMovie(movieId) {
    await client.delete(`/watchlists/${id}/movies/${movieId}`);
    load();
  }

  async function deleteList() {
    if (window.confirm("Are you sure you want to delete this watchlist?")) {
      try {
        await client.delete(`/watchlists/${id}`);
        navigate("/watchlists"); // Redirect to all lists page after deletion
      } catch (err) {
        alert(err.response?.data?.error || "Failed to delete watchlist");
      }
    }
  }

  async function inviteCollaborator() {
    if (!collaboratorId.trim()) return;
    await client.post(`/watchlists/${id}/collaborators`, {
      username: collaboratorId.trim(),
    });
    setCollaboratorId("");
  }

  if (error)
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        {error}
      </div>
    );
  if (!list)
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        Loading...
      </div>
    );

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 60 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <h1>{list.name}</h1>
          <p className="text-muted">{list.visibility} watchlist</p>
        </div>

        {isOwner && (
          <button
            className="btn"
            style={{ backgroundColor: "#dc3545", color: "#fff" }}
            onClick={deleteList}
          >
            Delete Watchlist
          </button>
        )}
      </div>

      <div className="movie-grid" style={{ marginTop: 24 }}>
        {list.movies.map((m) => (
          <div key={m.id} className="card" style={{ padding: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 8 }}>
              {m.title}
            </div>

            {canEdit && (
              <button
                className="btn"
                style={{ fontSize: 11, padding: "4px 10px" }}
                onClick={() => removeMovie(m.id)}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        {list.movies.length === 0 && (
          <p className="text-muted">No movies yet.</p>
        )}
      </div>

      {canEdit && (
        <div style={{ marginTop: 32 }}>
          <h3 style={{ fontSize: 14, marginBottom: 10 }}>Add movies</h3>
          <MoviePicker selected={addMovies} onChange={setAddMovies} />
          {addMovies.length > 0 && (
            <button
              className="btn btn-primary"
              style={{ marginTop: 10 }}
              onClick={addSelected}
            >
              Add to list
            </button>
          )}
        </div>
      )}

      {isOwner && (
        <div style={{ marginTop: 28 }}>
          <h3 style={{ fontSize: 14, marginBottom: 10 }}>
            Invite a collaborator
          </h3>
          <div style={{ display: "flex", gap: 8, maxWidth: 400 }}>
            <input
              className="input"
              placeholder="Username"
              value={collaboratorId}
              onChange={(e) => setCollaboratorId(e.target.value)}
            />
            <button className="btn" onClick={inviteCollaborator}>
              Invite
            </button>
          </div>
        </div>
      )}

      <div style={{ marginTop: 36 }}>
        <MovieRow title="Matches this list's taste" movies={recs} />
      </div>
    </div>
  );
}
