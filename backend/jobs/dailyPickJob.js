const cron = require("node-cron");
const User = require("../models/User");
const DailyPick = require("../models/DailyPick");
const WatchedEntry = require("../models/WatchedEntry");
const recommenderClient = require("../utils/recommenderClient");

const { recommenderUserId } = require("../utils/recommenderUserId");

async function generateDailyPicks() {
  const today = new Date().toISOString().slice(0, 10);
  const users = await User.find({}).select("_id");

  for (const user of users) {
    const exists = await DailyPick.findOne({ user: user._id, date: today });
    if (exists) continue;

    const watched = await WatchedEntry.find({ user: user._id }).select(
      "movieId",
    );
    const exclude = watched.map((w) => w.movieId);

    try {
      const { data } = await recommenderClient.get(
        `/movies/of-the-day/${recommenderUserId(user._id)}`,
        {
          params: { exclude: exclude.join(",") },
        },
      );
      if (!data.movieId) continue;

      const pick = await DailyPick.create({
        user: user._id,
        date: today,
        movieId: data.movieId,
      });
    } catch (err) {
      console.error(`[daily-pick] failed for user ${user._id}:`, err.message);
    }
  }
}

function scheduleDailyPickJob() {
  cron.schedule("0 0 * * *", generateDailyPicks);
}

module.exports = { scheduleDailyPickJob, generateDailyPicks };
