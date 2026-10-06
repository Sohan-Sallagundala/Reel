# 🎬 Reel

A full-stack movie discovery and recommendation platform built with React, Node.js, MySQL, MongoDB, and a Python-based hybrid recommendation engine.

Reel lets users discover movies, search and explore titles, view detailed movie information, rate and review films, track watched movies and rewatches, manage watchlists, and receive personalized recommendations based on their activity and movie preferences.

## 🌐 Live Demo

**Frontend:**  
https://reel-umber.vercel.app/

**Backend API:**  
https://reel-82vu.onrender.com/

**Recommendation Service:**  
https://reel-recommender-e5mo.onrender.com/

---

## ✨ Features

### 🎥 Movie Discovery

- Browse thousands of movies
- Search movies by title
- Explore top-rated movies
- View movie details
- View posters, ratings, genres, runtime, release date, cast, directors, and plot
- Watch trailers
- Check streaming availability in India
- Discover similar movies

### 🤖 Personalized Recommendations

Reel uses a hybrid recommendation engine combining multiple recommendation approaches:

- User-based collaborative filtering
- Item-based collaborative filtering
- Matrix factorization
- User and item bias terms
- Content-based recommendations
- Movie genre and metadata signals
- Hybrid recommendation scoring
- Cold-start recommendations
- Mood-based recommendations
- Random movie recommendations
- Similar movie recommendations

The recommendation service is implemented separately in Python using Flask.

### ⭐ Ratings & Reviews

Users can:

- Rate movies
- Write reviews
- View community ratings
- View other users' reviews
- Mark movies as watched

### 🔁 Rewatch Tracking

Reel tracks repeated watches and provides aggregate information such as:

- Number of users who rewatched a movie
- Median rewatch count
- Individual user's rewatch count

### 📋 Watchlists

Users can:

- Create watchlists
- Add movies to watchlists
- Remove movies
- View their watchlists
- Access individual watchlist pages
- Keep watchlists private or public

### 👤 User Accounts

- Account registration
- Login/logout
- JWT authentication
- Protected routes
- Personalized user experience
- User profiles
- Followers and following

### 🔎 Search & Exploration

- Movie search
- Browse movies
- Genre-based discovery
- Runtime-based recommendations
- Mood-based movie selection
- Similar movie discovery

### 🏠 Public Movie Discovery

The home page is accessible without signing in.

Logged-out users can browse:

- Classics
- Top-rated movies
- All-time favorites

Personalized features require authentication.

---

## 🧠 Recommendation Engine

The recommendation system is one of the core parts of Reel.

### Architecture

```text
                    User Activity
                         │
          ┌──────────────┼──────────────┐
          │              │              │
       Ratings         Watched        Rewatches
          │              │              │
          └──────────────┼──────────────┘
                         ↓
                Recommendation Engine
                         │
        ┌────────────────┼────────────────┐
        │                │                │
   User-Based        Item-Based      Content-Based
   Collaborative     Collaborative    Filtering
        │                │                │
        └────────────────┼────────────────┘
                         ↓
                 Matrix Factorization
                         │
                  User / Item Bias
                         │
                         ↓
                 Hybrid Recommendation
                         │
                         ↓
                  Recommended Movies
```

### Recommendation Approaches

#### Collaborative Filtering

Reel uses both:

- User-user similarity
- Item-item similarity

These identify patterns between users and movies.

#### Matrix Factorization

The recommender uses matrix factorization to learn latent user and movie representations from rating data.

The model includes:

- User latent factors
- Item latent factors
- Global mean
- User bias
- Item bias
- Regularization

#### Content-Based Filtering

Movie metadata is used to calculate movie similarity based on information such as:

- Genres
- Movie metadata
- Titles
- Directors
- Other available movie attributes

#### Hybrid Recommendations

The final recommendation system combines multiple signals instead of relying on a single algorithm.

This allows Reel to use both:

- What similar users liked
- What similar movies look like
- What the current user has previously liked

---

## 🏗️ System Architecture

```text
                         ┌─────────────────┐
                         │     Browser     │
                         └────────┬────────┘
                                  │
                                  │ HTTPS
                                  ↓
                         ┌─────────────────┐
                         │ Vercel Frontend │
                         │ React + Vite    │
                         └────────┬────────┘
                                  │
                                  │ REST API
                                  ↓
                         ┌─────────────────┐
                         │ Render Backend  │
                         │ Node + Express  │
                         └───────┬─┬─┬─────┘
                                 │ │ │
                ┌────────────────┘ │ └────────────────┐
                ↓                  ↓                  ↓
        ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
        │ MongoDB Atlas│   │ Railway MySQL│   │ Recommender  │
        │              │   │              │   │ Flask        │
        │ Users        │   │ Movies       │   │ Python       │
        │ Ratings      │   │ Movie data   │   │ ML models    │
        │ Reviews      │   │              │   │              │
        │ Watchlists   │   │              │   │              │
        └──────────────┘   └──────────────┘   └──────────────┘
                                                   │
                                                   ↓
                                            MovieLens + TMDB
```

---

## 🛠️ Tech Stack

### Frontend

- React
- Vite
- React Router
- Axios
- JavaScript
- CSS

### Backend

- Node.js
- Express.js
- JWT
- bcrypt
- Axios
- MongoDB / Mongoose
- MySQL

### Recommendation Service

- Python
- Flask
- NumPy
- Pandas
- Scikit-learn
- Matrix Factorization
- Collaborative Filtering
- TF-IDF / Content-Based Filtering

### Databases

- MongoDB Atlas
- MySQL

### External Data

- TMDB
- OMDb
- MovieLens

### Deployment

- Vercel
- Render
- Railway
- MongoDB Atlas

---

## 📁 Project Structure

```text
Reel/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── context/
│   │   ├── api/
│   │   └── App.jsx
│   │
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   ├── utils/
│   ├── config/
│   ├── server.js
│   └── package.json
│
├── recommender-service/
│   ├── service.py
│   ├── recommender.py
│   ├── data/
│   ├── requirements.txt
│   └── ...
│
└── database/
    └── ...
```

---

## 🔐 Authentication

Reel uses JWT-based authentication.

```text
Login
  ↓
Backend validates credentials
  ↓
JWT generated
  ↓
Token stored by frontend
  ↓
Axios interceptor adds:
Authorization: Bearer <token>
  ↓
Backend validates token
  ↓
Protected resources available
```

Unauthenticated users can still access public movie discovery features, while personalized features require authentication.

---

## 📊 Data Sources

Reel combines several movie datasets and APIs.

### TMDB

Used as the primary movie metadata source for:

- Movie information
- Posters
- Genres
- Cast
- Directors
- Release information
- Trailers
- Watch providers

### OMDb

Used as a fallback for missing movie information.

### MovieLens

Used by the recommendation engine for collaborative filtering and matrix factorization.

---

## 🚀 Running Locally

### 1. Clone the repository

```bash
git clone https://github.com/Sohan-Sallagundala/Reel.git
cd Reel
```

### 2. Start the backend

```bash
cd backend
npm install
npm start
```

The backend runs on:

```text
http://localhost:4000
```

### 3. Start the frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on:

```text
http://localhost:5173
```

### 4. Start the recommendation service

Open another terminal:

```bash
cd recommender-service
python -m venv .venv
```

Windows:

```powershell
.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the service:

```bash
python service.py
```

The recommendation service runs on:

```text
http://localhost:5001
```

---

## ⚙️ Environment Variables

Create environment files for the frontend, backend, and recommendation service according to the configuration used by your deployment.

Typical backend variables include:

```env
PORT=4000
MONGO_URI=
MYSQL_HOST=
MYSQL_PORT=
MYSQL_USER=
MYSQL_PASSWORD=
MYSQL_DATABASE=
JWT_SECRET=
FRONTEND_URL=
TMDB_API_KEY=
OMDB_API_KEY=
RECOMMENDER_SERVICE_URL=
SERVICE_TOKEN=
```

Do not commit `.env` files or API keys to GitHub.

---

## 🔄 Recommendation Flow

For a personalized recommendation request:

```text
User
 ↓
React Frontend
 ↓
Node/Express API
 ↓
Recommendation Service
 ↓
User history + movie data
 ↓
Collaborative Filtering
 ↓
Matrix Factorization
 ↓
Content Similarity
 ↓
Hybrid Ranking
 ↓
Top Recommendations
 ↓
Frontend
```

---

## 🎯 Example Recommendation Scenarios

### Similar Movies

```text
Movie
 ↓
Item similarity + content similarity
 ↓
Top 3 similar movies
```

### Personalized Recommendations

```text
User ratings
      +
Watched movies
      +
User preferences
      +
Collaborative signals
      +
Content signals
      ↓
Personalized ranking
      ↓
Recommended movies
```

### Cold Start

For users with limited activity, Reel can fall back to popular, highly-rated, genre-based, and content-based recommendations.

---

## 📈 Recommendation Model Evaluation

The recommendation experiments were evaluated using MovieLens data.

Example RMSE results from development experiments:

| Model | RMSE |
|---|---:|
| Global Mean | 1.0467 |
| User-Based CF | 0.9688 |
| Item-Based CF | 0.8727 |
| Biased Matrix Factorization | ~0.883 |

The model development focused on reducing prediction error while controlling overfitting through factors, learning rate, regularization, and bias terms.

---

## 📌 Project Goals

Reel was built to explore how a real-world recommendation product can combine:

- Full-stack web development
- Authentication
- Database design
- REST APIs
- Machine learning
- Recommendation algorithms
- Microservice architecture
- Cloud deployment

Rather than building only a movie catalogue, the goal is to build a system that learns from user interactions and uses those signals to improve movie discovery.

---

## 👨‍💻 Author

**Sohan Sallagundala**

Computer Science & Engineering  
Bangalore Institute of Technology

GitHub:  
https://github.com/Sohan-Sallagundala

---

## ⚠️ Live Demo Notice

The live version of Reel is deployed using free-tier cloud services. As a result, the backend API and recommendation service may take some time to respond when they have been inactive, as the services may temporarily scale down or enter a sleep state.

If the application appears to be loading slowly when accessed for the first time, please allow some time for the services to start. Subsequent requests should respond normally once the services are active.

---

## 📄 License

This project is intended for educational and portfolio purposes.
