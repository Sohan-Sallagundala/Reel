const mongoose = require("mongoose");

const watchlistSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: { type: String, required: true },
    visibility: {
      type: String,
      enum: ["public", "private", "followers"],
      default: "private",
    },
    movieIds: [Number],
    collaborators: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true },
);

module.exports = mongoose.model("Watchlist", watchlistSchema);
