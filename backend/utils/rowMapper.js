function mapMovieRow(row) {
  if (!row) return null;
  return {
    id: row.movie_id,
    tmdbId: row.tmdb_id,
    imdbId: row.imdb_id,
    title: row.title,
    tagline: row.tagline,
    overview: row.overview,
    runtime: row.runtime,
    releaseDate: row.release_date,
    genres: row.genres || [],
    director: row.director,
    cast: row.cast_members || [],
    countries: row.countries || [],
    languages: row.languages || [],
    posterPath: row.poster_path || null,
    backdropPath: row.backdrop_path || null,
    avgRating: row.avg_rating ? Number(row.avg_rating) : null,
    numRatings: row.num_ratings,
    voteAverage: row.vote_average ? Number(row.vote_average) : null,
  };
}

module.exports = { mapMovieRow };

//It takes a movie row returned from MySQL and converts it into the movie object format Reel backend/frontend expects.
