"use client";
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          background: "#FAF7F2",
          color: "#1B1714",
          padding: "10vh 8vw",
          fontFamily: "Georgia, serif",
        }}
      >
        <main>
          <p>MASHARIKI PAVILION</p>
          <h1>We’ll be back shortly.</h1>
          <p>
            We’re having trouble loading the website. Please try again in a
            moment.
          </p>
          <button onClick={reset}>Try again</button>
        </main>
      </body>
    </html>
  );
}
