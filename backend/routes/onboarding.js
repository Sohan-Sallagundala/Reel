const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { submitOnboarding } = require("../controllers/onboardingController");

const router = express.Router();

router.post("/", requireAuth, submitOnboarding);

module.exports = router;
