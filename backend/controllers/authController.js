const bcrypt = require("bcryptjs");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const { signToken } = require("../utils/tokens");
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const USERNAME_RULE = /^[a-z0-9_]{3,20}$/;

async function register(req, res) {
  const { name, email, password } = req.body;
  const username = (req.body.username || "").toLowerCase().trim();

  if (!name || !email || !password || !username) {
    return res.status(400).json({ error: "name, username, email and password are required" });
  }
  if (!USERNAME_RULE.test(username)) {
    return res.status(400).json({
      error: "username must be 3-20 characters: lowercase letters, numbers, underscores only",
    });
  }

  const [existingEmail, existingUsername] = await Promise.all([
    User.findOne({ email: email.toLowerCase() }),
    User.findOne({ username }),
  ]);
  if (existingEmail) return res.status(409).json({ error: "email already registered" });
  if (existingUsername) return res.status(409).json({ error: "username already taken" });

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, username, email, passwordHash });

  res.status(201).json({ token: signToken(user._id), user: publicUser(user) });
}

async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email: (email || "").toLowerCase() });

  if (!user || !user.passwordHash) {
    return res.status(401).json({ error: "invalid credentials" });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "invalid credentials" });

  res.json({ token: signToken(user._id), user: publicUser(user) });
}

async function generateUniqueUsername(base) {
  const cleanBase = (base || "user").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 14) || "user";
  let candidate = cleanBase;
  let attempt = 0;

  while (await User.findOne({ username: candidate })) {
    attempt += 1;
    candidate = `${cleanBase}${Math.floor(1000 + Math.random() * 9000)}`;
    if (attempt > 10) break;
  }
  return candidate;
}

async function googleAuth(req, res) {
  const { idToken } = req.body;
  if (!idToken) return res.status(400).json({ error: "idToken is required" });

  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();

  let user = await User.findOne({ googleId: payload.sub });
  if (!user) {
    user = await User.findOne({ email: payload.email });
  }

  if (!user) {
    const username = await generateUniqueUsername(payload.email?.split("@")[0]);
    user = await User.create({
      name: payload.name,
      username,
      email: payload.email,
      googleId: payload.sub,
      avatar: payload.picture,
    });
  } else if (!user.googleId) {
    user.googleId = payload.sub;
    await user.save();
  }

  res.json({ token: signToken(user._id), user: publicUser(user) });
}

async function me(req, res) {
  const user = await User.findById(req.userId);
  if (!user) return res.status(404).json({ error: "not found" });
  res.json(publicUser(user));
}

async function checkUsername(req, res) {
  const username = (req.query.username || "").toLowerCase().trim();
  if (!USERNAME_RULE.test(username)) {
    return res.json({ available: false, reason: "invalid format" });
  }
  const existing = await User.findOne({ username });
  res.json({ available: !existing });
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

module.exports = { register, login, googleAuth, me, checkUsername, publicUser };