import type { JSX } from 'react';

/**
 * Line icons for actions and couple moments (24 x 24, drawn with the current text
 * colour). Small inline SVG: nothing to download, crisp at any size, and the same on
 * every device (emoji differ from one system to the next).
 *
 * Keys are emote ids (shared/content/emotes.ts), couple action ids
 * (shared/content/couple-actions.ts), and a few UI names.
 */

const dot = (cx: number, cy: number) => <circle cx={cx} cy={cy} r="1.15" fill="currentColor" stroke="none" />;
/** A person's head: solid, so figures read as people (outlined rings look like eyes). */
const head = (cx: number, cy: number, r: number) => <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />;
/** A small heart, centred on (x, y), `s` wide. */
const heart = (x: number, y: number, s: number) => {
  const k = s / 10;
  const n = (v: number) => +(v * k).toFixed(2);
  return (
    <path
      d={`M${x} ${+(y + 4 * k).toFixed(2)}s${n(-5)} ${n(-3.1)} ${n(-5)} ${n(-6.4)}a${n(2.6)} ${n(2.6)} 0 0 1 ${n(5)} ${n(-1.4)}a${n(2.6)} ${n(2.6)} 0 0 1 ${n(5)} ${n(1.4)}c0 ${n(3.3)} ${n(-5)} ${n(6.4)} ${n(-5)} ${n(6.4)}z`}
    />
  );
};
const flame = (
  <path d="M12 21a6 6 0 0 0 6-6c0-3.4-2.2-5.2-3.4-8.4-.9 2-2 3-3.1 3.6-.4-2.4-1.7-4-2.6-6.2C7 7 6 10.5 6 15a6 6 0 0 0 6 6z" />
);
const face = <circle cx="12" cy="12" r="9" />;

const ICONS: Record<string, JSX.Element> = {
  // Emotes
  heart: heart(12, 11, 16),
  kiss: (
    <>
      <path d="M3.5 12C5.5 8.5 8 7.5 10 8.5c.8.4 1.3.9 2 .9s1.2-.5 2-.9c2-1 4.5 0 6.5 3.5-2.2 3.3-5 5-8.5 5s-6.3-1.7-8.5-5z" />
      <path d="M6.5 12.2c1.8.7 3.6 1 5.5 1s3.7-.3 5.5-1" />
    </>
  ),
  hug: (
    <>
      {head(9, 6.3, 2.7)}
      {head(15, 6.3, 2.7)}
      <path d="M4.5 20v-2.5A4.5 4.5 0 0 1 9 13h6a4.5 4.5 0 0 1 4.5 4.5V20" />
      <path d="M8 15.8c2.2 1.6 5.8 1.6 8 0" />
    </>
  ),
  rose: (
    <>
      <path d="M12 3.5c2.2.8 3.8 2.6 3.8 4.9A3.8 3.8 0 0 1 12 12.2a3.8 3.8 0 0 1-3.8-3.8c0-2.3 1.6-4.1 3.8-4.9z" />
      <path d="M10.2 6.6c1.2.4 2.2 1.3 2.4 2.7" />
      <path d="M12 12.2V21" />
      <path d="M12 16.5c-1.8-.2-3.3-1.4-3.6-3.2 1.9.1 3.3 1.3 3.6 3.2zM12 18.2c1.6-.4 3-1.6 3.2-3.3-1.7.3-3 1.5-3.2 3.3z" />
    </>
  ),
  laugh: (
    <>
      {face}
      <path d="M7.8 9.8c.6-1 1.6-1 2.2 0M14 9.8c.6-1 1.6-1 2.2 0" />
      <path d="M7.8 13.2h8.4a4.2 4.2 0 0 1-8.4 0z" />
    </>
  ),
  smile: (
    <>
      {face}
      {dot(9, 9.8)}
      {dot(15, 9.8)}
      <path d="M8 14c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4" />
    </>
  ),
  wave: (
    <>
      <path d="M7.5 12.5V7a1.5 1.5 0 0 1 3 0v4.5M10.5 11V5a1.5 1.5 0 0 1 3 0v6M13.5 11V6.5a1.5 1.5 0 0 1 3 0V14a6.5 6.5 0 0 1-6.5 6.5h-.6a5.6 5.6 0 0 1-4.8-2.7l-2-3.4a1.4 1.4 0 0 1 2.3-1.6L7.5 15" />
      <path d="M18.6 3.6c1 .6 1.7 1.6 1.9 2.8M3.4 5.6c.3-1 1-1.9 2-2.4" />
    </>
  ),
  dance: (
    <>
      <path d="M9 17.5V5.5l10-2v12" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="16.5" cy="15.5" r="2.5" />
    </>
  ),
  love: (
    <>
      {face}
      {heart(9, 9.4, 5)}
      {heart(15, 9.4, 5)}
      <path d="M8.5 14.6c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2" />
    </>
  ),
  cry: (
    <>
      {face}
      <path d="M8 10h2.2M13.8 10H16" />
      <path d="M8.6 16.8c.9-1.1 2-1.7 3.4-1.7s2.5.6 3.4 1.7" />
      <path d="M16.7 12.2c.7 1 1.1 1.7 1.1 2.2a1.1 1.1 0 0 1-2.2 0c0-.5.4-1.2 1.1-2.2z" fill="currentColor" />
    </>
  ),
  hands: (
    <>
      {head(6.5, 4.8, 2.3)}
      {head(17.5, 4.8, 2.3)}
      <path d="M6.5 8v6.5M17.5 8v6.5M6.5 14.5 5 20M6.5 14.5 8 20M17.5 14.5 16 20M17.5 14.5 19 20" />
      <path d="M6.5 10.5l3.2 2.3h4.6l3.2-2.3" />
    </>
  ),
  // Couple moments
  cuddle: (
    <>
      {head(9, 9.2, 2.8)}
      {head(15.2, 10.2, 2.6)}
      <path d="M4 20c.5-3.5 2.4-6 5-6 1.5 0 2.6.6 3.4 1.6.8-.8 1.7-1.2 2.8-1.2 2.4 0 4 2.2 4.4 5.6" />
      {heart(12, 3.4, 4.6)}
    </>
  ),
  nuzzle: (
    <>
      <circle cx="7.8" cy="13.5" r="4.2" />
      <circle cx="16.2" cy="13.5" r="4.2" />
      <path d="M5.8 13.6q1 .8 2 0M16.2 13.6q1 .8 2 0" />
      {heart(12, 5.6, 5)}
    </>
  ),
  forehead_kiss: (
    <>
      <circle cx="12" cy="14" r="6.5" />
      <path d="M9.2 14.6q1 .9 2 0M12.8 14.6q1 .9 2 0" />
      {heart(12, 3.6, 5.2)}
    </>
  ),
  slow_dance: (
    <>
      {head(8, 4.8, 2.3)}
      {head(16, 4.8, 2.3)}
      <path d="M8 8v5l-2 7M16 8v5l2 7M8 10.5l4 1.6 4-1.6" />
      <path d="M3 13.5c1.3 1 1.3 3 0 4M21 13.5c-1.3 1-1.3 3 0 4" />
    </>
  ),
  tender_moment: (
    <>
      {flame}
      {heart(12, 14.6, 5.6)}
    </>
  ),
  piggyback: (
    <>
      {head(9, 8.2, 2.4)}
      {head(15, 4.4, 2.1)}
      <path d="M9 10.8v5l-2 4.7M9 15.8l2 4.7" />
      <path d="M13.6 6.4 10.6 10M15.4 6.6l1.4 4.4-4.4 2" />
    </>
  ),
  carry_arms: (
    <>
      {head(8, 4.5, 2.3)}
      <path d="M8 7.2v7l-2 6.3M8 14.2l2 6.3" />
      {head(18.8, 8.2, 2.1)}
      <path d="M16.9 9.4 9.4 11.3 6 9.4M8 10h5" />
    </>
  ),
  couple_selfie: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2" />
      <path d="M11 5.2h2" />
      {heart(12, 11.4, 6)}
    </>
  ),
  snow_angels: (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
      <path d="M9.8 4.6 12 6.5l2.2-1.9M9.8 19.4 12 17.5l2.2 1.9" />
    </>
  ),
  warm_hands: (
    <>
      {flame}
      <path d="M12 21a2.6 2.6 0 0 0 2.6-2.6c0-1.6-1.2-2.6-2-4-.7 1.4-1.4 2-2.3 2.6a2.6 2.6 0 0 0 1.7 4z" />
    </>
  ),
  shared_blanket: (
    <>
      <rect x="4" y="5" width="16" height="11" rx="1.5" />
      <path d="M4 9.5h16M4 13h16" />
      <path d="M6 16v3M9 16v3M12 16v3M15 16v3M18 16v3" />
    </>
  ),
  cafe_date: (
    <>
      <path d="M5 9.5h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9.5z" />
      <path d="M16 11h1.4a2.4 2.4 0 0 1 0 4.8H16" />
      <path d="M8.5 3.5c.6.9.6 1.8 0 2.7M11.5 3.5c.6.9.6 1.8 0 2.7" />
    </>
  ),
  bed_cuddle: (
    <>
      <path d="M3 19v-8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8M3 15h18M3 19v1.5M21 19v1.5" />
      <path d="M6.5 9V7.5A1.5 1.5 0 0 1 8 6h2.5A1.5 1.5 0 0 1 12 7.5V9" />
    </>
  ),
  sleep_together: (
    <>
      <path d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z" />
      <path d="M15.5 3.5h3l-3 3.4h3" />
    </>
  ),
  spend_night: (
    <>
      <rect x="10" y="10" width="4" height="10.5" rx="1" />
      <path d="M12 10V8.6M7.5 21h9" />
      <path d="M12 3c1.1 1.3 1.7 2.2 1.7 3a1.7 1.7 0 0 1-3.4 0c0-.8.6-1.7 1.7-3z" />
    </>
  ),
  bed_fun: (
    <>
      {heart(9.5, 12, 12)}
      {heart(16.4, 5.6, 7)}
    </>
  ),
  // UI
  actions: (
    <>
      {heart(11, 12.5, 15)}
      <path d="M19.2 2.8v4M17.2 4.8h4" />
    </>
  ),
  more: <path d="M12 7v10M7 12h10" />,
  less: <path d="M7 12h10" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
};

/** Is there an icon for this id (else callers show its emoji)? */
export function hasIcon(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(ICONS, name);
}

/** An action icon; falls back to `fallback` (an emoji) when there is none for `name`. */
export function Icon({
  name,
  size = 22,
  fallback,
  className,
  stroke = 2.1,
}: {
  name: string;
  size?: number;
  fallback?: string;
  className?: string;
  /** Line width (in the icon's 24 px grid). */
  stroke?: number;
}) {
  const body = ICONS[name];
  if (!body) return fallback ? <span className={className}>{fallback}</span> : null;
  return (
    <svg
      className={className ? `ic ${className}` : 'ic'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {body}
    </svg>
  );
}
