import numpy as np
import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity


def normalize_token(value):
    return str(value).lower().replace(" ", "").strip()


def quality_scores(
    tmdb,
):  # Calculates a baseline quality score for every movie based on TMDB ratings and vote counts.
    n = len(tmdb)
    if "vote_average" not in tmdb.columns or "vote_count" not in tmdb.columns:
        return np.zeros(n, dtype=np.float32)
    avg = pd.to_numeric(tmdb["vote_average"], errors="coerce").fillna(0).values
    cnt = pd.to_numeric(tmdb["vote_count"], errors="coerce").fillna(0).values
    quality = (avg / 10.0) * (cnt / (cnt + 200.0))
    top = quality.max() if n else 0
    if top > 0:
        quality = quality / top
    return quality.astype(np.float32)


def scale(
    values,
):  # Normalizes a NumPy array by dividing all values by the array's maximum
    values = np.asarray(values, dtype=np.float32)
    top = values.max() if values.size else 0
    if top <= 0:
        return np.zeros_like(values)
    return values / top


def director_match_scores(tmdb, favorite_directors):
    tokens = {
        normalize_token(d) for d in (favorite_directors or []) if d and str(d).strip()
    }
    if not tokens or "director" not in tmdb.columns:
        return None
    directors = tmdb["director"].fillna("").map(normalize_token)
    return directors.isin(tokens).values.astype(np.float32)


def genre_match_scores(tmdb, favorite_genres):
    tokens = {
        normalize_token(g) for g in (favorite_genres or []) if g and str(g).strip()
    }
    if not tokens:
        return None
    column = "genres_list" if "genres_list" in tmdb.columns else None
    scores = np.zeros(len(tmdb), dtype=np.float32)
    for pos, value in enumerate(tmdb[column] if column else tmdb["genres"]):
        if isinstance(value, list):
            movie_tokens = {normalize_token(g) for g in value}
        else:
            movie_tokens = {normalize_token(g) for g in str(value or "").split()}
        scores[pos] = len(tokens & movie_tokens) / len(tokens)
    return scores


def recommend_cold_start(
    recommender,
    favorite_movie_ids,
    favorite_genres,
    exclude_ids=None,
    limit=20,
    favorite_directors=None,
):
    exclude_ids = {int(x) for x in (exclude_ids or [])}
    favorite_ids = {int(x) for x in (favorite_movie_ids or [])}
    tmdb = recommender.tmdb
    movie_ids = tmdb["movieId"].astype(int).values

    components = []

    profile_indices = [
        recommender.movie_id_to_content_index[mid]
        for mid in favorite_ids
        if mid in recommender.movie_id_to_content_index
    ]
    if profile_indices:
        profile = np.asarray(recommender.tfidf_matrix[profile_indices].sum(axis=0))
        sims = cosine_similarity(profile, recommender.tfidf_matrix).flatten()
        components.append((0.5, scale(sims)))

    director_scores = director_match_scores(tmdb, favorite_directors)
    if director_scores is not None and director_scores.max() > 0:
        components.append((0.3, director_scores))

    genre_scores = genre_match_scores(tmdb, favorite_genres)
    if genre_scores is not None and genre_scores.max() > 0:
        components.append((0.2, genre_scores))

    quality = quality_scores(tmdb)

    if components:
        total = sum(w for w, _ in components)
        blended = sum(w * v for w, v in components) / total
        final = 0.9 * blended + 0.1 * quality
    else:
        final = quality

    blocked = exclude_ids | favorite_ids
    results = []
    for pos in np.argsort(-final):
        movie_id = int(movie_ids[pos])
        if movie_id in blocked:
            continue
        if final[pos] <= 0:
            break
        results.append(
            {"movieId": movie_id, "content_score": round(float(final[pos]), 3)}
        )
        if len(results) >= limit:
            break

    return results
