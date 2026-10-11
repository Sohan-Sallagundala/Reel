const User = require("../models/User");
const { publicUser } = require("./authController");

async function submitOnboarding(req, res) {
  const { favoriteGenres, favoriteDirectors, favoriteMovieIds } = req.body;

  const user = await User.findByIdAndUpdate(
    req.userId,
    {
      favoriteGenres: favoriteGenres || [],
      favoriteDirectors: favoriteDirectors || [],
      favoriteMovieIds: favoriteMovieIds || [],
      onboarded: true,
    },
    { new: true },
  );

  res.json(publicUser(user));
}

module.exports = { submitOnboarding };
