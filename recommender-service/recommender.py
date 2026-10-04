import ast
import numpy as np
import pandas as pd

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.neighbors import NearestNeighbors
from scipy import sparse


RATINGS_FILE = "ml-latest-small/ratings.csv"
LINKS_FILE = "ml-latest-small/links.csv"
MOVIES_FILE = "tmdb_5000_movies.csv"
CREDITS_FILE = "tmdb_5000_credits.csv"


# ============================================================
# DATA LOADING
# ============================================================

def load_ratings(path, split_ratio=0.8, seed=42):
    df = pd.read_csv(path)

    user_ids = df["userId"].unique()
    movie_ids = df["movieId"].unique()

    user_to_idx = {
        uid: i
        for i, uid in enumerate(user_ids)
    }

    movie_to_idx = {
        mid: i
        for i, mid in enumerate(movie_ids)
    }

    idx_to_movie = {
        i: mid
        for mid, i in movie_to_idx.items()
    }

    df["u_idx"] = df["userId"].map(user_to_idx)
    df["i_idx"] = df["movieId"].map(movie_to_idx)

    rng = np.random.default_rng(seed)

    mask = rng.random(len(df)) < split_ratio

    train_df = df[mask].copy()
    test_df = df[~mask].copy()

    train_matrix = np.zeros(
        (len(user_ids), len(movie_ids)),
        dtype=np.float32
    )

    for row in train_df.itertuples():
        train_matrix[row.u_idx, row.i_idx] = row.rating

    return (
        train_matrix,
        train_df,
        test_df,
        user_to_idx,
        movie_to_idx,
        idx_to_movie
    )


# ============================================================
# MATRIX FACTORIZATION
# ============================================================

def train_biased_mf(
    train_matrix,
    num_factors=50,
    learning_rate=0.007,
    regularization=0.02,
    iterations=30
):
    num_users, num_items = train_matrix.shape

    users, items = train_matrix.nonzero()

    num_ratings = len(users)

    global_mean = train_matrix[
        train_matrix > 0
    ].mean()

    rng = np.random.default_rng(42)

    user_factors = rng.normal(
        scale=0.1,
        size=(num_users, num_factors)
    ).astype(np.float32)

    item_factors = rng.normal(
        scale=0.1,
        size=(num_items, num_factors)
    ).astype(np.float32)

    user_bias = np.zeros(
        num_users,
        dtype=np.float32
    )

    item_bias = np.zeros(
        num_items,
        dtype=np.float32
    )

    for iteration in range(iterations):

        total_error = 0.0

        order = np.arange(num_ratings)

        rng.shuffle(order)

        for k in order:

            u = users[k]
            i = items[k]

            rating = train_matrix[u, i]

            pred = (
                global_mean
                + user_bias[u]
                + item_bias[i]
                + np.dot(
                    user_factors[u],
                    item_factors[i]
                )
            )

            error = rating - pred

            total_error += error ** 2

            u_old = user_factors[u].copy()

            user_bias[u] += learning_rate * (
                error
                - regularization * user_bias[u]
            )

            item_bias[i] += learning_rate * (
                error
                - regularization * item_bias[i]
            )

            user_factors[u] += learning_rate * (
                error * item_factors[i]
                - regularization * user_factors[u]
            )

            item_factors[i] += learning_rate * (
                error * u_old
                - regularization * item_factors[i]
            )

        rmse = np.sqrt(
            total_error / num_ratings
        )

        if (
            iteration == 0
            or (iteration + 1) % 5 == 0
        ):
            print(
                f"MF epoch {iteration + 1:02d}/"
                f"{iterations:02d} "
                f"RMSE={rmse:.4f}"
            )

    return (
        user_factors,
        item_factors,
        user_bias,
        item_bias,
        float(global_mean)
    )


# ============================================================
# ITEM-ITEM SIMILARITY
# ============================================================

def compute_item_similarity(
    train_matrix,
    min_common=20,
    shrinkage=50,
    top_k=100
):
    """
    Memory-safe item-item similarity.

    The old implementation built a dense N x N similarity matrix.
    With MovieLens this can consume hundreds of MB and crash a 512 MB
    Render instance. This version keeps only the strongest top-K
    neighbors per movie in a sparse CSR matrix.
    """
    matrix = np.asarray(train_matrix, dtype=np.float32)
    n_items = matrix.shape[1]

    if n_items == 0:
        return sparse.csr_matrix((0, 0), dtype=np.float32)

    # Item vectors: items x users. Center ratings by each user's mean.
    rated_mask = matrix > 0
    user_counts = rated_mask.sum(axis=1).astype(np.float32)
    user_sums = matrix.sum(axis=1, dtype=np.float32)
    user_means = np.divide(
        user_sums,
        user_counts,
        out=np.zeros_like(user_sums),
        where=user_counts > 0
    )

    centered = np.where(
        rated_mask,
        matrix - user_means[:, None],
        0.0
    ).astype(np.float32)

    item_vectors = centered.T
    norms = np.linalg.norm(item_vectors, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    normalized = item_vectors / norms

    # KNN computes only the nearest neighbors instead of a dense matrix.
    neighbors_to_keep = min(
        n_items,
        max(top_k + 1, 50)
    )

    nn = NearestNeighbors(
        n_neighbors=neighbors_to_keep,
        metric="cosine",
        algorithm="brute",
        n_jobs=1
    )
    nn.fit(normalized)
    distances, indices = nn.kneighbors(normalized)

    binary = sparse.csr_matrix(
        rated_mask.T.astype(np.float32)
    )

    rows = []
    cols = []
    data = []

    for item_idx in range(n_items):
        neighbor_idx = indices[item_idx]
        neighbor_dist = distances[item_idx]

        # Exclude the item itself and keep only positive similarity.
        candidates = []
        for neighbor, distance in zip(neighbor_idx, neighbor_dist):
            neighbor = int(neighbor)
            if neighbor == item_idx:
                continue

            similarity = 1.0 - float(distance)
            if similarity <= 0:
                continue

            common = float(
    binary[item_idx].multiply(binary[neighbor]).sum()
)

            if common < min_common:
                continue

            adjusted = similarity * (
                common / (common + shrinkage)
            )

            if adjusted > 0:
                candidates.append((adjusted, neighbor))

        candidates.sort(reverse=True)
        candidates = candidates[:top_k]

        for similarity, neighbor in candidates:
            rows.append(item_idx)
            cols.append(neighbor)
            data.append(np.float32(similarity))

    return sparse.csr_matrix(
        (data, (rows, cols)),
        shape=(n_items, n_items),
        dtype=np.float32
    )

def predict_item_based(
    train_matrix,
    item_similarity,
    u,
    i,
    k=20,
    global_mean=3.5
):
    user_ratings = train_matrix[u]

    rated_mask = user_ratings > 0

    if not rated_mask.any():
        return global_mean

    if sparse.issparse(item_similarity):
        sims = item_similarity.getrow(i)[:, rated_mask].toarray().ravel()
    else:
        sims = item_similarity[i, rated_mask]

    ratings = user_ratings[
        rated_mask
    ]

    positive = sims > 0

    sims = sims[positive]
    ratings = ratings[positive]

    if sims.size == 0:
        return global_mean

    if len(sims) > k:

        top = np.argsort(
            -sims
        )[:k]

        sims = sims[top]
        ratings = ratings[top]

    denom = np.sum(sims)

    if denom < 1e-8:
        return global_mean

    pred = np.dot(
        sims,
        ratings
    ) / denom

    return float(
        np.clip(
            pred,
            0.5,
            5.0
        )
    )


# ============================================================
# USER-USER SIMILARITY
# ============================================================

def compute_user_similarity(
    train_matrix,
    min_common=5,
    shrinkage=20
):
    matrix = train_matrix.astype(
        np.float32
    )

    mask = matrix > 0

    means = np.zeros(
        matrix.shape[0],
        dtype=np.float32
    )

    for u in range(matrix.shape[0]):

        if mask[u].any():

            means[u] = matrix[
                u,
                mask[u]
            ].mean()

    centered = np.where(
        mask,
        matrix - means[:, None],
        0.0
    ).astype(np.float32)

    norms = np.linalg.norm(
        centered,
        axis=1
    )

    norms[norms == 0] = 1e-8

    normalized = (
        centered / norms[:, None]
    )

    sim = (
        normalized @ normalized.T
    )

    common = (
        mask.astype(np.float32)
        @ mask.astype(np.float32).T
    )

    sim[
        common < min_common
    ] = 0.0

    sim *= (
        common
        / (common + shrinkage)
    )

    sim[
        sim < 0
    ] = 0.0

    np.fill_diagonal(
        sim,
        0.0
    )

    return sim.astype(
        np.float32
    )


def predict_user_based(
    train_matrix,
    user_similarity,
    u,
    i,
    k=20,
    global_mean=3.5
):
    item_ratings = train_matrix[:, i]

    rated = item_ratings > 0

    if not rated.any():
        return global_mean

    sims = user_similarity[
        u,
        rated
    ]

    vals = item_ratings[
        rated
    ]

    pos = sims > 0

    sims = sims[pos]
    vals = vals[pos]

    if sims.size == 0:
        return global_mean

    if len(sims) > k:

        top = np.argsort(
            -sims
        )[:k]

        sims = sims[top]
        vals = vals[top]

    denom = sims.sum()

    if denom < 1e-8:
        return global_mean

    return float(
        np.clip(
            np.dot(sims, vals) / denom,
            0.5,
            5.0
        )
    )


# ============================================================
# TMDB HELPERS
# ============================================================

def parse_names(value):

    if pd.isna(value):
        return []

    try:

        data = ast.literal_eval(value)

        if not isinstance(data, list):
            return []

        return [
            item["name"]
            for item in data
            if (
                isinstance(item, dict)
                and "name" in item
            )
        ]

    except (
        ValueError,
        SyntaxError,
        TypeError
    ):
        return []


def get_top_cast(value, n=5):

    names = parse_names(value)

    return names[:n]


def get_director(value):

    if pd.isna(value):
        return ""

    try:

        data = ast.literal_eval(value)

        if not isinstance(data, list):
            return ""

        for person in data:

            if (
                isinstance(person, dict)
                and person.get("job") == "Director"
            ):
                return person.get(
                    "name",
                    ""
                )

    except (
        ValueError,
        SyntaxError,
        TypeError
    ):
        pass

    return ""


# ============================================================
# BUILD TMDB CONTENT MODEL
# ============================================================

def build_content_model(
    movies_file,
    credits_file,
    links_file
):
    """Build the TMDB content model while keeping pandas memory low."""

    # Only load columns actually used by the recommender. The raw TMDB
    # credits file is large, and loading unused columns wastes RAM.
    movies = pd.read_csv(
        movies_file,
        usecols=[
            "id", "title", "genres", "keywords", "overview",
            "runtime", "vote_average", "vote_count"
        ]
    )

    credits = pd.read_csv(
        credits_file,
        usecols=["movie_id", "cast", "crew"]
    )

    links = pd.read_csv(
        links_file,
        usecols=["movieId", "tmdbId"]
    )

    tmdb = movies.merge(
        credits,
        left_on="id",
        right_on="movie_id",
        how="inner"
    )

    del movies, credits

    tmdb["id"] = pd.to_numeric(
        tmdb["id"],
        errors="coerce"
    )

    links["tmdbId"] = pd.to_numeric(
        links["tmdbId"],
        errors="coerce"
    )

    links = links.dropna(subset=["tmdbId"]).copy()
    links["tmdbId"] = links["tmdbId"].astype(np.int32)

    tmdb = tmdb.dropna(subset=["id"]).copy()
    tmdb["id"] = tmdb["id"].astype(np.int32)

    tmdb = tmdb.merge(
        links[["movieId", "tmdbId"]],
        left_on="id",
        right_on="tmdbId",
        how="inner"
    )

    del links

    tmdb["genres"] = tmdb["genres"].apply(parse_names)
    tmdb["keywords"] = tmdb["keywords"].apply(parse_names)
    tmdb["cast"] = tmdb["cast"].apply(lambda x: get_top_cast(x, 5))
    tmdb["director"] = tmdb["crew"].apply(get_director)

    tmdb["overview"] = tmdb["overview"].fillna("")
    tmdb["title"] = tmdb["title"].fillna("")
    tmdb["runtime"] = pd.to_numeric(
        tmdb["runtime"], errors="coerce"
    ).fillna(0).astype(np.float32)
    tmdb["vote_average"] = pd.to_numeric(
        tmdb["vote_average"], errors="coerce"
    ).fillna(0).astype(np.float32)
    tmdb["vote_count"] = pd.to_numeric(
        tmdb["vote_count"], errors="coerce"
    ).fillna(0).astype(np.float32)

    tmdb["genres_list"] = tmdb["genres"].apply(list)

    tmdb["genres"] = tmdb["genres"].apply(
        lambda x: " ".join(name.replace(" ", "") for name in x)
    )
    tmdb["keywords"] = tmdb["keywords"].apply(
        lambda x: " ".join(name.replace(" ", "") for name in x)
    )
    tmdb["cast"] = tmdb["cast"].apply(
        lambda x: " ".join(name.replace(" ", "") for name in x)
    )
    tmdb["director"] = tmdb["director"].apply(
        lambda x: x.replace(" ", "")
    )

    tmdb["content"] = (
        tmdb["overview"] + " "
        + tmdb["genres"] + " " + tmdb["genres"] + " "
        + tmdb["keywords"] + " " + tmdb["keywords"] + " "
        + tmdb["cast"] + " "
        + tmdb["director"] + " " + tmdb["director"]
    ).str.lower().str.strip()

    vectorizer = TfidfVectorizer(
        stop_words="english",
        ngram_range=(1, 2),
        min_df=2,
        sublinear_tf=True
    )

    tfidf_matrix = vectorizer.fit_transform(tmdb["content"])

    tmdb = tmdb.reset_index(drop=True)

    movie_id_to_content_index = {
        int(movie_id): index
        for index, movie_id in enumerate(tmdb["movieId"])
    }

    return tmdb, tfidf_matrix, movie_id_to_content_index


# ============================================================
# NORMALIZATION
# ============================================================

def minmax(values):

    values = np.asarray(
        values,
        dtype=np.float32
    )

    if values.size == 0:
        return values

    low = values.min()
    high = values.max()

    if high - low < 1e-8:

        return np.full_like(
            values,
            0.5,
            dtype=np.float32
        )

    return (
        (values - low)
        / (high - low)
    )


# ============================================================
# HYBRID RECOMMENDER
# ============================================================

class HybridRecommender:

    def __init__(
        self,
        ratings_file=RATINGS_FILE,
        links_file=LINKS_FILE,
        movies_file=MOVIES_FILE,
        credits_file=CREDITS_FILE,
        num_factors=50,
        learning_rate=0.007,
        regularization=0.02,
        mf_iterations=30,
        item_k=20,
        user_k=20,
        min_common=20,
        shrinkage=50,
        mf_weight=0.35,
        item_weight=0.20,
        user_weight=0.20,
        content_weight=0.25
    ):

        print(
            "Loading MovieLens ratings..."
        )

        (
            self.train_matrix,
            self.train_df,
            self.test_df,
            self.user_to_idx,
            self.movie_to_idx,
            self.idx_to_movie
        ) = load_ratings(
            ratings_file
        )

        self.n_users, self.n_items = (
            self.train_matrix.shape
        )

        self.offline_ratings = pd.concat(
            [
                self.train_df[
                    [
                        "userId",
                        "movieId",
                        "rating"
                    ]
                ],
                self.test_df[
                    [
                        "userId",
                        "movieId",
                        "rating"
                    ]
                ]
            ],
            ignore_index=True
        )

        self.global_mean = float(
            self.train_matrix[
                self.train_matrix > 0
            ].mean()
        )

        self.item_k = item_k
        self.user_k = user_k

        total_weight = (
            mf_weight
            + item_weight
            + user_weight
            + content_weight
        )

        self.mf_weight = (
            mf_weight / total_weight
        )

        self.item_weight = (
            item_weight / total_weight
        )

        self.user_weight = (
            user_weight / total_weight
        )

        self.content_weight = (
            content_weight / total_weight
        )

        print(
            "\nTraining biased matrix factorization..."
        )

        (
            self.user_factors,
            self.item_factors,
            self.user_bias,
            self.item_bias,
            self.mf_global_mean
        ) = train_biased_mf(
            self.train_matrix,
            num_factors=num_factors,
            learning_rate=learning_rate,
            regularization=regularization,
            iterations=mf_iterations
        )

        print(
            "\nComputing adjusted item-item similarity..."
        )

        self.item_similarity = (
            compute_item_similarity(
                self.train_matrix,
                min_common=min_common,
                shrinkage=shrinkage,
                top_k=100
            )
        )

        print(
            "\nComputing user-user similarity..."
        )

        self.user_similarity = (
            compute_user_similarity(
                self.train_matrix,
                min_common=5,
                shrinkage=20
            )
        )

        print(
            "\nBuilding TMDB content model..."
        )

        (
            self.tmdb,
            self.tfidf_matrix,
            self.movie_id_to_content_index
        ) = build_content_model(
            movies_file,
            credits_file,
            links_file
        )

        print(
            "\nHybrid recommender ready."
        )


    # ========================================================
    # MATRIX FACTORIZATION SCORES
    # ========================================================

    def mf_scores(
        self,
        user_id,
        candidate_indices
    ):
        u = self.user_to_idx[
            user_id
        ]

        scores = (
            self.mf_global_mean
            + self.user_bias[u]
            + self.item_bias[
                candidate_indices
            ]
            + self.item_factors[
                candidate_indices
            ].dot(
                self.user_factors[u]
            )
        )

        return np.clip(
            scores,
            0.5,
            5.0
        )


    # ========================================================
    # ITEM COLLABORATIVE FILTERING
    # ========================================================

    def item_cf_scores(
        self,
        user_id,
        candidate_indices
    ):
        u = self.user_to_idx[
            user_id
        ]

        return np.array(
            [
                predict_item_based(
                    self.train_matrix,
                    self.item_similarity,
                    u,
                    i,
                    self.item_k,
                    self.global_mean
                )
                for i in candidate_indices
            ],
            dtype=np.float32
        )


    # ========================================================
    # USER COLLABORATIVE FILTERING
    # ========================================================

    def user_cf_scores(
        self,
        user_id,
        candidate_indices
    ):
        u = self.user_to_idx[
            user_id
        ]

        return np.array(
            [
                predict_user_based(
                    self.train_matrix,
                    self.user_similarity,
                    u,
                    i,
                    self.user_k,
                    self.global_mean
                )
                for i in candidate_indices
            ],
            dtype=np.float32
        )


    # ========================================================
    # CONTENT SCORES
    # ========================================================

    def content_scores(
        self,
        user_id,
        candidate_movie_ids
    ):
        u = self.user_to_idx[
            user_id
        ]

        user_history = self.train_df[
            self.train_df["userId"] == user_id
        ]

        liked = user_history[
            user_history["rating"] >= 4.0
        ]

        if liked.empty:

            return np.full(
                len(candidate_movie_ids),
                0.0,
                dtype=np.float32
            )

        profile_indices = [
            self.movie_id_to_content_index[mid]
            for mid in liked["movieId"]
            if mid in self.movie_id_to_content_index
        ]

        if not profile_indices:

            return np.full(
                len(candidate_movie_ids),
                0.0,
                dtype=np.float32
            )

        weights = []

        for _, row in liked.iterrows():

            if (
                row["movieId"]
                in self.movie_id_to_content_index
            ):
                weights.append(
                    max(
                        float(row["rating"]) - 3.0,
                        0.1
                    )
                )

        profile = (
            self.tfidf_matrix[
                profile_indices
            ].multiply(
                np.asarray(
                    weights
                )[:, None]
            ).sum(
                axis=0
            )
        )

        candidate_content_indices = [
            self.movie_id_to_content_index.get(
                int(movie_id),
                -1
            )
            for movie_id in candidate_movie_ids
        ]

        scores = np.zeros(
            len(candidate_movie_ids),
            dtype=np.float32
        )

        valid_positions = [
            pos
            for pos, idx in enumerate(
                candidate_content_indices
            )
            if idx >= 0
        ]

        valid_indices = [
            candidate_content_indices[pos]
            for pos in valid_positions
        ]

        if valid_indices:

            scores[
                valid_positions
            ] = cosine_similarity(
                np.asarray(profile),
                self.tfidf_matrix[
                    valid_indices
                ]
            ).flatten()

        return scores


    # ========================================================
    # USER RECOMMENDATIONS
    # ========================================================

    def recommend_for_user(
        self,
        user_id,
        limit=12,
        weights=None
    ):

        if user_id not in self.user_to_idx:
            return None

        if weights is None:

            weights = (
                self.mf_weight,
                self.item_weight,
                self.user_weight,
                self.content_weight
            )

        mw, iw, uw, cw = weights

        total = (
            mw + iw + uw + cw
        )

        mw /= total
        iw /= total
        uw /= total
        cw /= total

        rated = set(
            self.train_df[
                self.train_df["userId"] == user_id
            ]["i_idx"]
        )

        candidates = np.array(
            [
                i
                for i in range(self.n_items)
                if i not in rated
            ],
            dtype=np.int32
        )

        movie_ids = np.array(
            [
                self.idx_to_movie[int(i)]
                for i in candidates
            ]
        )

        mf = self.mf_scores(
            user_id,
            candidates
        )

        item = self.item_cf_scores(
            user_id,
            candidates
        )

        user = self.user_cf_scores(
            user_id,
            candidates
        )

        content = self.content_scores(
            user_id,
            movie_ids
        )

        hybrid = (
            mw * minmax(mf)
            + iw * minmax(item)
            + uw * minmax(user)
            + cw * minmax(content)
        )

        order = np.argsort(
            -hybrid
        )[:limit]

        return pd.DataFrame(
            [
                {
                    "movieId": int(
                        movie_ids[p]
                    ),
                    "mf_score": round(
                        float(mf[p]),
                        3
                    ),
                    "item_cf_score": round(
                        float(item[p]),
                        3
                    ),
                    "user_cf_score": round(
                        float(user[p]),
                        3
                    ),
                    "content_score": round(
                        float(content[p]),
                        3
                    ),
                    "hybrid_score": round(
                        float(hybrid[p]),
                        4
                    )
                }
                for p in order
            ]
        )


    # ========================================================
    # NEW: TOP 3 SIMILAR MOVIES
    # ========================================================

    def similar_movies(
        self,
        movie_id,
        limit=3,
        item_weight=0.70,
        content_weight=0.30
    ):
        """
        Return movies similar to a given movie.

        Uses a hybrid similarity made from:

        70% MovieLens item-item similarity
        30% TMDB content similarity
        """

        movie_id = int(movie_id)

        limit = max(
            1,
            int(limit)
        )

        candidates = {}


        # ----------------------------------------------------
        # 1. MovieLens item-item similarity
        # ----------------------------------------------------

        if movie_id in self.movie_to_idx:

            source_idx = (
                self.movie_to_idx[movie_id]
            )

            row = self.item_similarity.getrow(source_idx)
            for idx, score in zip(row.indices, row.data):
                idx = int(idx)
                if idx not in self.idx_to_movie:
                    continue

                candidate_id = int(self.idx_to_movie[idx])
                if candidate_id == movie_id:
                    continue

                score = float(score)
                if score <= 0:
                    continue

                candidates[candidate_id] = {
                    "item_score": score,
                    "content_score": 0.0
                }


        # ----------------------------------------------------
        # 2. TMDB content similarity
        # ----------------------------------------------------

        if movie_id in self.movie_id_to_content_index:

            source_content_idx = (
                self.movie_id_to_content_index[
                    movie_id
                ]
            )

            source_vector = (
                self.tfidf_matrix[
                    source_content_idx
                ]
            )

            content_similarities = (
                cosine_similarity(
                    source_vector,
                    self.tfidf_matrix
                ).flatten()
            )

            for idx, score in enumerate(
                content_similarities
            ):

                score = float(score)

                if score <= 0:
                    continue

                candidate_id = int(
                    self.tmdb.iloc[idx][
                        "movieId"
                    ]
                )

                if candidate_id == movie_id:
                    continue

                if candidate_id not in candidates:

                    candidates[
                        candidate_id
                    ] = {
                        "item_score": 0.0,
                        "content_score": score
                    }

                else:

                    candidates[
                        candidate_id
                    ]["content_score"] = score


        # ----------------------------------------------------
        # 3. Movie not found
        # ----------------------------------------------------

        if not candidates:
            return None


        # ----------------------------------------------------
        # 4. Calculate hybrid similarity
        # ----------------------------------------------------

        results = []

        for candidate_id, scores in (
            candidates.items()
        ):

            item_score = float(
                scores["item_score"]
            )

            content_score = float(
                scores["content_score"]
            )

            similarity = (
                item_weight * item_score
                + content_weight * content_score
            )

            results.append(
                {
                    "movieId": int(
                        candidate_id
                    ),
                    "similarity": round(
                        float(similarity),
                        4
                    )
                }
            )


        # ----------------------------------------------------
        # 5. Highest similarity first
        # ----------------------------------------------------

        results.sort(
            key=lambda x: x["similarity"],
            reverse=True
        )

        return results[:limit]


    # ========================================================
    # WATCHLIST RECOMMENDATIONS
    # ========================================================

    def recommend_from_movies(
        self,
        movie_ids,
        limit=10,
        exclude=None
    ):

        exclude = set(
            exclude or []
        )

        valid = [
            int(mid)
            for mid in movie_ids
            if (
                int(mid)
                in self.movie_id_to_content_index
            )
        ]

        if not valid:
            return pd.DataFrame()

        src = [
            self.movie_id_to_content_index[mid]
            for mid in valid
        ]

        profile = (
            self.tfidf_matrix[src]
            .mean(axis=0)
        )

        sims = cosine_similarity(
            profile,
            self.tfidf_matrix
        ).flatten()

        pairs = []

        for idx, score in enumerate(
            sims
        ):

            mid = int(
                self.tmdb.iloc[idx][
                    "movieId"
                ]
            )

            if (
                mid in exclude
                or mid in valid
                or score <= 0
            ):
                continue

            pairs.append(
                (
                    mid,
                    float(score)
                )
            )

        pairs.sort(
            key=lambda x: -x[1]
        )

        return pd.DataFrame(
            [
                {
                    "movieId": mid,
                    "content_score": round(
                        score,
                        4
                    ),
                    "hybrid_score": round(
                        score,
                        4
                    )
                }
                for mid, score in pairs[:limit]
            ]
        )


    def recommend_from_signals(
        self,
        signals,
        genres=None,
        directors=None,
        exclude=None,
        limit=20,
        half_life_days=45.0
    ):
        exclude = {int(x) for x in (exclude or [])}
        weights = {}
        behavior_ids = set()
        anchor_id = None
        anchor_weight = 0.0

        for signal in signals or []:
            try:
                movie_id = int(signal["movieId"])
            except (KeyError, TypeError, ValueError):
                continue

            kind = signal.get("kind", "watched")
            rating = signal.get("rating")
            days = max(float(signal.get("daysAgo") or 0), 0.0)
            decay = max(0.5 ** (days / half_life_days), 0.15)

            if kind == "favorite":
                weight = 2.0
            elif rating is not None:
                if float(rating) < 3.0:
                    continue
                weight = max(float(rating) - 2.5, 0.25) * decay
            else:
                weight = decay

            weights[movie_id] = weights.get(movie_id, 0.0) + weight

            if kind != "favorite":
                behavior_ids.add(movie_id)
                if weights[movie_id] > anchor_weight:
                    anchor_weight = weights[movie_id]
                    anchor_id = movie_id

        n = len(self.tmdb)
        movie_ids = self.tmdb["movieId"].astype(int).values

        def scale(values):
            values = np.asarray(values, dtype=np.float32)
            top = values.max() if values.size else 0.0
            if top <= 0:
                return np.zeros_like(values)
            return values / top

        content = np.zeros(n, dtype=np.float32)
        profile_items = [
            (self.movie_id_to_content_index[m], w)
            for m, w in weights.items()
            if m in self.movie_id_to_content_index
        ]
        if profile_items:
            idxs = [i for i, _ in profile_items]
            ws = np.asarray([w for _, w in profile_items], dtype=np.float32)
            profile = np.asarray(
                self.tfidf_matrix[idxs].multiply(ws[:, None]).sum(axis=0)
            )
            content = cosine_similarity(
                profile,
                self.tfidf_matrix
            ).flatten().astype(np.float32)

        cf = np.zeros(n, dtype=np.float32)
        cf_items = [
            (self.movie_to_idx[m], w)
            for m, w in weights.items()
            if m in self.movie_to_idx
        ]
        if cf_items:
            vec = np.zeros(self.n_items, dtype=np.float32)
            for i, w in cf_items:
                row = self.item_similarity.getrow(i)
                if row.nnz:
                    vec[row.indices] += float(w) * row.data
            positions = np.asarray(
                [self.movie_to_idx.get(int(m), -1) for m in movie_ids]
            )
            valid = positions >= 0
            cf[valid] = vec[positions[valid]]

        director_tokens = {
            str(d).lower().replace(" ", "")
            for d in (directors or [])
            if d and str(d).strip()
        }
        if director_tokens:
            director_match = (
                self.tmdb["director"]
                .fillna("")
                .str.lower()
                .isin(director_tokens)
                .values
                .astype(np.float32)
            )
        else:
            director_match = np.zeros(n, dtype=np.float32)

        genre_tokens = {
            str(g).lower().replace(" ", "")
            for g in (genres or [])
            if g and str(g).strip()
        }
        genre_match = np.zeros(n, dtype=np.float32)
        if genre_tokens:
            for pos, value in enumerate(self.tmdb["genres_list"]):
                if isinstance(value, list):
                    movie_tokens = {
                        str(g).lower().replace(" ", "")
                        for g in value
                    }
                    genre_match[pos] = (
                        len(genre_tokens & movie_tokens)
                        / len(genre_tokens)
                    )

        prior = 0.6 * director_match + 0.4 * genre_match

        quality = np.zeros(n, dtype=np.float32)
        if (
            "vote_average" in self.tmdb.columns
            and "vote_count" in self.tmdb.columns
        ):
            avg = pd.to_numeric(
                self.tmdb["vote_average"],
                errors="coerce"
            ).fillna(0).values
            cnt = pd.to_numeric(
                self.tmdb["vote_count"],
                errors="coerce"
            ).fillna(0).values
            quality = scale((avg / 10.0) * (cnt / (cnt + 200.0)))

        confidence = min(len(behavior_ids) / 8.0, 1.0)
        w_cf = 0.4 * confidence
        w_content = 0.5
        w_prior = 0.1 + 0.4 * (1.0 - confidence)

        blended = (
            w_cf * scale(cf)
            + w_content * scale(content)
            + w_prior * scale(prior)
        )

        has_taste = bool(weights) or bool(director_tokens) or bool(genre_tokens)
        final = (0.92 * blended + 0.08 * quality) if has_taste else quality

        blocked = exclude | set(weights.keys())
        results = []
        for pos in np.argsort(-final):
            movie_id = int(movie_ids[pos])
            if movie_id in blocked:
                continue
            if final[pos] <= 0:
                break
            results.append(
                {
                    "movieId": movie_id,
                    "score": round(float(final[pos]), 4)
                }
            )
            if len(results) >= limit:
                break

        if not has_taste:
            mode = "popular"
        elif not behavior_ids:
            mode = "onboarding"
        elif confidence < 1.0:
            mode = "blended"
        else:
            mode = "personal"

        return {
            "mode": mode,
            "anchorMovieId": anchor_id,
            "results": results
        }


    # ========================================================
    # LIVE RETRAINING
    # ========================================================

    def retrain_with_live_ratings(
        self,
        live_ratings
    ):

        if live_ratings is None:
            live_ratings = []

        base = (
            self.offline_ratings.copy()
        )

        live = pd.DataFrame(
            live_ratings
        )

        if not live.empty:

            live = live.rename(
                columns={
                    "value": "rating"
                }
            )

            live = live[
                [
                    c
                    for c in [
                        "userId",
                        "movieId",
                        "rating"
                    ]
                    if c in live.columns
                ]
            ]

            live = live.dropna(
                subset=[
                    "userId",
                    "movieId",
                    "rating"
                ]
            )

            live["rating"] = (
                live["rating"]
                .astype(float)
            )

            live["movieId"] = (
                live["movieId"]
                .astype(int)
            )

            live["userId"] = (
                live["userId"]
                .astype(int)
            )

            combined = pd.concat(
                [
                    base,
                    live
                ],
                ignore_index=True
            )

            combined = (
                combined.drop_duplicates(
                    [
                        "userId",
                        "movieId"
                    ],
                    keep="last"
                )
            )

        else:

            combined = base

        users = (
            combined["userId"]
            .unique()
        )

        movies = (
            combined["movieId"]
            .unique()
        )

        self.user_to_idx = {
            u: i
            for i, u in enumerate(users)
        }

        self.movie_to_idx = {
            m: i
            for i, m in enumerate(movies)
        }

        self.idx_to_movie = {
            i: m
            for m, i in self.movie_to_idx.items()
        }

        combined["u_idx"] = (
            combined["userId"]
            .map(self.user_to_idx)
        )

        combined["i_idx"] = (
            combined["movieId"]
            .map(self.movie_to_idx)
        )

        self.train_df = combined.copy()

        self.test_df = (
            combined.iloc[0:0]
            .copy()
        )

        self.train_matrix = np.zeros(
            (
                len(users),
                len(movies)
            ),
            dtype=np.float32
        )

        for row in combined.itertuples():

            self.train_matrix[
                row.u_idx,
                row.i_idx
            ] = row.rating

        self.n_users, self.n_items = (
            self.train_matrix.shape
        )

        (
            self.user_factors,
            self.item_factors,
            self.user_bias,
            self.item_bias,
            self.mf_global_mean
        ) = train_biased_mf(
            self.train_matrix
        )

        self.item_similarity = (
            compute_item_similarity(
                self.train_matrix,
                min_common=20,
                shrinkage=50,
                top_k=100
            )
        )

        self.user_similarity = (
            compute_user_similarity(
                self.train_matrix,
                min_common=5,
                shrinkage=20
            )
        )

        print(
            f"Live model retrained with "
            f"{len(live)} live ratings"
        )


    # ========================================================
    # EXPLANATIONS
    # ========================================================

    def explain_recommendation(
        self,
        user_id,
        movie_id
    ):

        if (
            user_id not in self.user_to_idx
            or movie_id not in self.movie_to_idx
        ):
            return None

        idx = self.movie_to_idx[
            movie_id
        ]

        mf = float(
            self.mf_scores(
                user_id,
                np.array([idx])
            )[0]
        )

        item = float(
            self.item_cf_scores(
                user_id,
                np.array([idx])
            )[0]
        )

        user = float(
            self.user_cf_scores(
                user_id,
                np.array([idx])
            )[0]
        )

        content = float(
            self.content_scores(
                user_id,
                np.array([movie_id])
            )[0]
        )

        info = self.tmdb[
            self.tmdb["movieId"] == movie_id
        ]

        row = (
            info.iloc[0]
            if not info.empty
            else None
        )

        reasons = []

        history = self.train_df[
            self.train_df["userId"] == user_id
        ]

        liked = history[
            history["rating"] >= 4
        ]

        if not liked.empty:

            similar_liked = []

            if (
                row is not None
                and movie_id
                in self.movie_id_to_content_index
            ):

                target = (
                    self.movie_id_to_content_index[
                        movie_id
                    ]
                )

                liked_valid = [
                    self.movie_id_to_content_index[m]
                    for m in liked["movieId"]
                    if (
                        m
                        in self.movie_id_to_content_index
                    )
                ]

                if liked_valid:

                    ss = cosine_similarity(
                        self.tfidf_matrix[target],
                        self.tfidf_matrix[
                            liked_valid
                        ]
                    ).flatten()

                    best = int(
                        np.argmax(ss)
                    )

                    valid_liked_movies = [
                        int(m)
                        for m in liked[
                            "movieId"
                        ]
                        if (
                            m
                            in self.movie_id_to_content_index
                        )
                    ]

                    if (
                        best
                        < len(valid_liked_movies)
                    ):

                        best_mid = (
                            valid_liked_movies[
                                best
                            ]
                        )

                        similar_liked.append(
                            best_mid
                        )

            if similar_liked:

                lm = similar_liked[0]

                rating_row = history[
                    history["movieId"] == lm
                ]

                if not rating_row.empty:

                    lr = float(
                        rating_row[
                            "rating"
                        ].iloc[0]
                    )

                    liked_info = self.tmdb[
                        self.tmdb[
                            "movieId"
                        ] == lm
                    ]

                    if not liked_info.empty:
                        ltitle = liked_info[
                            "title"
                        ].iloc[0]
                    else:
                        ltitle = str(lm)

                    reasons.append(
                        f"You rated "
                        f"{ltitle} "
                        f"{lr:.1f}★"
                    )

        if row is not None:

            director = row.get(
                "director",
                ""
            )

            if director:

                reasons.append(
                    "You may like films "
                    f"directed by {director}"
                )

            gl = row.get(
                "genres_list",
                []
            )

            if (
                isinstance(gl, list)
                and gl
            ):

                reasons.append(
                    "Matches genres: "
                    + ", ".join(gl[:3])
                )

        if content > 0:

            reasons.append(
                f"{round(content * 100)}% "
                "TMDB content similarity"
            )

        if user > 0:

            reasons.append(
                "Users with similar taste "
                f"scored it {user:.2f}/5 "
                "on average"
            )

        reasons.append(
            f"MF predicted {mf:.2f}/5 "
            f"and item-CF predicted "
            f"{item:.2f}/5"
        )

        all_scores = (
            self.recommend_for_user(
                user_id,
                limit=self.n_items
            )
        )

        confidence = None

        if (
            all_scores is not None
            and not all_scores.empty
        ):

            matches = all_scores[
                all_scores.movieId == movie_id
            ]

            if not matches.empty:

                hs = float(
                    matches[
                        "hybrid_score"
                    ].iloc[0]
                )

                confidence = round(
                    min(
                        max(
                            hs * 100,
                            0
                        ),
                        99
                    ),
                    1
                )

        return {
            "movieId": movie_id,
            "title": (
                row["title"]
                if row is not None
                else str(movie_id)
            ),
            "reasons": reasons[:6],
            "confidence": confidence,
            "signals": {
                "mf": round(
                    mf,
                    3
                ),
                "item_cf": round(
                    item,
                    3
                ),
                "user_cf": round(
                    user,
                    3
                ),
                "content": round(
                    content,
                    3
                )
            }
        }


# ============================================================
# DIRECT TEST
# ============================================================

if __name__ == "__main__":

    recommender = HybridRecommender()

    USER_ID = 1

    recommendations = (
        recommender.recommend_for_user(
            USER_ID,
            limit=12
        )
    )

    print(
        "\nTop Hybrid Recommendations:\n"
    )

    print(
        recommendations.to_string(
            index=False
        )
    )

    # Test similar movies
    TEST_MOVIE_ID = 81847

    print(
        f"\nTop 3 Similar Movies "
        f"for {TEST_MOVIE_ID}:\n"
    )

    similar = (
        recommender.similar_movies(
            TEST_MOVIE_ID,
            limit=3
        )
    )

    print(similar)

    if (
        recommendations is not None
        and not recommendations.empty
    ):

        movie_id = int(
            recommendations.iloc[0][
                "movieId"
            ]
        )

        print(
            "\nExplanation:\n"
        )

        print(
            recommender.explain_recommendation(
                USER_ID,
                movie_id
            )
        )