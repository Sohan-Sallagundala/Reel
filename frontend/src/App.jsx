import React from "react";
import { Routes, Route } from "react-router-dom";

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
    </>
  );
}