require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectMongo = require("./config/db");
const { scheduleDailyPickJob } = require("./jobs/dailyPickJob");
const { scheduleRecommenderRetrain } = require("./jobs/recommenderRetrainJob");

const authRoutes = require("./routes/auth");
const onboardingRoutes = require("./routes/onboarding");
const movieRoutes = require("./routes/movies");
const userRoutes = require("./routes/users");
const watchlistRoutes = require("./routes/watchlists");
const recommendationRoutes = require("./routes/recommendations");

const app = express();
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/onboarding", onboardingRoutes);
app.use("/api/movies", movieRoutes);
app.use("/api/users", userRoutes);
app.use("/api/watchlists", watchlistRoutes);
app.use("/api/recommendations", recommendationRoutes);

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "internal server error" });
});

const PORT = process.env.PORT || 4000;

connectMongo()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Backend listening on port ${PORT}`);
    });
    scheduleDailyPickJob();
    scheduleRecommenderRetrain();
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB", err);
    process.exit(1);
  });
