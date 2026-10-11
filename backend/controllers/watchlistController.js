const Watchlist = require("../models/Watchlist");
const User = require("../models/User");
const { fetchMoviesByIds } = require("./movieController");

async function canView(watchlist, viewerId) {
  if (watchlist.visibility === "public") return true;

  if (!viewerId) return false;

  if (String(watchlist.owner) === String(viewerId)) return true;

  if (watchlist.collaborators.map(String).includes(String(viewerId))) {
    return true;
  }

  if (watchlist.visibility === "followers") {
    const owner = await User.findById(watchlist.owner);

    if (!owner) return false;

    return owner.followers.map(String).includes(String(viewerId));
  }

  return false;
}

async function create(req, res) {
  try {
    const { name, visibility, movieIds } = req.body;

    const allowedVisibilities = ["public", "private", "followers"];
    const resolvedVisibility = allowedVisibilities.includes(visibility)
      ? visibility
      : "private";

    const resolvedMovieIds = Array.isArray(movieIds)
      ? movieIds.map(Number).filter((n) => !Number.isNaN(n))
      : [];

    const watchlist = await Watchlist.create({
      owner: req.userId,
      name: name || "Untitled watchlist",
      visibility: resolvedVisibility,
      movieIds: resolvedMovieIds,
    });

    res.status(201).json(watchlist);
  } catch (err) {
    console.error("create watchlist error:", err);
    res.status(500).json({ error: "failed to create watchlist" });
  }
}

async function listMine(req, res) {
  try {
    const lists = await Watchlist.find({
      $or: [{ owner: req.userId }, { collaborators: req.userId }],
    }).sort({ updatedAt: -1 });

    res.json(lists);
  } catch (err) {
    console.error("listMine error:", err);
    res.status(500).json({ error: "failed to load watchlists" });
  }
}

async function getOne(req, res) {
  try {
    const watchlist = await Watchlist.findById(req.params.id);

    if (!watchlist) {
      return res.status(404).json({ error: "not found" });
    }

    if (!(await canView(watchlist, req.userId))) {
      return res.status(403).json({
        error: "not allowed to view this watchlist",
      });
    }

    const movies = await fetchMoviesByIds(watchlist.movieIds);

    res.json({
      ...watchlist.toObject(),
      movies,
    });
  } catch (err) {
    console.error("getOne error:", err);
    res.status(500).json({ error: "failed to load watchlist" });
  }
}

async function update(req, res) {
  try {
    const watchlist = await Watchlist.findById(req.params.id);

    if (!watchlist) {
      return res.status(404).json({ error: "not found" });
    }

    if (String(watchlist.owner) !== String(req.userId)) {
      return res.status(403).json({
        error: "only the owner can edit this",
      });
    }

    const { name, visibility } = req.body;
    const allowedVisibilities = ["public", "private", "followers"];

    if (name) {
      watchlist.name = name;
    }

    if (visibility) {
      if (!allowedVisibilities.includes(visibility)) {
        return res.status(400).json({ error: "invalid visibility value" });
      }
      watchlist.visibility = visibility;
    }

    await watchlist.save();

    res.json(watchlist);
  } catch (err) {
    console.error("update error:", err);
    res.status(500).json({ error: "failed to update watchlist" });
  }
}

async function addMovie(req, res) {
  try {
    const watchlist = await Watchlist.findById(req.params.id);

    if (!watchlist) {
      return res.status(404).json({ error: "not found" });
    }

    const isCollaborator =
      String(watchlist.owner) === String(req.userId) ||
      watchlist.collaborators.map(String).includes(String(req.userId));

    if (!isCollaborator) {
      return res.status(403).json({ error: "not allowed" });
    }

    const movieId = Number(req.body.movieId);

    if (Number.isNaN(movieId)) {
      return res.status(400).json({ error: "invalid movieId" });
    }

    await Watchlist.updateOne(
      { _id: watchlist._id },
      { $addToSet: { movieIds: movieId } },
    );

    res.json({ added: movieId });
  } catch (err) {
    console.error("addMovie error:", err);
    res.status(500).json({ error: "failed to add movie" });
  }
}

async function removeMovie(req, res) {
  try {
    const watchlist = await Watchlist.findById(req.params.id);

    if (!watchlist) {
      return res.status(404).json({ error: "not found" });
    }

    const isCollaborator =
      String(watchlist.owner) === String(req.userId) ||
      watchlist.collaborators.map(String).includes(String(req.userId));

    if (!isCollaborator) {
      return res.status(403).json({ error: "not allowed" });
    }

    const movieId = Number(req.params.movieId);

    if (Number.isNaN(movieId)) {
      return res.status(400).json({ error: "invalid movieId" });
    }

    await Watchlist.updateOne(
      { _id: watchlist._id },
      { $pull: { movieIds: movieId } },
    );

    res.json({ removed: movieId });
  } catch (err) {
    console.error("removeMovie error:", err);
    res.status(500).json({ error: "failed to remove movie" });
  }
}

async function addCollaborator(req, res) {
  try {
    const watchlist = await Watchlist.findById(req.params.id);

    if (!watchlist) {
      return res.status(404).json({
        error: "watchlist not found",
      });
    }

    if (String(watchlist.owner) !== String(req.userId)) {
      return res.status(403).json({
        error: "only the owner can add collaborators",
      });
    }

    const username = String(req.body.username || req.body.userId || "")
      .trim()
      .toLowerCase();

    if (!username) {
      return res.status(400).json({
        error: "username is required",
      });
    }

    const user = await User.findOne({ username });

    if (!user) {
      return res.status(404).json({
        error: "user not found",
      });
    }

    // Don't allow the owner to add themselves.
    if (String(user._id) === String(watchlist.owner)) {
      return res.status(400).json({
        error: "you cannot add yourself as a collaborator",
      });
    }

    // Store the actual MongoDB ObjectId.
    await Watchlist.updateOne(
      { _id: watchlist._id },
      { $addToSet: { collaborators: user._id } },
    );

    res.json({
      added: true,
      username: user.username,
      userId: user._id,
    });
  } catch (err) {
    console.error("addCollaborator error:", err);

    res.status(500).json({
      error: "failed to add collaborator",
    });
  }
}

async function deleteWatchlist(req, res) {
  try {
    const watchlist = await Watchlist.findById(req.params.id);

    if (!watchlist) {
      return res.status(404).json({ error: "not found" });
    }
    if (String(watchlist.owner) !== String(req.userId)) {
      return res
        .status(403)
        .json({ error: "only owner can delete this watchlist" });
    }

    await Watchlist.deleteOne({ _id: watchlist._id });

    res.json({ success: true, message: "Watchlist deleted" });
  } catch (err) {
    console.error("deleteWatchlist error:", err);
    res.status(500).json({ error: "failed to delete watchlist" });
  }
}

module.exports = {
  create,
  listMine,
  getOne,
  update,
  addMovie,
  removeMovie,
  deleteWatchlist,
  addCollaborator,
};
