import React, { useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";

export default function PersonCard({ person }) {
  const [state, setState] = useState(
    person.isFollowing
      ? "following"
      : person.requestPending
        ? "requested"
        : "none",
  );

  async function sendRequest() {
    setState("requested");
    try {
      await client.post(`/users/${person.id}/follow-request`);
    } catch (err) {
      setState("none");
    }
  }

  return (
    <div
      className="card"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: 14,
      }}
    >
      <Link
        to={`/profile/${person.id}`}
        style={{ display: "flex", flexDirection: "column" }}
      >
        <span style={{ fontWeight: 500 }}>{person.name}</span>
        <span className="text-muted" style={{ fontSize: 12 }}>
          @{person.username}
        </span>
      </Link>

      {state === "following" ? (
        <span className="pill">Following</span>
      ) : state === "requested" ? (
        <span className="pill">Requested</span>
      ) : (
        <button className="btn" onClick={sendRequest}>
          Follow
        </button>
      )}
    </div>
  );
}
