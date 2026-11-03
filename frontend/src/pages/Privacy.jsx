import React from "react";
import { Link } from "react-router-dom";

const sectionStyle = { marginTop: 24 };

const paragraphStyle = {
  color: "var(--muted)",
  lineHeight: 1.7,
  marginTop: 8,
};

export default function Privacy() {
  return (
    <main
      className="container page-container"
      style={{ maxWidth: 850 }}
    >
      <h1>REEL. Privacy Policy</h1>

      <p className="text-muted" style={{ marginTop: 8 }}>
        Last updated: November 3, 2026
      </p>

      <p style={paragraphStyle}>
        REEL. is an independent student-developed movie discovery and
        recommendation project. This policy explains what information
        the app stores and how it is used.
      </p>

      <section style={sectionStyle}>
        <h2>1. Information we collect</h2>

        <p style={paragraphStyle}>
          When you create an account, REEL. stores your name, username,
          email address, and a password hash. Passwords are hashed using
          bcryptjs; the app does not intentionally store passwords in
          plain text.
        </p>

        <p style={paragraphStyle}>
          If you use the app, it may also store profile details you provide
          (avatar, bio, and social links), favourite genres, directors and
          movies, ratings, reviews, watched movies, rewatch counts, search
          queries, watchlists, collaborators, and follow relationships or
          requests. These records may include timestamps.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>2. How we use information</h2>

        <p style={paragraphStyle}>
          Information is used to manage accounts and sign-in, display
          profiles and social features, save movie activity, operate
          watchlists, show recent searches, and generate personalized or
          similar-movie recommendations. The app currently provides a way
          to clear search history.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>3. Recommendations and third-party services</h2>

        <p style={paragraphStyle}>
          REEL. sends movie-rating information and a numeric identifier
          derived from your account ID to its separate recommendation
          service for recommendation generation and periodic model
          retraining. Your email address and password are not needed for
          this process.
        </p>

        <p style={paragraphStyle}>
          REEL. uses hosting and database providers to operate the app.
          Movie information may be requested from services such as TMDB
          and OMDb. These providers may process technical information
          under their own privacy policies and terms; REEL. does not
          control their practices.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>4. Public and shared information</h2>

        <p style={paragraphStyle}>
          Profile information, reviews, and watchlists may be visible to
          other users depending on the app's features and the visibility
          settings you choose. Do not put information in a public profile
          or shared watchlist unless you are comfortable sharing it.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>5. Storage and security</h2>

        <p style={paragraphStyle}>
          Account and activity records are stored in the app's databases.
          Authentication tokens are stored in your browser's local storage.
          Password hashing is used, but no online service can guarantee
          absolute security. Avoid reusing passwords from other services.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>6. Retention and deletion</h2>

        <p style={paragraphStyle}>
          Information is retained while it is needed to operate the account
          and app features. The current app does not provide a complete
          self-service account deletion feature. To ask about access,
          correction, or deletion of your account information, contact
          the project maintainer using the email address below. Requests
          may require verification. Some records may remain in backups
          or technical logs for a limited period where applicable.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>7. Children's use</h2>

        <p style={paragraphStyle}>
          REEL. is a general demonstration project and is not specifically
          designed for children. Use the service only if you are legally
          permitted to do so and have any required parent or guardian
          permission.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>8. Changes to this policy</h2>

        <p style={paragraphStyle}>
          This policy may be updated as REEL. changes. The latest version
          will be published on this page with an updated date.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2>9. Contact</h2>

        <p style={paragraphStyle}>
          For privacy questions or requests, contact:{" "}
          <a href="mailto:REPLACE_WITH_YOUR_EMAIL">
            REPLACE_WITH_YOUR_EMAIL
          </a>.
        </p>

        <p
          className="text-muted"
          style={{ marginTop: 12, fontSize: 13 }}
        >
          REEL. is an independent student project, not a legal or
          professional service.
        </p>
      </section>

      <p style={{ marginTop: 32 }}>
        <Link to="/signup">Back to sign up</Link>
      </p>
    </main>
  );
}