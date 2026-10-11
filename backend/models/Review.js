const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    movieId: { type: Number, required: true },
    text: { type: String, required: true, maxlength: 4000 },
    rating: { type: Number, min: 0.5, max: 5 },
  },
  { timestamps: true },
);

reviewSchema.index({ movieId: 1, createdAt: -1 });

module.exports = mongoose.model("Review", reviewSchema);
