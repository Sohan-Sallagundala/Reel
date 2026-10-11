import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";

export default function Watchlists() {
  const [lists, setLists] = useState([]);
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState("private");

  function load() {
    client.get("/watchlists/mine").then((r) => setLists(r.data));
  }

  useEffect(load, []);

  async function create() {
    if (!name.trim()) return;
    await client.post("/watchlists", { name, visibility, movieIds: [] });
    setName("");
    load();
  }

  return (
    <div
      className="container"
      style={{ paddingTop: 32, paddingBottom: 60, maxWidth: 640 }}
    >
      <h1 style={{ marginBottom: 24 }}>Your watchlists</h1>

      <div
        className="card"
        style={{
          padding: 16,
          marginBottom: 28,
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <input
          className="input"
          placeholder="New watchlist name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select
          className="input"
          style={{ width: 160 }}
          value={visibility}
          onChange={(e) => setVisibility(e.target.value)}
        >
          <option value="private">Private</option>
          <option value="public">Public</option>
          <option value="followers">Followers only</option>
        </select>
        <button className="btn btn-primary" onClick={create}>
          Create
        </button>
      </div>

      {lists.map((l) => (
        <Link
          key={l._id}
          to={`/watchlists/${l._id}`}
          className="card"
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: 16,
            marginBottom: 10,
          }}
        >
          <span>{l.name}</span>
          <span className="text-muted">
            {l.visibility} · {l.movieIds.length} movies
          </span>
        </Link>
      ))}
    </div>
  );
}
