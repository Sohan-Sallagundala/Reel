const mongoose = require("mongoose");

const rewatchSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    movieId: { type: Number, required: true },
    count: { type: Number, default: 0 },
  },
  { timestamps: true },
);

rewatchSchema.index({ user: 1, movieId: 1 }, { unique: true });

module.exports = mongoose.model("RewatchCount", rewatchSchema);
