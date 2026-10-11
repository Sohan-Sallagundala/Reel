const express = require("express");

const {
  register,
  login,
  me,
  checkUsername,
} = require("../controllers/authController");

const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/register", register);

router.post("/login", login);

router.get("/me", requireAuth, me);

router.get("/check-username", checkUsername);

module.exports = router;
