CREATE TABLE IF NOT EXISTS movies (
    movie_id INT PRIMARY KEY,
    tmdb_id INT,
    imdb_id VARCHAR(16),
    title TEXT NOT NULL,
    tagline TEXT,
    overview TEXT,
    runtime INT,
    release_date DATE,
    genres JSON,
    director TEXT,
    cast_members JSON,
    countries JSON,
    languages JSON,
    poster_path TEXT,
    avg_rating DECIMAL(3, 2),
    num_ratings INT DEFAULT 0,
    vote_average DECIMAL(3, 1)
);

CREATE INDEX idx_movies_num_ratings ON movies (num_ratings);
CREATE INDEX idx_movies_avg_rating ON movies (avg_rating);
CREATE INDEX idx_movies_title ON movies (title(255));
