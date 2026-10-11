const mongoose = require("mongoose");

const socialsSchema = new mongoose.Schema(
  {
    instagram: String,
    twitter: String,
    letterboxd: String,
    website: String,
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },

    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 20,
      match: /^[a-z0-9_]+$/,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },

    passwordHash: String,

    avatar: String,

    bio: String,

    socials: {
      type: socialsSchema,
      default: {},
    },

    favoriteGenres: [String],

    favoriteDirectors: [String],

    favoriteMovieIds: [Number],

    onboarded: {
      type: Boolean,
      default: false,
    },

    followers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    following: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  {
    timestamps: true,
  },
);

module.exports = mongoose.model("User", userSchema);
