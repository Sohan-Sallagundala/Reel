const express = require("express");
const { requireAuth } = require("../middleware/auth");
const ctrl = require("../controllers/recommendationController");

const router = express.Router();

router.get("/for-you", requireAuth, ctrl.forYou);
router.get("/personalized", requireAuth, ctrl.personalized);
router.get("/movie-of-the-day", requireAuth, ctrl.movieOfTheDay);
router.post("/mood", requireAuth, ctrl.moodPick);
router.post("/random", requireAuth, ctrl.randomRecommendation);
router.get("/watchlist/:watchlistId", requireAuth, ctrl.fromWatchlist);

module.exports = router;
