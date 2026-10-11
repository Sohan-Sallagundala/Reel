const User = require("../models/User");
const Rating = require("../models/Rating");
const WatchedEntry = require("../models/WatchedEntry");
const FollowRequest = require("../models/FollowRequest");
const { fetchMoviesByIds } = require("./movieController");
const { publicUser } = require("./authController");

async function getProfile(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: "not found" });

  const data = publicUser(user);

  if (req.userId && req.userId !== req.params.id) {
    data.isFollowing = user.followers.map(String).includes(req.userId);
    const pending = await FollowRequest.findOne({
      from: req.userId,
      to: req.params.id,
      status: "pending",
    });
    data.requestPending = Boolean(pending);
  }

  res.json(data);
}

async function searchUsers(req, res) {
  const q = (req.query.q || "").trim();
  if (!q) return res.json([]);

  const users = await User.find({
    $or: [{ username: new RegExp(q, "i") }, { name: new RegExp(q, "i") }],
  })
    .select("name username avatar followers")
    .limit(20);

  const others = users.filter((u) => String(u._id) !== String(req.userId));

  let pendingSet = new Set();
  if (req.userId) {
    const pending = await FollowRequest.find({
      from: req.userId,
      status: "pending",
      to: { $in: others.map((u) => u._id) },
    });
    pendingSet = new Set(pending.map((r) => String(r.to)));
  }

  res.json(
    others.map((u) => ({
      id: u._id,
      name: u.name,
      username: u.username,
      avatar: u.avatar,
      isFollowing: req.userId
        ? u.followers.map(String).includes(req.userId)
        : false,
      requestPending: pendingSet.has(String(u._id)),
    })),
  );
}

async function sendFollowRequest(req, res) {
  const to = req.params.id;
  if (to === req.userId)
    return res.status(400).json({ error: "cannot follow yourself" });

  const target = await User.findById(to);
  if (!target) return res.status(404).json({ error: "not found" });

  if (target.followers.map(String).includes(req.userId)) {
    return res.status(409).json({ error: "already following" });
  }

  const request = await FollowRequest.findOneAndUpdate(
    { from: req.userId, to },
    { status: "pending" },
    { upsert: true, new: true },
  );
  res.status(201).json({ status: request.status });
}

async function respondFollowRequest(req, res) {
  const request = await FollowRequest.findById(req.params.requestId);
  if (!request || String(request.to) !== req.userId) {
    return res.status(404).json({ error: "not found" });
  }

  if (req.body.accept) {
    await User.findByIdAndUpdate(request.from, {
      $addToSet: { following: request.to },
    });
    await User.findByIdAndUpdate(request.to, {
      $addToSet: { followers: request.from },
    });
    request.status = "accepted";
  } else {
    request.status = "declined";
  }
  await request.save();
  res.json({ status: request.status });
}

async function listIncomingRequests(req, res) {
  const requests = await FollowRequest.find({
    to: req.userId,
    status: "pending",
  })
    .populate("from", "name username avatar")
    .sort({ createdAt: -1 });

  res.json(
    requests.map((r) => ({
      id: r._id,
      from: {
        id: r.from._id,
        name: r.from.name,
        username: r.from.username,
        avatar: r.from.avatar,
      },
    })),
  );
}

async function unfollow(req, res) {
  await User.findByIdAndUpdate(req.userId, {
    $pull: { following: req.params.id },
  });
  await User.findByIdAndUpdate(req.params.id, {
    $pull: { followers: req.userId },
  });
  await FollowRequest.deleteOne({ from: req.userId, to: req.params.id });
  res.json({ following: false });
}

async function listFollowers(req, res) {
  const user = await User.findById(req.params.id).populate(
    "followers",
    "name username avatar",
  );
  if (!user) return res.status(404).json({ error: "not found" });
  res.json(
    user.followers.map((f) => ({
      id: f._id,
      name: f.name,
      username: f.username,
      avatar: f.avatar,
    })),
  );
}

async function listFollowing(req, res) {
  const user = await User.findById(req.params.id).populate(
    "following",
    "name username avatar",
  );
  if (!user) return res.status(404).json({ error: "not found" });
  res.json(
    user.following.map((f) => ({
      id: f._id,
      name: f.name,
      username: f.username,
      avatar: f.avatar,
    })),
  );
}

async function watchedByUser(req, res) {
  const targetId = req.params.id;
  const viewerId = req.userId;

  const target = await User.findById(targetId);
  if (!target) return res.status(404).json({ error: "not found" });

  const isSelf = viewerId === targetId;
  const isFollower =
    viewerId && target.followers.map(String).includes(String(viewerId));

  if (!isSelf && !isFollower) {
    return res.status(403).json({ error: "only followers can see this" });
  }

  const watched = await WatchedEntry.find({ user: targetId })
    .sort({ watchedAt: -1 })
    .limit(100);
  const ratings = await Rating.find({
    user: targetId,
    movieId: { $in: watched.map((w) => w.movieId) },
  });
  const ratingByMovie = new Map(ratings.map((r) => [r.movieId, r.value]));

  const movies = await fetchMoviesByIds(watched.map((w) => w.movieId));
  res.json(
    movies.map((m) => ({
      ...m,
      watchedAt: watched.find((w) => w.movieId === m.id)?.watchedAt,
      rating: ratingByMovie.get(m.id) || null,
    })),
  );
}

async function tasteMatch(req, res) {
  const [myRatings, theirRatings] = await Promise.all([
    Rating.find({ user: req.userId }),
    Rating.find({ user: req.params.id }),
  ]);

  const mine = new Map(myRatings.map((r) => [r.movieId, r.value]));
  const theirs = new Map(theirRatings.map((r) => [r.movieId, r.value]));

  const shared = [...mine.keys()].filter((id) => theirs.has(id));
  if (!shared.length) return res.json({ sharedMovies: 0, matchPercent: null });

  const diffs = shared.map((id) => Math.abs(mine.get(id) - theirs.get(id)));
  const avgDiff = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  const matchPercent = Math.max(0, Math.round(100 - (avgDiff / 4.5) * 100));

  res.json({ sharedMovies: shared.length, matchPercent });
}

async function updateProfile(req, res) {
  const { bio, socials, avatar, username } = req.body;
  const update = { bio, socials, avatar };

  if (username) {
    const clean = username.toLowerCase().trim();
    if (!/^[a-z0-9_]{3,20}$/.test(clean)) {
      return res.status(400).json({ error: "invalid username format" });
    }
    const existing = await User.findOne({
      username: clean,
      _id: { $ne: req.userId },
    });
    if (existing)
      return res.status(409).json({ error: "username already taken" });
    update.username = clean;
  }

  const user = await User.findByIdAndUpdate(
    req.userId,
    { $set: update },
    { new: true },
  );
  res.json(publicUser(user));
}

module.exports = {
  getProfile,
  searchUsers,
  sendFollowRequest,
  respondFollowRequest,
  listIncomingRequests,
  unfollow,
  listFollowers,
  listFollowing,
  watchedByUser,
  tasteMatch,
  updateProfile,
};
