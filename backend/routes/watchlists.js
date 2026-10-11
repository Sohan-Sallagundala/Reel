const express = require("express");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const ctrl = require("../controllers/watchlistController");

const router = express.Router();

router.post("/", requireAuth, ctrl.create);
router.get("/mine", requireAuth, ctrl.listMine);
router.get("/:id", optionalAuth, ctrl.getOne);
router.put("/:id", requireAuth, ctrl.update);
router.delete("/:id", requireAuth, ctrl.deleteWatchlist);
router.post("/:id/movies", requireAuth, ctrl.addMovie);
router.delete("/:id/movies/:movieId", requireAuth, ctrl.removeMovie);
router.post("/:id/collaborators", requireAuth, ctrl.addCollaborator);

module.exports = router;
