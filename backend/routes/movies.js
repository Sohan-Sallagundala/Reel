const express = require("express");

const {
  requireAuth,
  optionalAuth,
} = require("../middleware/auth");

const ctrl =
  require("../controllers/movieController");

const router =
  express.Router();


router.get(
  "/top-rated",
  ctrl.topRated
);

router.get(
  "/most-rated",
  ctrl.mostRated
);

router.get(
  "/genres",
  ctrl.listGenres
);

router.get(
  "/browse",
  ctrl.browse
);

router.get(
  "/search",
  optionalAuth,
  ctrl.search
);

router.get(
  "/search-history",
  requireAuth,
  ctrl.searchHistory
);

router.delete(
  "/search-history",
  requireAuth,
  ctrl.clearSearchHistory
);

router.get(
  "/:id",
  optionalAuth,
  ctrl.getMovie
);

router.get(
  "/:id/similar",
  ctrl.similarMovies
);

router.get(
  "/:id/trailer",
  ctrl.trailer
);

router.get(
  "/:id/watch-providers",
  ctrl.watchProviders
);

router.get(
  "/:id/omdb",
  ctrl.omdbPoster
);

router.get(
  "/:id/why",
  requireAuth,
  ctrl.whyRecommended
);

router.get(
  "/:id/reviews",
  ctrl.listReviews
);

router.post(
  "/:id/reviews",
  requireAuth,
  ctrl.writeReview
);

router.post(
  "/:id/rating",
  requireAuth,
  ctrl.rateMovie
);

router.post(
  "/:id/watched",
  requireAuth,
  ctrl.markWatched
);

router.post(
  "/:id/rewatch",
  requireAuth,
  ctrl.incrementRewatch
);


module.exports = router;