const cron = require("node-cron");
const Rating = require("../models/Rating");
const User = require("../models/User");
const recommenderClient = require("../utils/recommenderClient");
const { recommenderUserId } = require("../utils/recommenderUserId");

let running = false;
async function triggerRecommenderRetrain() {
  if (running) return;
  running = true;
  try {
    const ratings = await Rating.find({}).select("user movieId value").lean();
    const payload = ratings.map((r) => ({
      userId: recommenderUserId(r.user),
      movieId: r.movieId,
      value: r.value,
    }));
    await recommenderClient.post("/retrain", { ratings: payload });
    console.log(`[recommender] retrained with ${payload.length} live ratings`);
  } catch (err) {
    console.error("[recommender] retrain failed:", err.message);
  } finally {
    running = false;
  }
}
function scheduleRecommenderRetrain() {
  setTimeout(triggerRecommenderRetrain, 30000);
  cron.schedule("0 * * * *", triggerRecommenderRetrain); //runs every hour at minute 0
}
module.exports = { scheduleRecommenderRetrain, triggerRecommenderRetrain };

/*The live-model synchronization job: it collects current ratings from MongoDB, converts user IDs, sends them
to the recommender's retrain endpoint, and repeats on an hourly schedule*/
