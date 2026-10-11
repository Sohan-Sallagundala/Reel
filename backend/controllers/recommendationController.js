const User = require("../models/User");
const Rating = require("../models/Rating");
const WatchedEntry = require("../models/WatchedEntry");
const DailyPick = require("../models/DailyPick");
const recommenderClient = require("../utils/recommenderClient");
const { fetchMoviesByIds } = require("./movieController");
const { recommenderUserId } = require("../utils/recommenderUserId");

async function excludedMovieIds(userId) {
  const watched = await WatchedEntry.find({ user: userId }).select("movieId");
  return watched.map((w) => w.movieId);
}

async function forYou(req, res) {
  const user = await User.findById(req.userId);
  const highRatings = await Rating.find({
    user: req.userId,
    value: { $gte: 4 },
  }).limit(200);
  const exclude = await excludedMovieIds(req.userId);

  const favoriteMovieIds = [
    ...(user.favoriteMovieIds || []),
    ...highRatings.map((r) => r.movieId),
  ];

  try {
    const userKey = recommenderUserId(req.userId);
    const { data } = await recommenderClient.get(`/recommend/${userKey}`, {
      params: {
        exclude: exclude.join(","),
        limit: Number(req.query.limit || 20),
      },
    });
    if (data.cold_start) {
      const cold = await recommenderClient.post("/recommend/cold-start", {
        favoriteMovieIds,
        favoriteGenres: user.favoriteGenres || [],
        favoriteDirectors: user.favoriteDirectors || [],
        exclude,
        limit: Number(req.query.limit || 20),
      });
      const movies = await fetchMoviesByIds(
        cold.data.results.map((r) => r.movieId),
      );
      return res.json(movies);
    }
    const movies = await fetchMoviesByIds(data.results.map((r) => r.movieId));
    res.json(movies);
  } catch (err) {
    res.status(502).json({ error: "recommender unavailable" });
  }
}

async function personalized(req, res) {
  const limit = Number(req.query.limit || 20);
  const now = Date.now();
  const daysSince = (date) =>
    date ? Math.max((now - new Date(date).getTime()) / 86400000, 0) : 0;

  try {
    const user = await User.findById(req.userId);
    const [ratings, watched] = await Promise.all([
      Rating.find({ user: req.userId }).sort({ updatedAt: -1 }).limit(300),
      WatchedEntry.find({ user: req.userId })
        .sort({ watchedAt: -1 })
        .limit(200),
    ]);

    const ratingByMovie = new Map(ratings.map((r) => [r.movieId, r]));
    const signals = new Map();

    watched.slice(0, 30).forEach((w) => {
      const rating = ratingByMovie.get(w.movieId);
      signals.set(w.movieId, {
        movieId: w.movieId,
        kind: rating && rating.value >= 4 ? "liked" : "watched",
        rating: rating ? rating.value : null,
        daysAgo: daysSince(w.watchedAt || w.createdAt),
      });
    });

    ratings
      .filter((r) => r.value >= 4)
      .slice(0, 100)
      .forEach((r) => {
        if (signals.has(r.movieId)) return;
        signals.set(r.movieId, {
          movieId: r.movieId,
          kind: "liked",
          rating: r.value,
          daysAgo: daysSince(r.updatedAt || r.createdAt),
        });
      });

    (user.favoriteMovieIds || []).forEach((movieId) => {
      if (signals.has(movieId)) return;
      signals.set(movieId, {
        movieId,
        kind: "favorite",
        rating: null,
        daysAgo: 0,
      });
    });

    const exclude = [
      ...new Set([
        ...(await excludedMovieIds(req.userId)),
        ...watched.map((w) => w.movieId),
      ]),
    ];

    const { data } = await recommenderClient.post("/recommend/personalized", {
      signals: [...signals.values()],
      favoriteGenres: user.favoriteGenres || [],
      favoriteDirectors: user.favoriteDirectors || [],
      exclude,
      limit,
    });

    const movies = await fetchMoviesByIds(data.results.map((r) => r.movieId));

    let anchor = null;
    let title = "Picked for your taste";

    if (data.mode === "popular") {
      title = "Popular picks to get you started";
    } else if (data.anchorMovieId) {
      const [anchorMovie] = await fetchMoviesByIds([data.anchorMovieId]);
      const anchorSignal = signals.get(data.anchorMovieId);
      if (anchorMovie) {
        anchor = { id: anchorMovie.id, title: anchorMovie.title };
        title =
          anchorSignal && anchorSignal.kind === "liked"
            ? `Because you liked ${anchorMovie.title}`
            : `Because you watched ${anchorMovie.title}`;
      }
    }

    res.json({ mode: data.mode, title, anchor, movies });
  } catch (err) {
    res.status(502).json({ error: "recommender unavailable" });
  }
}

async function movieOfTheDay(req, res) {
  const today = new Date().toISOString().slice(0, 10);
  const existing = await DailyPick.findOne({ user: req.userId, date: today });

  if (existing) {
    const [movie] = await fetchMoviesByIds([existing.movieId]);
    return res.json(movie);
  }

  const exclude = await excludedMovieIds(req.userId);

  try {
    const { data } = await recommenderClient.get(
      `/movies/of-the-day/${recommenderUserId(req.userId)}`,
      {
        params: { exclude: exclude.join(",") },
      },
    );

    let movieId = data.movieId;
    if (!movieId) {
      const [fallback] = await fetchMoviesByIds([1]);
      movieId = fallback?.id;
    }

    await DailyPick.create({ user: req.userId, date: today, movieId });
    const [movie] = await fetchMoviesByIds([movieId]);
    res.json(movie);
  } catch (err) {
    res.status(502).json({ error: "recommender unavailable" });
  }
}

function numericSeed(mongoId) {
  const str = String(mongoId);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % 100000;
  }
  return hash;
}

async function moodPick(req, res) {
  const { genres, maxRuntime } = req.body;
  const exclude = await excludedMovieIds(req.userId);

  try {
    const { data } = await recommenderClient.post("/recommend/mood", {
      userId: recommenderUserId(req.userId),
      genres: genres || [],
      maxRuntime: maxRuntime || null,
      exclude,
    });
    if (!data.movieId) return res.status(404).json({ error: "no match found" });
    const [movie] = await fetchMoviesByIds([data.movieId]);
    res.json(movie);
  } catch (err) {
    res.status(502).json({ error: "recommender unavailable" });
  }
}

async function fromWatchlist(req, res) {
  const Watchlist = require("../models/Watchlist");
  const watchlist = await Watchlist.findById(req.params.watchlistId);
  if (!watchlist) return res.status(404).json({ error: "not found" });

  const exclude = await excludedMovieIds(req.userId);

  try {
    const { data } = await recommenderClient.post("/recommend/watchlist", {
      movieIds: watchlist.movieIds,
      exclude,
      limit: Number(req.query.limit || 10),
    });
    const movies = await fetchMoviesByIds(data.results.map((r) => r.movieId));
    res.json(movies);
  } catch (err) {
    res.status(502).json({ error: "recommender unavailable" });
  }
}

async function randomRecommendation(req, res) {
  const exclude = await excludedMovieIds(req.userId);
  try {
    const { data } = await recommenderClient.post("/recommend/random", {
      exclude,
    });
    if (!data.movieId) return res.status(404).json({ error: "no movie found" });
    const [movie] = await fetchMoviesByIds([data.movieId]);
    res.json(movie);
  } catch (err) {
    res.status(502).json({ error: "recommender unavailable" });
  }
}

module.exports = {
  forYou,
  personalized,
  movieOfTheDay,
  moodPick,
  fromWatchlist,
  randomRecommendation,
};
