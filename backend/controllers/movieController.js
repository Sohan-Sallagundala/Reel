const pool = require("../config/postgres");
const axios = require("axios");

const { mapMovieRow } = require("../utils/rowMapper");

const Rating = require("../models/Rating");
const Review = require("../models/Review");
const WatchedEntry = require("../models/WatchedEntry");
const RewatchCount = require("../models/RewatchCount");
const SearchHistory = require("../models/SearchHistory");

const recommenderClient = require("../utils/recommenderClient");
const { median } = require("../utils/median");
const { recommenderUserId } = require("../utils/recommenderUserId");

const tmdbDetailsCache = new Map();
const tmdbCreditsCache = new Map();
const omdbCache = new Map();

function isMissing(value) {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return (
      trimmed === "" ||
      trimmed === "N/A" ||
      trimmed === "null"
    );
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

function extractYear(value) {
  if (!value) {
    return null;
  }
  const match = String(value).match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : null;
}

function extractYearFromTitle(title) {
  if (!title) {
    return null;
  }
  const match = String(title).match(
    /\((19\vert{}20)\d{2}\)\s*$/
  );
  return match ? match[0].replace(/[()]/g, "") : null;
}

function cleanMovieTitle(title) {
  if (!title) {
    return null;
  }
  return String(title)
    .replace(/\s*\((19\vert{}20)\d{2}\)\s*$/, "")
    .trim();
}

function parseCommaList(value) {
  if (!value || value === "N/A") {
    return [];
  }
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseOmdbDate(value) {
  if (!value || value === "N/A") {
    return null;
  }
  const match = String(value).match(
    /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/
  );
  if (!match) {
    return null;
  }
  const [, day, monthText, year] = match;
  const months = {
    Jan: "01",
    Feb: "02",
    Mar: "03",
    Apr: "04",
    May: "05",
    Jun: "06",
    Jul: "07",
    Aug: "08",
    Sep: "09",
    Oct: "10",
    Nov: "11",
    Dec: "12",
  };
  const month = months[monthText];
  if (!month) {
    return null;
  }
  return `${year}-${month}-${String(day).padStart(2, "0")}`;
}

function parseRuntime(value) {
  if (!value || value === "N/A") {
    return null;
  }
  const match = String(value).match(/\d+/);
  return match ? Number(match[0]) : null;
}

function isTransientNetworkError(err) {
  const code = err?.code;
  return (
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "ECONNABORTED" ||
    code === "ECONNREFUSED" ||
    code === "EAI_AGAIN" ||
    // no response at all (socket/network died) but also no recognized code
    (!err?.response && !!err?.request)
  );
}

async function tmdbGetWithRetry(url, config, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await axios.get(url, config);
    } catch (err) {
      const isLastAttempt = attempt === retries;
      if (!isTransientNetworkError(err) || isLastAttempt) {
        throw err;
      }
      console.warn(
        `TMDB request to ${url} hit ${err.code || "a network error"}, retrying (attempt ${attempt + 1}/${retries})...`
      );
      // brief backoff before retrying a connection that just got reset
      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
  }
}

function tmdbPosterUrl(posterPath) {
  if (!posterPath) {
    return null;
  }
  const value = String(posterPath).trim();
  if (!value) {
    return null;
  }
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  if (value.startsWith("/")) {
    return `https://image.tmdb.org/t/p/w500${value}`;
  }
  return `https://image.tmdb.org/t/p/w500/${value}`;
}

async function fetchTmdbMovie(tmdbId) {
  if (!tmdbId) {
    return null;
  }
  if (!process.env.TMDB_API_KEY) {
    console.error(
      "TMDB API key is missing"
    );
    return null;
  }
  const cacheKey = String(tmdbId);
  if (tmdbDetailsCache.has(cacheKey)) {
    return tmdbDetailsCache.get(cacheKey);
  }
  try {
    console.log(
      `TMDB API details request: ${tmdbId}`
    );
    const { data } = await tmdbGetWithRetry(
      `https://api.themoviedb.org/3/movie/${tmdbId}`,
      {
        params: {
          api_key: process.env.TMDB_API_KEY,
          language: "en-US",
        },
        timeout: 10000,
      }
    );
    if (!data || !data.id) {
      tmdbDetailsCache.set(cacheKey, null);
      return null;
    }
    tmdbDetailsCache.set(cacheKey, data);
    return data;
  } catch (err) {
    console.error(
      `TMDB details request failed for ${tmdbId}:`,
      err.response?.status || err.message
    );
    // Only cache "not found" as a permanent null. A rate limit (429),
    // a timeout, or any other transient/server error should NOT be
    // cached, or that movie will never load a poster again until the
    // process restarts, even though a retry later would succeed.
    if (err.response?.status === 404) {
      tmdbDetailsCache.set(cacheKey, null);
    }
    return null;
  }
}

async function fetchTmdbCredits(tmdbId) {
  if (!tmdbId) {
    return null;
  }
  if (!process.env.TMDB_API_KEY) {
    return null;
  }
  const cacheKey = String(tmdbId);
  if (tmdbCreditsCache.has(cacheKey)) {
    return tmdbCreditsCache.get(cacheKey);
  }
  try {
    console.log(
      `TMDB API credits request: ${tmdbId}`
    );
    const { data } = await tmdbGetWithRetry(
      `https://api.themoviedb.org/3/movie/${tmdbId}/credits`,
      {
        params: {
          api_key: process.env.TMDB_API_KEY,
          language: "en-US",
        },
        timeout: 10000,
      }
    );
    if (!data) {
      tmdbCreditsCache.set(cacheKey, null);
      return null;
    }
    tmdbCreditsCache.set(cacheKey, data);
    return data;
  } catch (err) {
    console.error(
      `TMDB credits request failed for ${tmdbId}:`,
      err.response?.status || err.message
    );
    if (err.response?.status === 404) {
      tmdbCreditsCache.set(cacheKey, null);
    }
    return null;
  }
}

async function fetchOmdbMovie(
  imdbId,
  title = null,
  year = null
) {
  const apiKey =
    process.env.OMDB_API_KEY;
  if (!apiKey) {
    console.error(
      "OMDb API key is missing"
    );
    return null;
  }
  const cleanTitle =
    cleanMovieTitle(title);
  const cacheKey =
    imdbId
      ? `imdb:${String(imdbId).trim()}`
      : `title:${String(cleanTitle || title || "").toLowerCase()}:${year || ""}`;
  if (omdbCache.has(cacheKey)) {
    return omdbCache.get(cacheKey);
  }
  if (
    !imdbId &&
    !cleanTitle
  ) {
    return null;
  }
  try {
    const params = {
      apikey: apiKey,
      plot: "full",
      type: "movie",
    };
    if (
      imdbId &&
      String(imdbId).trim()
    ) {
      params.i =
        String(imdbId).trim();
    } else {
      params.t = cleanTitle;
      if (year) {
        params.y = String(year);
      }
    }
    console.log(
      `OMDb API fallback request: ${cleanTitle || title || imdbId} | IMDb: ${imdbId || "none"} | Year: ${year || "none"}`
    );
    const { data } = await axios.get(
      "https://www.omdbapi.com/",
      {
        params,
        timeout: 10000,
      }
    );
    if (
      !data ||
      data.Response === "False"
    ) {
      console.log(
        `OMDb no result: ${cleanTitle || title || imdbId} | ${data?.Error || "Unknown error"}`
      );
      const quotaExhausted =
        typeof data?.Error === "string" &&
        /limit reached/i.test(data.Error);
      if (!quotaExhausted) {
        omdbCache.set(cacheKey, null);
      }
      return null;
    }
    omdbCache.set(
      cacheKey,
      data
    );
    return data;
  } catch (err) {
    console.error(
      `OMDb request failed for ${cleanTitle || title || imdbId}:`,
      err.response?.status || err.message
    );
    // Don't cache: this is a network/timeout/rate-limit failure, not a
    // confirmed "movie not found". Caching it here would permanently
    // hide this movie's poster/overview for the life of the process.
    return null;
  }
}

async function enrichMovie(
  movie,
  row
) {
  if (!movie) {
    return movie;
  }
  const tmdbId =
    row?.tmdb_id ||
    movie.tmdbId ||
    null;
  const imdbId =
    row?.imdb_id ||
    movie.imdbId ||
    null;
  const posterMissing =
    isMissing(movie.posterPath);
  const overviewMissing =
    isMissing(movie.overview);
  const directorMissing =
    isMissing(movie.director);
  const runtimeMissing =
    isMissing(movie.runtime);
  const releaseDateMissing =
    isMissing(movie.releaseDate);
  const genresMissing =
    isMissing(movie.genres);
  const castMissing =
    isMissing(movie.cast);
  const countriesMissing =
    isMissing(movie.countries);
  const languagesMissing =
    isMissing(movie.languages);
  const needsTmdb =
    posterMissing ||
    overviewMissing ||
    directorMissing ||
    runtimeMissing ||
    releaseDateMissing ||
    genresMissing ||
    castMissing ||
    countriesMissing ||
    languagesMissing;
  if (!needsTmdb) {
    return movie;
  }
  let tmdb = null;
  let credits = null;
  if (tmdbId) {
    tmdb =
      await fetchTmdbMovie(
        tmdbId
      );
    if (
      directorMissing ||
      castMissing
    ) {
      credits =
        await fetchTmdbCredits(
          tmdbId
        );
    }
  }
  if (
    isMissing(movie.overview) &&
    tmdb?.overview &&
    String(tmdb.overview).trim()
  ) {
    movie.overview =
      tmdb.overview;
  }
  if (
    isMissing(movie.posterPath) &&
    tmdb?.poster_path
  ) {
    movie.posterPath =
      tmdbPosterUrl(
        tmdb.poster_path
      );
  }
  if (
    isMissing(movie.runtime) &&
    tmdb?.runtime
  ) {
    movie.runtime =
      Number(tmdb.runtime);
  }
  if (
    isMissing(movie.releaseDate) &&
    tmdb?.release_date
  ) {
    movie.releaseDate =
      tmdb.release_date;
  }
  if (
    isMissing(movie.genres) &&
    Array.isArray(tmdb?.genres)
  ) {
    const genres =
      tmdb.genres
        .map(
          (genre) =>
            genre.name
        )
        .filter(Boolean);
    if (genres.length) {
      movie.genres =
        genres;
    }
  }
  if (
    isMissing(movie.countries) &&
    Array.isArray(
      tmdb?.production_countries
    )
  ) {
    const countries =
      tmdb.production_countries
        .map(
          (country) =>
            country.name
        )
        .filter(Boolean);
    if (countries.length) {
      movie.countries =
        countries;
    }
  }
  if (
    isMissing(movie.languages) &&
    Array.isArray(
      tmdb?.spoken_languages
    )
  ) {
    const languages =
      tmdb.spoken_languages
        .map(
          (language) =>
            language.english_name ||
            language.name
        )
        .filter(Boolean);
    if (languages.length) {
      movie.languages =
        languages;
    }
  }
  if (
    isMissing(movie.director) &&
    Array.isArray(credits?.crew)
  ) {
    const director =
      credits.crew.find(
        (person) =>
          person.job ===
          "Director"
      );
    if (director?.name) {
      movie.director =
        director.name;
    }
  }
  if (
    isMissing(movie.cast) &&
    Array.isArray(credits?.cast)
  ) {
    const cast =
      credits.cast
        .slice(0, 10)
        .map(
          (person) =>
            person.name
        )
        .filter(Boolean);
    if (cast.length) {
      movie.cast =
        cast;
    }
  }
  const stillMissingPoster =
    isMissing(movie.posterPath);
  const stillMissingOverview =
    isMissing(movie.overview);
  const stillMissingDirector =
    isMissing(movie.director);
  const stillMissingRuntime =
    isMissing(movie.runtime);
  const stillMissingReleaseDate =
    isMissing(movie.releaseDate);
  const stillMissingGenres =
    isMissing(movie.genres);
  const stillMissingCast =
    isMissing(movie.cast);
  const stillMissingCountries =
    isMissing(movie.countries);
  const stillMissingLanguages =
    isMissing(movie.languages);
  const needsOmdb =
    stillMissingPoster ||
    stillMissingOverview ||
    stillMissingDirector ||
    stillMissingRuntime ||
    stillMissingReleaseDate ||
    stillMissingGenres ||
    stillMissingCast ||
    stillMissingCountries ||
    stillMissingLanguages;
  if (!needsOmdb) {
    return movie;
  }
  const year =
    extractYear(
      movie.releaseDate
    ) ||
    extractYear(
      row?.release_date
    ) ||
    extractYearFromTitle(
      movie.title
    );
  const omdb =
    await fetchOmdbMovie(
      imdbId,
      movie.title,
      year
    );
  if (!omdb) {
    return movie;
  }
  if (
    isMissing(movie.posterPath) &&
    omdb.Poster &&
    omdb.Poster !== "N/A"
  ) {
    movie.posterPath =
      omdb.Poster;
  }
  if (
    isMissing(movie.overview) &&
    omdb.Plot &&
    omdb.Plot !== "N/A"
  ) {
    movie.overview =
      omdb.Plot;
  }
  if (
    isMissing(movie.director) &&
    omdb.Director &&
    omdb.Director !== "N/A"
  ) {
    movie.director =
      omdb.Director;
  }
  if (
    isMissing(movie.runtime)
  ) {
    const runtime =
      parseRuntime(
        omdb.Runtime
      );
    if (runtime !== null) {
      movie.runtime =
        runtime;
    }
  }
  if (
    isMissing(movie.releaseDate)
  ) {
    const releaseDate =
      parseOmdbDate(
        omdb.Released
      );
    if (releaseDate) {
      movie.releaseDate =
        releaseDate;
    }
  }
  if (
    isMissing(movie.genres)
  ) {
    const genres =
      parseCommaList(
        omdb.Genre
      );
    if (genres.length) {
      movie.genres =
        genres;
    }
  }
  if (
    isMissing(movie.cast)
  ) {
    const cast =
      parseCommaList(
        omdb.Actors
      );
    if (cast.length) {
      movie.cast =
        cast;
    }
  }
  if (
    isMissing(movie.countries)
  ) {
    const countries =
      parseCommaList(
        omdb.Country
      );
    if (countries.length) {
      movie.countries =
        countries;
    }
  }
  if (
    isMissing(movie.languages)
  ) {
    const languages =
      parseCommaList(
        omdb.Language
      );
    if (languages.length) {
      movie.languages =
        languages;
    }
  }
  if (
    isMissing(movie.imdbRating) &&
    omdb.imdbRating &&
    omdb.imdbRating !== "N/A"
  ) {
    const rating =
      Number(
        omdb.imdbRating
      );
    if (!Number.isNaN(rating)) {
      movie.imdbRating =
        rating;
    }
  }
  if (
    isMissing(movie.imdbVotes) &&
    omdb.imdbVotes &&
    omdb.imdbVotes !== "N/A"
  ) {
    movie.imdbVotes =
      omdb.imdbVotes;
  }
  return movie;
}

async function fetchMoviesByIds(ids) {
  if (
    !ids ||
    ids.length === 0
  ) {
    return [];
  }
  const placeholders =
    ids.map(() => "?").join(",");
  const [rows] =
    await pool.query(
      `
        SELECT *
        FROM movies
        WHERE movie_id IN (${placeholders})
      `,
      ids
    );
  const movies = [];
  for (const row of rows) {
    const movie =
      mapMovieRow(row);
    await enrichMovie(
      movie,
      row
    );
    movies.push(movie);
  }
  const byId =
    new Map(
      movies.map((movie) => [
        movie.id,
        movie,
      ])
    );
  return ids
    .map((id) =>
      byId.get(id)
    )
    .filter(Boolean);
}

async function topRated(req, res) {
  try {
    const limit =
      Number(
        req.query.limit || 20
      );
    const minRatings =
      Number(
        req.query.minRatings || 30
      );
    const [rows] =
      await pool.query(
        `
          SELECT *
          FROM movies
          WHERE num_ratings >= ?
          ORDER BY
            avg_rating IS NULL,
            avg_rating DESC
          LIMIT ?
        `,
        [
          minRatings,
          limit,
        ]
      );
    const movies = [];
    for (const row of rows) {
      const movie =
        mapMovieRow(row);
      await enrichMovie(
        movie,
        row
      );
      movies.push(movie);
    }
    res.json(movies);
  } catch (err) {
    console.error(
      "topRated error:",
      err
    );
    res.status(500).json({
      error:
        "failed to fetch top rated movies",
    });
  }
}

async function mostRated(req, res) {
  try {
    const limit =
      Number(
        req.query.limit || 20
      );
    const [rows] =
      await pool.query(
        `
          SELECT *
          FROM movies
          ORDER BY
            num_ratings IS NULL,
            num_ratings DESC
          LIMIT ?
        `,
        [limit]
      );
    const movies = [];
    for (const row of rows) {
      const movie =
        mapMovieRow(row);
      await enrichMovie(
        movie,
        row
      );
      movies.push(movie);
    }
    res.json(movies);
  } catch (err) {
    console.error(
      "mostRated error:",
      err
    );
    res.status(500).json({
      error:
        "failed to fetch movies",
    });
  }
}

async function listGenres(req, res) {
  try {
    const [rows] =
      await pool.query(
        `
          SELECT genres
          FROM movies
          WHERE genres IS NOT NULL
        `
      );
    const genres =
      new Set();
    for (const row of rows) {
      let values =
        row.genres;
      if (
        typeof values ===
        "string"
      ) {
        try {
          values =
            JSON.parse(values);
        } catch {
          values = [];
        }
      }
      if (
        Array.isArray(values)
      ) {
        values.forEach(
          (genre) => {
            if (genre) {
              genres.add(
                genre
              );
            }
          }
        );
      }
    }
    res.json(
      [...genres].sort()
    );
  } catch (err) {
    console.error(
      "listGenres error:",
      err
    );
    res.status(500).json({
      error:
        "failed to fetch genres",
    });
  }
}

async function browse(req, res) {
  try {
    const genre =
      req.query.genre;
    const sortColumn =
      req.query.sort === "most"
        ? "num_ratings"
        : "avg_rating";
    const pageSize = 24;
    const page =
      Math.max(
        Number(
          req.query.page || 1
        ),
        1
      );
    const offset =
      (page - 1) *
      pageSize;
    const params = [];
    let where =
      "WHERE num_ratings >= 15";
    if (genre) {
      params.push(genre);
      where +=
        " AND JSON_CONTAINS(genres, JSON_QUOTE(?))";
    }
    params.push(
      pageSize,
      offset
    );
    const [rows] =
      await pool.query(
        `
          SELECT *
          FROM movies
          ${where}
          ORDER BY
            ${sortColumn} IS NULL,
            ${sortColumn} DESC
          LIMIT ? OFFSET ?
        `,
        params
      );
    const movies = [];
    for (const row of rows) {
      const movie =
        mapMovieRow(row);
      await enrichMovie(
        movie,
        row
      );
      movies.push(movie);
    }
    res.json(movies);
  } catch (err) {
    console.error(
      "browse error:",
      err
    );
    res.status(500).json({
      error:
        "failed to browse movies",
    });
  }
}

async function search(req, res) {
  try {
    const q =
      (
        req.query.q || ""
      ).trim();
    if (!q) {
      return res.json([]);
    }
    const [rows] =
      await pool.query(
        `
          SELECT *
          FROM movies
          WHERE LOWER(title)
            LIKE LOWER(?)
          ORDER BY
            num_ratings IS NULL,
            num_ratings DESC
          LIMIT 40
        `,
        [`%${q}%`]
      );
    if (req.userId) {
      await SearchHistory.create({
        user: req.userId,
        query: q,
      });
    }
    const movies = [];
    for (const row of rows) {
      const movie =
        mapMovieRow(row);
      await enrichMovie(
        movie,
        row
      );
      movies.push(movie);
    }
    res.json(movies);
  } catch (err) {
    console.error(
      "search error:",
      err
    );
    res.status(500).json({
      error:
        "search failed",
    });
  }
}

async function searchHistory(req, res) {
  try {
    const history =
      await SearchHistory.find({
        user: req.userId,
      })
        .sort({
          createdAt: -1,
        })
        .limit(15);
    res.json(
      history.map((h) => ({
        query: h.query,
        at: h.createdAt,
      }))
    );
  } catch (err) {
    console.error(
      "searchHistory error:",
      err
    );
    res.status(500).json({
      error:
        "failed to fetch search history",
    });
  }
}

async function clearSearchHistory(
  req,
  res
) {
  try {
    await SearchHistory.deleteMany({
      user: req.userId,
    });
    res.json({
      ok: true,
      message:
        "Search history cleared",
    });
  } catch (err) {
    console.error(
      "clearSearchHistory error:",
      err
    );
    res.status(500).json({
      error:
        "failed to clear search history",
    });
  }
}

async function getMovie(req, res) {
  try {
    const movieId =
      Number(req.params.id);
    if (
      !Number.isInteger(movieId)
    ) {
      return res.status(400).json({
        error:
          "invalid movie id",
      });
    }
    const [rows] =
      await pool.query(
        `
          SELECT *
          FROM movies
          WHERE movie_id = ?
        `,
        [movieId]
      );
    if (!rows.length) {
      return res.status(404).json({
        error: "not found",
      });
    }
    const movieRow =
      rows[0];
    const movie =
      mapMovieRow(
        movieRow
      );
    await enrichMovie(
      movie,
      movieRow
    );
    const [
      liveRatings,
      rewatchDocs,
    ] = await Promise.all([
      Rating.find({
        movieId,
      }),
      RewatchCount.find({
        movieId,
        count: {
          $gt: 0,
        },
      }),
    ]);
    if (liveRatings.length) {
      const liveAvg =
        liveRatings.reduce(
          (sum, r) =>
            sum + r.value,
          0
        ) /
        liveRatings.length;
      movie.communityAvgRating =
        Math.round(
          liveAvg * 100
        ) / 100;
      movie.communityNumRatings =
        liveRatings.length;
    }
    movie.rewatch = {
      watcherCount:
        rewatchDocs.length,
      medianRewatches:
        median(
          rewatchDocs.map(
            (r) => r.count
          )
        ),
    };
    if (req.userId) {
      const [
        myRating,
        myReview,
        myWatched,
        myRewatch,
      ] = await Promise.all([
        Rating.findOne({
          user: req.userId,
          movieId,
        }),
        Review.findOne({
          user: req.userId,
          movieId,
        }),
        WatchedEntry.findOne({
          user: req.userId,
          movieId,
        }),
        RewatchCount.findOne({
          user: req.userId,
          movieId,
        }),
      ]);
      movie.myRating =
        myRating?.value ||
        null;
      movie.myReview =
        myReview?.text ||
        null;
      movie.watched =
        Boolean(myWatched);
      movie.myRewatchCount =
        myRewatch?.count ||
        0;
    }
    res.json(movie);
  } catch (err) {
    console.error(
      "getMovie error:",
      err
    );
    res.status(500).json({
      error:
        "failed to fetch movie",
    });
  }
}

async function similarMovies(
  req,
  res
) {
  const movieId =
    Number(req.params.id);
  const limit =
    Number(
      req.query.limit || 3
    );
  try {
    const { data } =
      await recommenderClient.get(
        `/movies/${movieId}/similar`,
        {
          params: {
            limit,
          },
        }
      );
    if (
      !Array.isArray(data) ||
      data.error
    ) {
      return res.json([]);
    }
    const movies =
      await fetchMoviesByIds(
        data.map(
          (d) => d.movieId
        )
      );
    const withScore =
      movies.map((movie) => {
        const match =
          data.find(
            (d) =>
              d.movieId ===
              movie.id
          );
        return {
          ...movie,
          similarity:
            match
              ? match.similarity
              : null,
        };
      });
    res.json(
      withScore
    );
  } catch (err) {
    console.error(
      "similarMovies error:",
      err
    );
    res.status(502).json({
      error:
        "recommender unavailable",
    });
  }
}

async function watchProviders(
  req,
  res
) {
  const movieId =
    Number(req.params.id);
  const region =
    (
      req.query.region ||
      process.env.TMDB_REGION ||
      "IN"
    ).toUpperCase();
  try {
    const [rows] =
      await pool.query(
        `
          SELECT tmdb_id
          FROM movies
          WHERE movie_id = ?
        `,
        [movieId]
      );
    const tmdbId =
      rows[0]?.tmdb_id;
    if (
      !tmdbId ||
      !process.env.TMDB_API_KEY
    ) {
      return res.json({
        region,
        providers: [],
      });
    }
    const { data } =
      await tmdbGetWithRetry(
        `https://api.themoviedb.org/3/movie/${tmdbId}/watch/providers`,
        {
          params: {
            api_key:
              process.env.TMDB_API_KEY,
          },
          timeout: 8000,
        }
      );
    const r =
      data.results?.[region] ||
      {};
    const providers = [
      ...(r.flatrate || []),
      ...(r.rent || []),
      ...(r.buy || []),
    ];
    const seen =
      new Set();
    const unique =
      providers.filter(
        (p) => {
          if (
            seen.has(
              p.provider_id
            )
          ) {
            return false;
          }
          seen.add(
            p.provider_id
          );
          return true;
        }
      );
    res.json({
      region,
      link:
        r.link || null,
      providers:
        unique.map(
          (p) => ({
            id:
              p.provider_id,
            name:
              p.provider_name,
            logoPath:
              p.logo_path,
            type:
              (
                r.flatrate ||
                []
              ).some(
                (x) =>
                  x.provider_id ===
                  p.provider_id
              )
                ? "stream"
                : "rent/buy",
          })
        ),
    });
  } catch (err) {
    console.error(
      "watchProviders error:",
      err
    );
    res.status(502).json({
      error:
        "tmdb unavailable",
    });
  }
}

async function omdbPoster(req, res) {
  try {
    const movieId =
      Number(req.params.id);
    if (
      !Number.isInteger(movieId)
    ) {
      return res.status(400).json({
        poster: null,
        overview: null,
        source: "none",
      });
    }
    const [rows] =
      await pool.query(
        `
          SELECT
            tmdb_id,
            imdb_id,
            title,
            release_date,
            poster_path,
            overview,
            runtime,
            genres,
            director,
            cast_members,
            countries,
            languages
          FROM movies
          WHERE movie_id = ?
        `,
        [movieId]
      );
    if (!rows.length) {
      return res.status(404).json({
        poster: null,
        overview: null,
        source: "none",
      });
    }
    const row =
      rows[0];
    const movie =
      mapMovieRow(row);
    await enrichMovie(
      movie,
      row
    );
    let source = "none";
    if (
      !isMissing(
        movie.posterPath
      )
    ) {
      if (
        !isMissing(row.poster_path)
      ) {
        source = "tmdb";
      } else if (
        row.tmdb_id &&
        tmdbDetailsCache.has(
          String(row.tmdb_id)
        )
      ) {
        const tmdb =
          tmdbDetailsCache.get(
            String(row.tmdb_id)
          );
        if (
          tmdb?.poster_path &&
          movie.posterPath ===
            tmdbPosterUrl(
              tmdb.poster_path
            )
        ) {
          source = "tmdb";
        } else {
          source = "omdb";
        }
      } else {
        source = "omdb";
      }
    }
    res.json({
      poster:
        movie.posterPath ||
        null,
      overview:
        movie.overview ||
        null,
      source,
    });
  } catch (err) {
    console.error(
      "omdbPoster error:",
      err
    );
    res.status(500).json({
      poster: null,
      overview: null,
      source: "none",
    });
  }
}

async function trailer(req, res) {
  const movieId =
    Number(req.params.id);
  try {
    const [rows] =
      await pool.query(
        `
          SELECT tmdb_id
          FROM movies
          WHERE movie_id = ?
        `,
        [movieId]
      );
    const tmdbId =
      rows[0]?.tmdb_id;
    if (
      !tmdbId ||
      !process.env.TMDB_API_KEY
    ) {
      return res.json({
        key: null,
        site: null,
      });
    }
    const { data } =
      await tmdbGetWithRetry(
        `https://api.themoviedb.org/3/movie/${tmdbId}/videos`,
        {
          params: {
            api_key:
              process.env.TMDB_API_KEY,
          },
          timeout: 8000,
        }
      );
    const trailerVideo =
      (data.results || [])
        .find(
          (video) =>
            video.type ===
              "Trailer" &&
            video.site ===
              "YouTube"
        );
    res.json(
      trailerVideo
        ? {
            key:
              trailerVideo.key,
            site:
              "youtube",
          }
        : {
            key: null,
            site: null,
          }
    );
  } catch (err) {
    console.error(
      "trailer error:",
      err
    );
    res.status(502).json({
      error:
        "tmdb unavailable",
    });
  }
}

async function rateMovie(
  req,
  res
) {
  const movieId =
    Number(req.params.id);
  const { value } =
    req.body;
  if (
    value === undefined ||
    value === null ||
    value < 0.5 ||
    value > 5
  ) {
    return res.status(400).json({
      error:
        "rating must be 0.5-5",
    });
  }
  const rating =
    await Rating.findOneAndUpdate(
      {
        user: req.userId,
        movieId,
      },
      {
        value,
      },
      {
        upsert: true,
        new: true,
      }
    );
  try {
    const {
      triggerRecommenderRetrain,
    } = require(
      "../jobs/recommenderRetrainJob"
    );
    triggerRecommenderRetrain();
  } catch (err) {
    console.error(
      "recommender retrain trigger error:",
      err.message
    );
  }
  res.json({
    movieId,
    value:
      rating.value,
  });
}

async function markWatched(
  req,
  res
) {
  const movieId =
    Number(req.params.id);
  await WatchedEntry.findOneAndUpdate(
    {
      user: req.userId,
      movieId,
    },
    {
      watchedAt:
        new Date(),
    },
    {
      upsert: true,
    }
  );
  res.json({
    movieId,
    watched: true,
  });
}

async function incrementRewatch(
  req,
  res
) {
  const movieId =
    Number(req.params.id);
  const doc =
    await RewatchCount.findOneAndUpdate(
      {
        user: req.userId,
        movieId,
      },
      {
        $inc: {
          count: 1,
        },
      },
      {
        upsert: true,
        new: true,
      }
    );
  res.json({
    movieId,
    count:
      doc.count,
  });
}

async function listReviews(
  req,
  res
) {
  const movieId =
    Number(req.params.id);
  try {
    const reviews =
      await Review.find({
        movieId,
      })
        .sort({
          createdAt: -1,
        })
        .limit(50)
        .populate(
          "user",
          "name avatar"
        );
    res.json(
      reviews.map(
        (review) => ({
          id:
            review._id,
          text:
            review.text,
          rating:
            review.rating,
          createdAt:
            review.createdAt,
          user: {
            id:
              review.user?._id,
            name:
              review.user?.name,
            avatar:
              review.user?.avatar,
          },
        })
      )
    );
  } catch (err) {
    console.error(
      "listReviews error:",
      err
    );
    res.status(500).json({
      error:
        "failed to fetch reviews",
    });
  }
}

async function writeReview(
  req,
  res
) {
  const movieId =
    Number(req.params.id);
  const {
    text,
    rating,
  } = req.body;
  if (
    !text ||
    !text.trim()
  ) {
    return res.status(400).json({
      error:
        "text is required",
    });
  }
  try {
    const review =
      await Review.findOneAndUpdate(
        {
          user: req.userId,
          movieId,
        },
        {
          text:
            text.trim(),
          rating,
        },
        {
          upsert: true,
          new: true,
        }
      );
    res.json(review);
  } catch (err) {
    console.error(
      "writeReview error:",
      err
    );
    res.status(500).json({
      error:
        "failed to write review",
    });
  }
}

async function whyRecommended(
  req,
  res
) {
  const movieId =
    Number(req.params.id);
  try {
    const { data } =
      await recommenderClient.get(
        `/movies/${movieId}/why`,
        {
          params: {
            user_id:
              recommenderUserId(
                req.userId
              ),
          },
        }
      );
    res.json(data);
  } catch (err) {
    console.error(
      "whyRecommended error:",
      err.message
    );
    res.json({
      reasons: [],
      confidence: null,
    });
  }
}

module.exports = {
  topRated,
  mostRated,
  listGenres,
  browse,
  search,
  searchHistory,
  clearSearchHistory,
  getMovie,
  similarMovies,
  trailer,
  watchProviders,
  omdbPoster,
  rateMovie,
  markWatched,
  incrementRewatch,
  listReviews,
  writeReview,
  whyRecommended,
  fetchMoviesByIds,
};