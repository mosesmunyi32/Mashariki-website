"use client";
import Link from "next/link";
import { useRef } from "react";
import { Brand } from "./brand";
const links = [
  ["Stay", "/#rooms"],
  ["Dine", "/#dine"],
  ["Delivery", "/order-food"],
  ["Unwind", "/#lounge"],
  ["Celebrate", "/#events"],
  ["Our story", "/#about"],
];
export function Header() {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <header className="site-header">
      <div className="header-inner container">
        <Brand />
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map(([label, href]) => (
            <Link key={label} href={href}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link href="/rooms" className="button button-small">
            Book your stay <span aria-hidden="true">↗</span>
          </Link>
          <details ref={menu} className="mobile-menu">
            <summary className="menu-toggle" aria-label="Toggle navigation">
              ☰
            </summary>
            <nav className="mobile-nav" aria-label="Mobile navigation">
              {links.map(([label, href]) => (
                <Link
                  key={label}
                  href={href}
                  onClick={() => {
                    menu.current?.removeAttribute("open");
                  }}
                >
                  {label}
                </Link>
              ))}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
