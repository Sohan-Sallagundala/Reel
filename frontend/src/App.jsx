
import React from "react";
import { Routes, Route, Link } from "react-router-dom";

import Navbar from "./components/Navbar.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";

import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import Privacy from "./pages/Privacy.jsx";
import Onboarding from "./pages/Onboarding.jsx";
import Home from "./pages/Home.jsx";
import Explore from "./pages/Explore.jsx";
import MovieDetail from "./pages/MovieDetail.jsx";
import SearchResults from "./pages/SearchResults.jsx";
import Profile from "./pages/Profile.jsx";
import Watchlists from "./pages/Watchlists.jsx";
import WatchlistDetail from "./pages/WatchlistDetail.jsx";
import FollowersPage from "./pages/FollowersPage.jsx";

function Footer() {
  return (
    <footer
      style={{
        borderTop: "1px solid rgba(128, 128, 128, 0.18)",
        padding: "22px 5%",
        marginTop: "50px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px",
        color: "rgba(180, 180, 190, 0.7)",
        fontSize: "13px",
      }}
    >
      <span>
        © {new Date().getFullYear()} REEL. — An independent student project.
      </span>

      <Link
        to="/privacy"
        style={{
          color: "inherit",
          textDecoration: "none",
          transition: "color 0.2s ease",
        }}
      >
        Privacy Policy
      </Link>
    </footer>
  );
}

export default function App() {
  return (
    <>
      <Navbar />

      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/onboarding" element={<Onboarding />} />

        <Route path="/" element={<Home />} />

        <Route
          path="/watchlists"
          element={
            <ProtectedRoute>
              <Watchlists />
            </ProtectedRoute>
          }
        />

        <Route path="/explore" element={<Explore />} />
        <Route path="/movies/:id" element={<MovieDetail />} />
        <Route path="/search" element={<SearchResults />} />
        <Route path="/profile/:id" element={<Profile />} />
        <Route path="/profile/:id/:kind" element={<FollowersPage />} />
        <Route path="/watchlists/:id" element={<WatchlistDetail />} />
      </Routes>

      <Footer />
    </>
  );
}
