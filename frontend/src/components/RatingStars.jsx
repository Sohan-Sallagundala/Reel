import React from "react";

export default function RatingStars({ value, onChange }) {
  const stars = [1, 2, 3, 4, 5];
  return (
    <div style={{ display: "flex", gap: 4 }}>
      {stars.map((s) => (
        <span
          key={s}
          onClick={() => onChange(s)}
          style={{
            cursor: "pointer",
            fontSize: 22,
            color: s <= value ? "var(--pink)" : "var(--muted)",
          }}
        >
          ★
        </span>
      ))}
    </div>
  );
}
