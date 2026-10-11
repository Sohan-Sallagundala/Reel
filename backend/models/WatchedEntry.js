const mongoose = require("mongoose");

const watchedSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    movieId: { type: Number, required: true },
    watchedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

watchedSchema.index({ user: 1, movieId: 1 }, { unique: true });

module.exports = mongoose.model("WatchedEntry", watchedSchema);
