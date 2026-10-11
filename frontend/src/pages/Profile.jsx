import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";
import MovieRow from "../components/MovieRow.jsx";

export default function Profile() {
  const { id } = useParams();
  const { user: me, setUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [watched, setWatched] = useState([]);
  const [watchedError, setWatchedError] = useState(null);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [bioDraft, setBioDraft] = useState(null);
  const [socialsDraft, setSocialsDraft] = useState(null);
  const [usernameDraft, setUsernameDraft] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const isSelf = me?.id === id;

  function load() {
    client.get(`/users/${id}`).then((r) => setProfile(r.data));
    client
      .get(`/users/${id}/watched`)
      .then((r) => setWatched(r.data))
      .catch((err) =>
        setWatchedError(err.response?.data?.error || "unavailable"),
      );
  }

  useEffect(load, [id]);

  useEffect(() => {
    if (!isSelf) return;
    client
      .get("/users/me/follow-requests")
      .then((r) => setIncomingRequests(r.data));
  }, [isSelf, id]);

  async function sendRequest() {
    if (!me) return;
    setProfile((p) => ({ ...p, requestPending: true }));
    await client.post(`/users/${id}/follow-request`);
  }

  async function unfollow() {
    await client.delete(`/users/${id}/follow`);
    load();
  }

  async function respond(requestId, accept) {
    await client.post(`/users/follow-requests/${requestId}/respond`, {
      accept,
    });
    setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
  }

  async function saveProfile() {
    setSaveError(null);
    try {
      const { data } = await client.put("/users/me", {
        bio: bioDraft ?? profile.bio,
        socials: socialsDraft ?? profile.socials,
        username: usernameDraft ?? undefined,
      });
      setProfile(data);
      setUser(data);
      setBioDraft(null);
      setSocialsDraft(null);
      setUsernameDraft(null);
    } catch (err) {
      setSaveError(err.response?.data?.error || "could not save");
    }
  }

  if (!profile)
    return <div className="container page-container">Loading...</div>;

  return (
    <div className="container page-container">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1>{profile.name}</h1>
          <span className="text-muted" style={{ fontSize: 13 }}>
            @{profile.username}
          </span>
        </div>
        {!isSelf && (
          <>
            {!me ? (
              <Link to="/login" className="btn btn-primary">
                Sign in to follow
              </Link>
            ) : profile.isFollowing ? (
              <button className="btn" onClick={unfollow}>
                Following
              </button>
            ) : profile.requestPending ? (
              <span className="pill">Requested</span>
            ) : (
              <button className="btn btn-primary" onClick={sendRequest}>
                Follow
              </button>
            )}
          </>
        )}
      </div>

      <div
        style={{ display: "flex", gap: 16, margin: "10px 0", flexWrap: "wrap" }}
      >
        <Link to={`/profile/${id}/followers`} className="text-muted">
          {profile.followerCount} followers
        </Link>
        <Link to={`/profile/${id}/following`} className="text-muted">
          {profile.followingCount} following
        </Link>
      </div>

      {isSelf && incomingRequests.length > 0 && (
        <div
          className="card"
          style={{ marginTop: 16, padding: 16, maxWidth: 480 }}
        >
          <h3 style={{ fontSize: 14, marginBottom: 10 }}>Follow requests</h3>
          {incomingRequests.map((r) => (
            <div
              key={r.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 8,
              }}
            >
              <span>
                {r.from.name}{" "}
                <span className="text-muted">@{r.from.username}</span>
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn" onClick={() => respond(r.id, true)}>
                  Accept
                </button>
                <button className="btn" onClick={() => respond(r.id, false)}>
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isSelf ? (
        <div
          className="card"
          style={{ marginTop: 16, padding: 16, maxWidth: 480 }}
        >
          <input
            className="input"
            placeholder="Username"
            value={usernameDraft ?? profile.username}
            onChange={(e) => setUsernameDraft(e.target.value)}
          />
          <textarea
            className="input"
            rows={2}
            style={{ marginTop: 8 }}
            placeholder="Bio"
            value={bioDraft ?? profile.bio ?? ""}
            onChange={(e) => setBioDraft(e.target.value)}
          />
          <input
            className="input"
            style={{ marginTop: 8 }}
            placeholder="Website"
            value={(socialsDraft ?? profile.socials)?.website || ""}
            onChange={(e) =>
              setSocialsDraft({
                ...(socialsDraft ?? profile.socials),
                website: e.target.value,
              })
            }
          />
          <input
            className="input"
            style={{ marginTop: 8 }}
            placeholder="Instagram"
            value={(socialsDraft ?? profile.socials)?.instagram || ""}
            onChange={(e) =>
              setSocialsDraft({
                ...(socialsDraft ?? profile.socials),
                instagram: e.target.value,
              })
            }
          />
          <input
            className="input"
            style={{ marginTop: 8 }}
            placeholder="Twitter/X"
            value={(socialsDraft ?? profile.socials)?.twitter || ""}
            onChange={(e) =>
              setSocialsDraft({
                ...(socialsDraft ?? profile.socials),
                twitter: e.target.value,
              })
            }
          />
          <input
            className="input"
            style={{ marginTop: 8 }}
            placeholder="Letterboxd"
            value={(socialsDraft ?? profile.socials)?.letterboxd || ""}
            onChange={(e) =>
              setSocialsDraft({
                ...(socialsDraft ?? profile.socials),
                letterboxd: e.target.value,
              })
            }
          />
          {saveError && (
            <p style={{ color: "var(--pink)", marginTop: 8 }}>{saveError}</p>
          )}
          <button
            className="btn btn-primary"
            style={{ marginTop: 10 }}
            onClick={saveProfile}
          >
            Save
          </button>
        </div>
      ) : (
        <>
          {profile.bio && <p style={{ maxWidth: 480 }}>{profile.bio}</p>}
          <div
            style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap" }}
          >
            {profile.socials?.instagram && (
              <span className="pill">IG: {profile.socials.instagram}</span>
            )}
            {profile.socials?.letterboxd && (
              <span className="pill">
                Letterboxd: {profile.socials.letterboxd}
              </span>
            )}
          </div>
        </>
      )}

      <div style={{ marginTop: 36 }}>
        {watchedError ? (
          <p className="text-muted">{watchedError}</p>
        ) : (
          <MovieRow title="Watched" movies={watched} />
        )}
      </div>
    </div>
  );
}
