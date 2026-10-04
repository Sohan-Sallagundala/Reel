const express = require("express");
const { register, login, googleAuth, me, checkUsername } = require("../controllers/authController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/google", googleAuth);
router.get("/me", requireAuth, me);
router.get("/check-username", checkUsername);

module.exports = router;
