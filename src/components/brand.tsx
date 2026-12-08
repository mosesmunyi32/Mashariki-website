import Link from "next/link";
export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link
      href="/"
      className={`brand${light ? " brand-light" : ""}`}
      aria-label="Mashariki Pavilion home"
    >
      <svg
        width="43"
        height="43"
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M5 36h38M9 32V21l15-12 15 12v11M15 32V22l9-7 9 7v10M21 32v-8h6v8M24 3v3M6 9l3 3M42 9l-3 3"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path d="M2 40h44" stroke="currentColor" />
      </svg>
      <span>
        <span className="brand-name">MASHARIKI</span>
        <span className="brand-caption">P A V I L I O N</span>
      </span>
    </Link>
  );
}
