const mongoose = require("mongoose");

const dailyPickSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true },
    movieId: { type: Number, required: true },
  },
  { timestamps: true },
);

dailyPickSchema.index({ user: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("DailyPick", dailyPickSchema);
