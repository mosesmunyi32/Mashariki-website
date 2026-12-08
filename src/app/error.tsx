"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="error-page container">
      <span className="eyebrow">A MOMENT TO PAUSE</span>
      <h1>Something went wrong.</h1>
      <p>Please try again in a moment.</p>
      <button className="button" onClick={reset}>
        Try again ↗
      </button>
    </main>
  );
}
