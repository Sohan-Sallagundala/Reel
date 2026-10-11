import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import client from "../api/client";

export default function FollowersPage() {
  const { id, kind } = useParams();
  const [people, setPeople] = useState([]);

  useEffect(() => {
    client.get(`/users/${id}/${kind}`).then((r) => setPeople(r.data));
  }, [id, kind]);

  return (
    <div
      className="container"
      style={{ paddingTop: 32, paddingBottom: 60, maxWidth: 480 }}
    >
      <h1 style={{ textTransform: "capitalize", marginBottom: 20 }}>{kind}</h1>
      {people.map((p) => (
        <Link
          key={p.id}
          to={`/profile/${p.id}`}
          className="card"
          style={{ display: "block", padding: 14, marginBottom: 10 }}
        >
          {p.name}
        </Link>
      ))}
      {people.length === 0 && <p className="text-muted">Nobody here yet.</p>}
    </div>
  );
}
