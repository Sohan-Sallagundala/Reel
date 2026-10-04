import os
import random
from datetime import date
import threading
import traceback

from flask import Flask, jsonify, request
from flask_cors import CORS

from recommender import HybridRecommender
from cold_start import recommend_cold_start


app = Flask(__name__)
CORS(app)


# --------------------------------------------------
# Configuration
# --------------------------------------------------

DATA_PATH = os.environ.get(
    "ML_PATH",
    "./data/ml-latest-small/"
)

TMDB_MOVIES_PATH = os.environ.get(
    "TMDB_MOVIES_PATH",
    "./data/tmdb_5000_movies.csv"
)

TMDB_CREDITS_PATH = os.environ.get(
    "TMDB_CREDITS_PATH",
    "./data/tmdb_5000_credits.csv"
)

SERVICE_TOKEN = os.environ.get(
    "RECOMMENDER_SERVICE_TOKEN",
    ""
)


# --------------------------------------------------
# Global state
# --------------------------------------------------

recommender = None
load_error = None

# Used to prevent two retraining operations
# from happening at the same time.
retrain_lock = threading.Lock()


# --------------------------------------------------
# Load recommender model
# --------------------------------------------------

def load_model():
    global recommender, load_error

    try:
        print("Loading recommender model...")

        recommender = HybridRecommender(
            ratings_file=os.path.join(
                DATA_PATH,
                "ratings.csv"
            ),
            links_file=os.path.join(
                DATA_PATH,
                "links.csv"
            ),
            movies_file=TMDB_MOVIES_PATH,
            credits_file=TMDB_CREDITS_PATH,
        )

        print("Hybrid recommender ready.")

    except Exception as exc:
        load_error = f"{type(exc).__name__}: {exc}"

        print("Failed to load recommender model:")
        traceback.print_exc()


# IMPORTANT:
# Load synchronously before Gunicorn starts
# serving requests.
#
# Previously this was running in a background thread,
# which could cause requests to reach a worker while
# recommender was still None.
load_model()


# --------------------------------------------------
# Authentication / model readiness
# --------------------------------------------------

@app.before_request
def check_token():

    # Health endpoint is always accessible.
    if request.path == "/health":
        return

    # Optional service-token protection.
    if SERVICE_TOKEN:
        provided_token = request.headers.get(
            "X-Service-Token"
        )

        if provided_token != SERVICE_TOKEN:
            return jsonify({
                "error": "unauthorized"
            }), 401

    # Model failed completely.
    if load_error:
        return jsonify({
            "error": "model failed to load",
            "detail": load_error
        }), 500

    # Normally this should never happen now because
    # load_model() runs before requests are served.
    if recommender is None:
        return jsonify({
            "error": "model loading"
        }), 503


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def parse_ids(raw):
    if not raw:
        return []

    return [
        int(x)
        for x in raw.split(",")
        if x.strip().isdigit()
    ]


# --------------------------------------------------
# Health
# --------------------------------------------------

@app.route("/health")
def health():

    if load_error:
        return jsonify({
            "status": "error",
            "detail": load_error
        }), 500

    if recommender is None:
        return jsonify({
            "status": "loading"
        }), 200

    return jsonify({
        "status": "ok",
        "movies_loaded": recommender.n_items
    })


# --------------------------------------------------
# Personalized recommendations
# --------------------------------------------------

@app.route("/recommend/<int:user_id>")
def recommend(user_id):

    limit = int(
        request.args.get("limit", 20)
    )

    exclude = set(
        parse_ids(
            request.args.get("exclude")
        )
    )

    results_df = recommender.recommend_for_user(
        user_id,
        limit=limit + len(exclude)
    )

    if results_df is None:
        return jsonify({
            "cold_start": True,
            "results": []
        }), 200

    output = [
        {
            "movieId": int(row["movieId"]),
            "score": float(row["hybrid_score"])
        }
        for _, row in results_df.iterrows()
        if int(row["movieId"]) not in exclude
    ][:limit]

    return jsonify({
        "cold_start": False,
        "results": output
    })


# --------------------------------------------------
# Cold-start recommendations
# --------------------------------------------------

@app.route(
    "/recommend/cold-start",
    methods=["POST"]
)
def cold_start():

    body = request.get_json(force=True)

    favorite_movie_ids = body.get(
        "favoriteMovieIds",
        []
    )

    favorite_genres = body.get(
        "favoriteGenres",
        []
    )

    exclude = body.get(
        "exclude",
        []
    )

    limit = int(
        body.get("limit", 20)
    )

    results = recommend_cold_start(
        recommender,
        favorite_movie_ids,
        favorite_genres,
        exclude,
        limit
    )

    return jsonify({
        "results": results
    })


# --------------------------------------------------
# Mood recommendations
# --------------------------------------------------

@app.route(
    "/recommend/mood",
    methods=["POST"]
)
def mood_recommend():

    body = request.get_json(force=True)

    user_id = body.get("userId")

    genres = set(
        g.lower().replace(" ", "")
        for g in body.get("genres", [])
    )

    max_runtime = body.get(
        "maxRuntime"
    )

    exclude = set(
        body.get("exclude", [])
    )

    # Personalized candidate pool
    if (
        user_id
        and user_id in recommender.user_to_idx
    ):

        base_df = recommender.recommend_for_user(
            user_id,
            limit=200
        )

        candidate_ids = [
            int(row["movieId"])
            for _, row in base_df.iterrows()
        ]

    else:

        candidate_ids = list(
            recommender.movie_id_to_content_index.keys()
        )

        random.shuffle(candidate_ids)

        candidate_ids = candidate_ids[:200]

    filtered = []

    for movie_id in candidate_ids:

        if movie_id in exclude:
            continue

        content_idx = (
            recommender
            .movie_id_to_content_index
            .get(movie_id)
        )

        if content_idx is None:
            continue

        row = recommender.tmdb.iloc[
            content_idx
        ]

        movie_genres = set(
            g.lower()
            for g in row.get(
                "genres",
                ""
            ).split()
        )

        if genres and not genres.intersection(
            movie_genres
        ):
            continue

        if (
            max_runtime
            and row.get("runtime")
            and row["runtime"] > max_runtime
        ):
            continue

        filtered.append(movie_id)

    if not filtered:
        filtered = candidate_ids

    pick = (
        random.choice(filtered[:20])
        if filtered
        else None
    )

    return jsonify({
        "movieId": pick
    })


# --------------------------------------------------
# Similar movies
# --------------------------------------------------

@app.route(
    "/movies/<int:movie_id>/similar"
)
def similar_movies(movie_id):

    limit = int(
        request.args.get("limit", 3)
    )

    results = recommender.similar_movies(
        movie_id,
        limit=limit,
        item_weight=0.70,
        content_weight=0.30
    )

    if results is None:
        return jsonify({
            "error": "movie not found"
        }), 404

    return jsonify(results)


# --------------------------------------------------
# Recommendation explanation
# --------------------------------------------------

@app.route(
    "/movies/<int:movie_id>/why"
)
def why_recommend(movie_id):

    user_id = request.args.get(
        "user_id",
        type=int
    )

    if (
        not user_id
        or user_id not in recommender.user_to_idx
    ):
        return jsonify({
            "reasons": [],
            "confidence": None
        })

    explanation = (
        recommender.explain_recommendation(
            user_id,
            movie_id
        )
    )

    if not explanation:
        return jsonify({
            "reasons": [],
            "confidence": None
        })

    scores_df = (
        recommender.recommend_for_user(
            user_id,
            limit=recommender.n_items
        )
    )

    confidence = None

    if scores_df is not None:

        match = scores_df[
            scores_df["movieId"] == movie_id
        ]

        if not match.empty:

            confidence = round(
                min(
                    float(
                        match.iloc[0][
                            "hybrid_score"
                        ]
                    ) * 100,
                    99
                ),
                1
            )

    explanation["confidence"] = confidence

    return jsonify(explanation)


# --------------------------------------------------
# User taste profile
# --------------------------------------------------

@app.route(
    "/users/<int:user_id>/taste-profile"
)
def taste_profile(user_id):

    if user_id not in recommender.user_to_idx:
        return jsonify({
            "error": "not found"
        }), 404

    history = recommender.train_df[
        recommender.train_df["userId"] == user_id
    ]

    return jsonify({
        "total_ratings": int(
            len(history)
        ),

        "avg_given_rating": (
            round(
                float(
                    history["rating"].mean()
                ),
                2
            )
            if len(history)
            else None
        )
    })


# --------------------------------------------------
# Movie of the day
# --------------------------------------------------

@app.route(
    "/movies/of-the-day/<int:user_id>"
)
def movie_of_the_day(user_id):

    exclude = set(
        parse_ids(
            request.args.get("exclude")
        )
    )

    seed = (
        int(
            date.today().strftime("%Y%m%d")
        )
        + user_id
    )

    rng = random.Random(seed)

    if user_id in recommender.user_to_idx:

        results_df = (
            recommender.recommend_for_user(
                user_id,
                limit=30
            )
        )

        candidates = [
            int(row["movieId"])
            for _, row in results_df.iterrows()
            if int(row["movieId"]) not in exclude
        ]

    else:

        candidates = [
            movie_id
            for movie_id
            in recommender.movie_id_to_content_index.keys()
            if movie_id not in exclude
        ]

    if not candidates:
        return jsonify({
            "movieId": None
        })

    pool = (
        candidates[:15]
        if len(candidates) >= 15
        else candidates
    )

    return jsonify({
        "movieId": rng.choice(pool)
    })


# --------------------------------------------------
# Watchlist recommendations
# --------------------------------------------------

@app.route(
    "/recommend/watchlist",
    methods=["POST"]
)
def watchlist_recommend():

    body = request.get_json(
        force=True
    )

    ids = body.get(
        "movieIds",
        []
    )

    exclude = set(
        body.get(
            "exclude",
            []
        )
    )

    limit = int(
        body.get(
            "limit",
            10
        )
    )

    df = recommender.recommend_from_movies(
        ids,
        limit=limit,
        exclude=exclude
    )

    results = [
        {
            "movieId": int(row["movieId"]),
            "score": float(row["hybrid_score"])
        }
        for _, row in df.iterrows()
    ]

    return jsonify({
        "results": results
    })


# --------------------------------------------------
# Random recommendation
# --------------------------------------------------

@app.route(
    "/recommend/random",
    methods=["POST"]
)
def random_recommend():

    body = request.get_json(
        force=True
    )

    exclude = set(
        body.get(
            "exclude",
            []
        )
    )

    pool = [
        int(movie_id)
        for movie_id
        in recommender.movie_to_idx.keys()
        if int(movie_id) not in exclude
    ]

    return jsonify({
        "movieId": (
            random.choice(pool)
            if pool
            else None
        )
    })


# --------------------------------------------------
# Retrain
# --------------------------------------------------

@app.route(
    "/retrain",
    methods=["POST"]
)
def retrain():

    body = request.get_json(
        force=True
    )

    live = body.get(
        "ratings",
        []
    )

    with retrain_lock:

        recommender.retrain_with_live_ratings(
            live
        )

    return jsonify({
        "ok": True,
        "users": recommender.n_users,
        "movies": recommender.n_items,
        "liveRatings": len(live)
    })


# --------------------------------------------------
# Local development
# --------------------------------------------------

if __name__ == "__main__":

    app.run(
        debug=False,
        port=int(
            os.environ.get(
                "PORT",
                5001
            )
        ),
        host="0.0.0.0"
    )