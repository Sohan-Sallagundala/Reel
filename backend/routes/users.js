const express = require("express");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const ctrl = require("../controllers/userController");

const router = express.Router();

router.get("/search", optionalAuth, ctrl.searchUsers);
router.get("/me/follow-requests", requireAuth, ctrl.listIncomingRequests);
router.post(
  "/follow-requests/:requestId/respond",
  requireAuth,
  ctrl.respondFollowRequest,
);

router.get("/:id", optionalAuth, ctrl.getProfile);
router.put("/me", requireAuth, ctrl.updateProfile);
router.post("/:id/follow-request", requireAuth, ctrl.sendFollowRequest);
router.delete("/:id/follow", requireAuth, ctrl.unfollow);
router.get("/:id/followers", ctrl.listFollowers);
router.get("/:id/following", ctrl.listFollowing);
router.get("/:id/watched", optionalAuth, ctrl.watchedByUser);
router.get("/:id/taste-match", requireAuth, ctrl.tasteMatch);

module.exports = router;
