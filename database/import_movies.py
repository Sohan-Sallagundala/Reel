import os
import sys

import pandas as pd
import mysql.connector
import json

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "recommender-service"))
from recommender import parse_names, get_top_cast, get_director

DATA_PATH = os.environ.get("ML_PATH", "../recommender-service/data/ml-latest-small/")
TMDB_MOVIES_PATH = os.environ.get(
    "TMDB_MOVIES_PATH", "../recommender-service/data/tmdb_5000_movies.csv"
)
TMDB_CREDITS_PATH = os.environ.get(
    "TMDB_CREDITS_PATH", "../recommender-service/data/tmdb_5000_credits.csv"
)
MYSQL_HOST = os.environ.get("MYSQL_HOST", "localhost")
MYSQL_PORT = int(os.environ.get("MYSQL_PORT", "3306"))
MYSQL_USER = os.environ.get("MYSQL_USER", "root")
MYSQL_PASSWORD = os.environ.get("MYSQL_PASSWORD", "")
MYSQL_DATABASE = os.environ.get("MYSQL_DATABASE", "reel")


def load():
    movies = pd.read_csv(os.path.join(DATA_PATH, "movies.csv"))
    ratings = pd.read_csv(os.path.join(DATA_PATH, "ratings.csv"))
    links = pd.read_csv(os.path.join(DATA_PATH, "links.csv"))

    stats = ratings.groupby("movieId")["rating"].agg(["mean", "count"]).reset_index()
    stats.columns = ["movieId", "avg_rating", "num_ratings"]

    tmdb_movies = pd.read_csv(TMDB_MOVIES_PATH)
    tmdb_credits = pd.read_csv(TMDB_CREDITS_PATH).drop(
        columns=["title"], errors="ignore"
    )
    tmdb = tmdb_movies.merge(
        tmdb_credits, left_on="id", right_on="movie_id", how="inner"
    )

    tmdb["id"] = pd.to_numeric(tmdb["id"], errors="coerce")
    links["tmdbId"] = pd.to_numeric(links["tmdbId"], errors="coerce")
    links_valid = links.dropna(subset=["tmdbId"]).copy()
    links_valid["tmdbId"] = links_valid["tmdbId"].astype(int)
    tmdb = tmdb.dropna(subset=["id"]).copy()
    tmdb["id"] = tmdb["id"].astype(int)

    merged = tmdb.merge(
        links_valid[["movieId", "tmdbId", "imdbId"]],
        left_on="id",
        right_on="tmdbId",
        how="inner",
    )
    merged = merged.drop_duplicates(subset=["movieId"], keep="first").set_index(
        "movieId"
    )

    rows = []
    all_movie_ids = set(movies["movieId"]).union(set(merged.index))

    for movie_id in all_movie_ids:
        ml_row = movies[movies["movieId"] == movie_id]
        ml_title = ml_row.iloc[0]["title"] if not ml_row.empty else None
        ml_genres = ml_row.iloc[0]["genres"].split("|") if not ml_row.empty else []

        stat_row = stats[stats["movieId"] == movie_id]
        avg_rating = (
            round(float(stat_row.iloc[0]["avg_rating"]), 2)
            if not stat_row.empty
            else None
        )
        num_ratings = int(stat_row.iloc[0]["num_ratings"]) if not stat_row.empty else 0

        if movie_id in merged.index:
            r = merged.loc[movie_id]
            imdb_id = f"tt{int(r['imdbId']):07d}" if pd.notna(r.get("imdbId")) else None
            rows.append(
                (
                    int(movie_id),
                    int(r["id"]) if pd.notna(r.get("id")) else None,
                    imdb_id,
                    r.get("title") or ml_title,
                    r.get("tagline") if pd.notna(r.get("tagline")) else None,
                    r.get("overview") if pd.notna(r.get("overview")) else None,
                    int(r["runtime"]) if pd.notna(r.get("runtime")) else None,
                    r.get("release_date") if pd.notna(r.get("release_date")) else None,
                    parse_names(r.get("genres")) or ml_genres,
                    get_director(r.get("crew")),
                    get_top_cast(r.get("cast"), 5),
                    parse_names(r.get("production_countries")),
                    parse_names(r.get("spoken_languages")),
                    r.get("poster_path") if pd.notna(r.get("poster_path")) else None,
                    avg_rating,
                    num_ratings,
                    (
                        float(r["vote_average"])
                        if pd.notna(r.get("vote_average"))
                        else None
                    ),
                )
            )
        else:
            rows.append(
                (
                    int(movie_id),
                    None,
                    None,
                    ml_title,
                    None,
                    None,
                    None,
                    None,
                    ml_genres,
                    None,
                    [],
                    [],
                    [],
                    None,
                    avg_rating,
                    num_ratings,
                    None,
                )
            )

    return rows


def main():
    rows = load()

    conn = mysql.connector.connect(
        host=MYSQL_HOST,
        port=MYSQL_PORT,
        user=MYSQL_USER,
        password=MYSQL_PASSWORD,
        database=MYSQL_DATABASE,
    )
    cur = conn.cursor()

    with open(os.path.join(os.path.dirname(__file__), "schema.sql")) as f:
        for statement in f.read().split(";"):
            statement = statement.strip()
            if statement:
                cur.execute(statement)

    sql = """
        INSERT INTO movies (
            movie_id, tmdb_id, imdb_id, title, tagline, overview, runtime,
            release_date, genres, director, cast_members, countries, languages,
            poster_path, avg_rating, num_ratings, vote_average
        ) VALUES (
            %s, %s, %s, %s, %s, %s, %s,
            %s, %s, %s, %s, %s, %s,
            %s, %s, %s, %s
        )
        ON DUPLICATE KEY UPDATE
            avg_rating = VALUES(avg_rating),
            num_ratings = VALUES(num_ratings)
    """

    converted_rows = []
    for row in rows:
        row = list(row)
        row[8] = json.dumps(row[8] or [])
        row[10] = json.dumps(row[10] or [])
        row[11] = json.dumps(row[11] or [])
        row[12] = json.dumps(row[12] or [])
        converted_rows.append(tuple(row))

    cur.executemany(sql, converted_rows)
    conn.commit()
    cur.close()
    conn.close()
    print(f"Imported {len(rows)} movies into MySQL.")


if __name__ == "__main__":
    main()
