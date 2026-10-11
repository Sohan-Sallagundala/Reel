const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { signToken } = require("../utils/tokens");

const USERNAME_RULE = /^[a-z0-9_]{3,20}$/;

async function register(req, res) {
  const { name, email, password } = req.body;
  const username = (req.body.username || "").toLowerCase().trim();

  if (!name || !email || !password || !username) {
    return res.status(400).json({
      error: "name, username, email and password are required",
    });
  }

  if (!USERNAME_RULE.test(username)) {
    return res.status(400).json({
      error:
        "username must be 3-20 characters: lowercase letters, numbers, underscores only",
    });
  }

  const [existingEmail, existingUsername] = await Promise.all([
    User.findOne({ email: email.toLowerCase() }),
    User.findOne({ username }),
  ]);

  if (existingEmail) {
    return res.status(409).json({
      error: "email already registered",
    });
  }

  if (existingUsername) {
    return res.status(409).json({
      error: "username already taken",
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.create({
    name,
    username,
    email,
    passwordHash,
  });

  res.status(201).json({
    token: signToken(user._id),
    user: publicUser(user),
  });
}

async function login(req, res) {
  const { email, password } = req.body;

  const user = await User.findOne({
    email: (email || "").toLowerCase(),
  });

  if (!user || !user.passwordHash) {
    return res.status(401).json({
      error: "invalid credentials",
    });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);

  if (!ok) {
    return res.status(401).json({
      error: "invalid credentials",
    });
  }

  res.json({
    token: signToken(user._id),
    user: publicUser(user),
  });
}

async function me(req, res) {
  const user = await User.findById(req.userId);

  if (!user) {
    return res.status(404).json({
      error: "not found",
    });
  }

  res.json(publicUser(user));
}

async function checkUsername(req, res) {
  const username = (req.query.username || "").toLowerCase().trim();

  if (!USERNAME_RULE.test(username)) {
    return res.json({
      available: false,
      reason: "invalid format",
    });
  }

  const existing = await User.findOne({ username });

  res.json({
    available: !existing,
  });
}

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    username: user.username,
    email: user.email,
    avatar: user.avatar,
    bio: user.bio,
    socials: user.socials,
    favoriteGenres: user.favoriteGenres,
    favoriteDirectors: user.favoriteDirectors,
    favoriteMovieIds: user.favoriteMovieIds,
    onboarded: user.onboarded,
    followerCount: user.followers?.length || 0,
    followingCount: user.following?.length || 0,
  };
}

module.exports = {
  register,
  login,
  me,
  checkUsername,
  publicUser,
};
