import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import dwelMarkV3 from "@/assets/dwel-mark-v3.png.asset.json";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "dwelbh — Property OS for the GCC" },
      { name: "description", content: "RERA-compliant Property OS for institutional real estate in Bahrain and the GCC — zero-fee rent collection, HOA & AGM, owner transparency." },
      { property: "og:title", content: "dwelbh — Property OS for the GCC" },
      { property: "og:description", content: "Property management built for Bahrain." },
    ],
  }),
  component: Landing,
});

const LANDING_STYLE = `
/* ╔══════════════════════════════════════╗
║ DESIGN TOKENS — LIGHT (DEFAULT) ║
╚══════════════════════════════════════╝ */
:root {
--bg: #F2F5F3;
--bg-2: #E9EEEB;
--bg-3: #DDE4DF;
--surface: #F2F5F3;
--surface-2: #E9EEEB;
--border: rgba(15,36,25,.10);
--border-2: rgba(15,36,25,.06);

--text: #0F2419;
--text-2: #2A3D33;
--text-muted: #5A6B62;
--text-faint: rgba(15,36,25,.38);

--emerald: #064e3b;
--emerald-2: #065f46;
--emerald-3: #047857;
--leaf: #10b981;
--leaf-deep: #064e3b;
--leaf-bg: rgba(16,185,129,.08);
--leaf-border: rgba(16,185,129,.22);

--charcoal: #0F2419;
--vendor: #D97706;

--gold: #10b981;
--gold-2: #10b981;
--gold-3: #34d399;
--gold-bg: rgba(16,185,129,.07);
--gold-border: rgba(16,185,129,.22);

--inv-bg: #0F2419;
--inv-text: #f1f5f9;

--serif: 'DM Serif Display', Georgia, serif;
--ui: 'DM Sans', system-ui, sans-serif;
--mono: 'Geist Mono', monospace;
--ease: cubic-bezier(0.16, 1, 0.3, 1);

--shadow-sm: 0 1px 4px rgba(15,23,42,.06), 0 2px 12px rgba(16,185,129,.05);
--shadow-md: 0 4px 24px rgba(6,78,59,.08), 0 1px 4px rgba(100,116,139,.07);
--shadow-lg: 0 16px 56px rgba(6,78,59,.12), 0 4px 16px rgba(15,23,42,.06);
--shadow-xl: 0 32px 80px rgba(0,0,0,.15), 0 8px 24px rgba(0,0,0,.08);
}

/* ╔══════════════════════════════════════╗
║ DARK MODE OVERRIDES ║
╚══════════════════════════════════════╝ */
[data-theme="dark"] {
--bg: #0f172a;
--bg-2: #142033;
--bg-3: #1e293b;
--surface: #142033;
--surface-2: #1e293b;
--border: rgba(242,237,228,.07);
--border-2: rgba(242,237,228,.04);

--text: #f1f5f9;
--text-2: #cbd5e1;
--text-muted: #94a3b8;
--text-faint: rgba(241,245,249,.35);

--emerald: #10b981;
--emerald-2: #059669;
--leaf-bg: rgba(16,185,129,.08);
--leaf-border: rgba(16,185,129,.2);

--gold: #10b981;
--gold-2: #34d399;
--gold-3: #6ee7b7;
--gold-bg: rgba(16,185,129,.1);
--gold-border: rgba(16,185,129,.25);

--border: rgba(242,237,228,.07);
--border-2: rgba(242,237,228,.04);

--shadow-sm: 0 1px 4px rgba(0,0,0,.3);
--shadow-md: 0 4px 24px rgba(0,0,0,.4);
--shadow-lg: 0 16px 56px rgba(0,0,0,.5);
--shadow-xl: 0 32px 80px rgba(0,0,0,.7), 0 8px 24px rgba(0,0,0,.4);
}

/* ╔══════════════════════════════════════╗
║ BASE ║
╚══════════════════════════════════════╝ */
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html { scroll-behavior: smooth; font-size: 16px; scroll-padding-top: 80px; }
section[id] { scroll-margin-top: 80px; }

body {
background: var(--bg);
color: var(--text);
font-family: var(--ui);
line-height: 1.6;
-webkit-font-smoothing: antialiased;
overflow-x: hidden;
transition: background 0.4s var(--ease), color 0.4s var(--ease);
}

/* grain */
body::after {
content: '';
position: fixed; inset: 0;
background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E");
opacity: 0.025;
pointer-events: none;
z-index: 9999;
}

/* ╔══════════════════════════════════════╗
║ SCROLL REVEAL ║
╚══════════════════════════════════════╝ */
.sr { opacity: 0; transform: translateY(36px); transition: opacity .85s var(--ease), transform .85s var(--ease); }
.sr.in { opacity: 1; transform: none; }
.d1 { transition-delay: .1s; }
.d2 { transition-delay: .22s; }
.d3 { transition-delay: .36s; }
.d4 { transition-delay: .52s; }
.d5 { transition-delay: .7s; }

/* ╔══════════════════════════════════════╗
║ NAVIGATION ║
╚══════════════════════════════════════╝ */
.nav {
position: fixed; top: 0; left: 0; right: 0; z-index: 100;
height: 68px;
display: flex; align-items: center; gap: 16px;
padding: 0 56px;
transition: background .35s, border-color .35s, backdrop-filter .35s;
border-bottom: 1px solid transparent;
}
.nav.stuck {
background: rgba(242,245,243,.92);
border-color: var(--border);
backdrop-filter: blur(20px);
}
[data-theme="dark"] .nav.stuck {
background: rgba(8,8,7,.92);
}
.nav-logo {
font-family: var(--serif);
font-size: 22px;
font-weight: 400;
letter-spacing: -.025em;
color: var(--text);
text-decoration: none;
line-height: 1;
transition: color .2s;
}
.nav-logo .d { color: var(--gold); }
.nav-logo .io { font-style: italic; opacity: .5; }
.nav-links {
display: flex; gap: 36px; list-style: none;
margin: 0 auto;
}
.nav-links a {
font-size: 13px; font-weight: 400;
color: var(--text-muted);
text-decoration: none; letter-spacing: .01em;
transition: color .2s;
}
.nav-links a:hover { color: var(--text); }
.nav-right { display: flex; align-items: center; gap: 12px; }

/* Dark mode toggle */
.theme-toggle {
width: 40px; height: 22px;
background: var(--bg-3);
border: 1px solid var(--border);
border-radius: 11px;
cursor: pointer;
position: relative;
transition: background .3s;
flex-shrink: 0;
}
.theme-toggle::after {
content: '';
position: absolute;
top: 2px; left: 2px;
width: 16px; height: 16px;
border-radius: 50%;
background: #10b981;
transition: transform .3s var(--ease);
}
[data-theme="dark"] .theme-toggle::after { transform: translateX(18px); }
[data-theme="dark"] .theme-toggle { background: var(--bg-3); }

.nav-cta-outline {
font-family: var(--ui); font-size: 13px; font-weight: 500;
color: var(--text-muted);
background: none; border: 1px solid var(--border);
padding: 8px 18px; border-radius: 4px; cursor: pointer;
transition: all .2s;
}
.nav-cta-outline:hover { border-color: var(--gold-border); color: var(--text); }
.nav-cta-solid {
font-family: var(--ui); font-size: 13px; font-weight: 600;
color: var(--bg);
background: var(--text); border: none;
padding: 9px 22px; border-radius: 4px; cursor: pointer;
transition: all .2s;
letter-spacing: .01em;
}
[data-theme="dark"] .nav-cta-solid { background: #10b981; color: #0f172a; }
.nav-cta-solid:hover { opacity: .88; transform: translateY(-1px); }

/* ╔══════════════════════════════════════╗
║ HERO — CENTERED, TEXT-ONLY ║
╚══════════════════════════════════════╝ /
.hero {
min-height: 88vh;
padding: 140px 56px 100px;
display: flex;
align-items: center;
justify-content: center;
position: relative;
overflow: hidden;
isolation: isolate;
text-align: center;
background: var(--bg);
z-index: 1;
}

/* Radial colour atmosphere — soft, stays behind everything */
.hero::before {
content: '';
position: absolute; inset: 0;
background:
radial-gradient(ellipse 65% 50% at 50% -5%, rgba(16,185,129,.10) 0%, transparent 70%),
radial-gradient(ellipse 45% 40% at 8% 90%, rgba(16,185,129,.06) 0%, transparent 55%),
radial-gradient(ellipse 35% 35% at 92% 85%, rgba(100,116,139,.07) 0%, transparent 50%);
pointer-events: none; z-index: 0;
}
[data-theme="dark"] .hero::before {
background:
radial-gradient(ellipse 65% 50% at 50% -5%, rgba(16,185,129,.1) 0%, transparent 70%),
radial-gradient(ellipse 45% 40% at 8% 90%, rgba(6,78,59,.55) 0%, transparent 55%),
radial-gradient(ellipse 35% 35% at 92% 85%, rgba(6,78,59,.35) 0%, transparent 50%);
}

/* The animated SVG layer sits above the gradient, below the text */
.hero-bg-svg {
position: absolute; inset: 0;
width: 100%; height: 100%;
z-index: 0;
pointer-events: none;
opacity: .35;
}

/* Rings */
.h-ring {
fill: none;
stroke-width: 1;
transform-origin: center;
}
.h-ring-1 {
stroke: rgba(15,23,42,.06);
animation: ring-spin 180s linear infinite;
}
.h-ring-2 {
stroke: rgba(16,185,129,.05);
animation: ring-spin 240s linear infinite reverse;
}
.h-ring-3 {
stroke: rgba(16,185,129,.05);
animation: ring-spin 300s linear infinite;
stroke-dasharray: 6 18;
}
.h-ring-4 {
stroke: rgba(16,185,129,.03);
animation: ring-spin 360s linear infinite reverse;
stroke-dasharray: 2 24;
}
[data-theme="dark"] .h-ring-1 { stroke: rgba(16,185,129,.07); }
[data-theme="dark"] .h-ring-2 { stroke: rgba(16,185,129,.05); }
[data-theme="dark"] .h-ring-3 { stroke: rgba(16,185,129,.04); }
[data-theme="dark"] .h-ring-4 { stroke: rgba(16,185,129,.03); }

/* Dots — static, no pulse */
.h-dot { opacity: .22; }

/* Arc lines — slow, subtle drift */
.h-arc {
fill: none;
stroke-dasharray: 4 20;
opacity: .35;
animation: arc-drift var(--dur, 80s) linear infinite;
}
@keyframes arc-drift {
from { stroke-dashoffset: 0; }
to { stroke-dashoffset: -200; }
}

/* Cross / plus marks — static, very faint */
.h-cross { opacity: .14; }

@keyframes ring-spin {
from { transform: rotate(0deg); }
to { transform: rotate(360deg); }
}

.hero::after { display: none; }

/* ── v3 triad bloom background motif ── */
.bloom {
  position: absolute;
  border-radius: 9999px;
  pointer-events: none;
  z-index: 0;
  filter: blur(40px);
  will-change: auto;
}
.bloom-fill { opacity: .10; }
.bloom-soft { opacity: .06; filter: blur(60px); }
.bloom-ring {
  background: none !important;
  border: 1.5px solid currentColor;
  opacity: .22;
  filter: none;
}
[data-theme="dark"] .bloom-fill { opacity: .18; }
[data-theme="dark"] .bloom-soft { opacity: .10; }
[data-theme="dark"] .bloom-ring { opacity: .28; }
.hero > .hero-inner,
.section > *:not(.bloom),
.section-cta > *:not(.bloom) { position: relative; z-index: 1; }

/* ── Global drifting bloom stage (calm, full-viewport) ── */
.bloom-stage {
  position: fixed; inset: 0;
  pointer-events: none;
  z-index: 40;
  overflow: hidden;
  mix-blend-mode: multiply;
  opacity: .28;
}
[data-theme="dark"] .bloom-stage {
  mix-blend-mode: screen;
  opacity: .38;
}
.bloom-stage .orb {
  position: absolute;
  border-radius: 9999px;
  filter: blur(70px);
  will-change: transform, opacity;
  opacity: .8;
}
/* Priority order from top: purple, green, blue, orange */
.orb-a { width: 480px; height: 480px; background: #7C3AED; top: -10%; left: -8%; animation: drift-a 46s ease-in-out infinite alternate, breathe 9s ease-in-out infinite; }
.orb-b { width: 420px; height: 420px; background: #0EA5E9; top: 55%; left: -6%; animation: drift-b 52s ease-in-out infinite alternate, breathe 11s ease-in-out infinite -2s; }
.orb-c { width: 460px; height: 460px; background: #10B981; top: -8%; right: -10%; animation: drift-c 49s ease-in-out infinite alternate, breathe 10s ease-in-out infinite -4s; }
.orb-d { width: 380px; height: 380px; background: #D97706; bottom: -12%; right: -4%; animation: drift-d 55s ease-in-out infinite alternate, breathe 12s ease-in-out infinite -6s; }
@keyframes drift-a {
  0%   { transform: translate(0,0) scale(1); }
  35%  { transform: translate(32vw, 28vh) scale(1.05); }
  55%  { transform: translate(36vw, 30vh) scale(1.08); opacity: 1; }
  70%  { transform: translate(28vw, 42vh) scale(1.02); }
  100% { transform: translate(10vw, 70vh) scale(.98); }
}
@keyframes drift-b {
  0%   { transform: translate(0,0) scale(1); }
  30%  { transform: translate(30vw, -18vh) scale(1.04); }
  55%  { transform: translate(38vw, -26vh) scale(1.07); opacity: 1; }
  75%  { transform: translate(46vw, -10vh) scale(1.02); }
  100% { transform: translate(58vw, 6vh) scale(1); }
}
@keyframes drift-c {
  0%   { transform: translate(0,0) scale(1); }
  40%  { transform: translate(-22vw, 36vh) scale(1.05); }
  70%  { transform: translate(-14vw, 58vh) scale(1.02); }
  100% { transform: translate(-30vw, 72vh) scale(.96); }
}
@keyframes drift-d {
  0%   { transform: translate(0,0) scale(1); }
  35%  { transform: translate(-24vw, -32vh) scale(1.04); }
  65%  { transform: translate(-36vw, -54vh) scale(1.06); }
  100% { transform: translate(-48vw, -70vh) scale(1); }
}
@keyframes breathe {
  0%,100% { opacity: .65; }
  50%     { opacity: .85; }
}
.hero > .bloom, .section > .bloom, .section-cta > .bloom { display: none !important; }
@media (prefers-reduced-motion: reduce) {
  .bloom-stage .orb { animation: none !important; }
}
@media (max-width: 768px) {
  .bloom-stage .orb { filter: blur(48px); }
  .orb-a { width: 280px; height: 280px; }
  .orb-b { width: 260px; height: 260px; }
  .orb-c { width: 280px; height: 280px; }
  .orb-d { width: 240px; height: 240px; }
  .bloom-stage { opacity: .24; }
  [data-theme="dark"] .bloom-stage { opacity: .32; }
}

/* ── Nav logo: text wordmark (light) / v3 mark (dark) ── */
.nav-logo-light { display: inline-flex; align-items: center; gap: 10px; }
.nav-logo-dark  { display: none; height: 34px; width: 34px; border-radius: 9px; }
[data-theme="dark"] .nav-logo-light { display: none; }
[data-theme="dark"] .nav-logo-dark  { display: inline-block; }


.hero-inner {
position: relative; z-index: 2;
max-width: 760px;
width: 100%;
}

.eyebrow {
display: inline-flex; align-items: center; gap: 10px;
margin-bottom: 32px;
opacity: 0; animation: fadeUp .7s var(--ease) .15s forwards;
}
.eyebrow-pip {
display: flex; align-items: center; gap: 7px;
background: var(--leaf-bg);
border: 1px solid var(--leaf-border);
border-radius: 40px;
padding: 4px 12px 4px 8px;
font-family: var(--mono); font-size: 10px;
letter-spacing: .1em; text-transform: uppercase;
color: var(--leaf);
}
.pip-dot {
width: 6px; height: 6px; border-radius: 50%;
background: var(--leaf);
opacity: .85;
}
@keyframes blink {
0%,100%{ opacity:.5; }
50% { opacity:1; }
}
.eyebrow-slash {
font-family: var(--mono); font-size: 10px;
letter-spacing: .22em; text-transform: uppercase;
color: var(--gold); opacity: .7;
}

.hero-h1 {
font-family: var(--serif);
font-size: clamp(44px, 7vw, 88px);
font-weight: 400;
line-height: 1.0;
letter-spacing: -.03em;
color: var(--text);
margin-bottom: 28px;
opacity: 0; animation: fadeUp .9s var(--ease) .28s forwards;
}
.hero-h1 em { font-style: italic; color: var(--gold); }
.hero-h1 .soft { color: var(--text-muted); font-style: italic; }

.hero-sub {
font-size: 17px; line-height: 1.8;
color: var(--text-muted);
max-width: 540px;
margin: 0 auto 44px;
opacity: 0; animation: fadeUp .9s var(--ease) .42s forwards;
}
.hero-sub strong { color: var(--text-2); font-weight: 600; }

.hero-actions {
display: flex; align-items: center; justify-content: center; gap: 14px;
opacity: 0; animation: fadeUp .9s var(--ease) .56s forwards;
}
.btn-primary {
display: inline-flex; align-items: center; gap: 8px;
background: var(--text); color: var(--bg);
font-family: var(--ui); font-size: 14px; font-weight: 700;
letter-spacing: .02em; padding: 15px 32px;
border: none; border-radius: 4px; cursor: pointer;
text-decoration: none;
transition: transform .2s var(--ease), opacity .2s;
}
[data-theme="dark"] .btn-primary { background: #10b981; color: #0f172a; }
.btn-primary:hover { transform: translateY(-2px); opacity: .88; }
.btn-secondary {
display: inline-flex; align-items: center; gap: 8px;
background: transparent; color: var(--text-muted);
font-family: var(--ui); font-size: 14px; font-weight: 500;
padding: 15px 28px;
border: 1px solid var(--border);
border-radius: 4px; cursor: pointer;
text-decoration: none;
transition: border-color .2s, color .2s, transform .2s var(--ease);
}
.btn-secondary:hover { border-color: var(--gold-border); color: var(--text); transform: translateY(-1px); }

.hero-trust {
margin-top: 52px; padding-top: 28px;
border-top: 1px solid var(--border);
opacity: 0; animation: fadeUp .9s var(--ease) .74s forwards;
}
.trust-label {
font-family: var(--mono); font-size: 9px;
letter-spacing: .22em; text-transform: uppercase;
color: var(--text-faint); margin-bottom: 14px;
}
.trust-logos { display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; }
.trust-logo {
display: inline-flex; align-items: center; gap: 0;
padding: 7px 14px; border-radius: 3px;
border: 1px solid var(--border);
background: var(--surface-2);
transition: border-color .2s;
}
.trust-logo:hover { border-color: var(--gold-border); }
.trust-logo-text {
font-family: var(--serif); font-size: 11px;
font-weight: 400; letter-spacing: -.01em;
color: var(--text-muted);
}
.trust-logo-dot { color: var(--gold); margin: 0 1px; }
.trust-sep { width: 1px; height: 20px; background: var(--border); margin: 0 6px; }

/* ╔══════════════════════════════════════╗
║ SHARED SECTION LAYOUT ║
╚══════════════════════════════════════╝ */
.section {
padding: 120px 56px;
position: relative;
overflow: hidden;
background: var(--bg);
z-index: 2;
}
.section-alt { background: var(--bg-2); }
.section-emerald {
background: #064e3b;
color: #f1f5f9;
}
[data-theme="dark"] .section-alt { background: var(--bg-2); }
[data-theme="dark"] .section-emerald { background: #053d2f; }

.sec-header { margin-bottom: 72px; }
.sec-header.centered { text-align: center; }

.sec-eyebrow {
display: inline-flex; align-items: center; gap: 14px;
margin-bottom: 20px;
}
.ey-line { width: 36px; height: 1px; background: linear-gradient(90deg, var(--gold), transparent); }
.ey-text {
font-family: var(--mono); font-size: 10px;
letter-spacing: .24em; text-transform: uppercase;
color: var(--gold); opacity: .8;
}
.sec-header.centered .sec-eyebrow { display: flex; justify-content: center; }
.sec-header.centered .sec-eyebrow .ey-line:last-child { transform: scaleX(-1); }

.sec-h2 {
font-family: var(--serif);
font-size: clamp(34px, 4vw, 56px);
font-weight: 400; line-height: 1.05;
letter-spacing: -.025em;
color: var(--text);
}
.section-emerald .sec-h2 { color: #f1f5f9; }
.sec-h2 em { font-style: italic; color: var(--gold); }
.sec-lead {
margin-top: 16px;
font-size: 16px; line-height: 1.8;
color: var(--text-muted); max-width: 560px;
}
.section-emerald .sec-lead { color: rgba(242,237,228,.55); }
.sec-header.centered .sec-lead { margin: 16px auto 0; }

/* ╔══════════════════════════════════════╗
║ PROBLEM SECTION ║
╚══════════════════════════════════════╝ */
.problem-grid {
display: grid; grid-template-columns: 1fr 1fr;
gap: 80px; align-items: start;
}
.problem-prose {
font-size: 15px; line-height: 1.85;
color: var(--text-muted); margin-bottom: 20px;
}
.problem-prose strong { color: var(--text-2); font-weight: 600; }

.pain-list { display: flex; flex-direction: column; gap: 0; }
.pain-item {
display: grid; grid-template-columns: 48px 1fr;
border-bottom: 1px solid var(--border);
padding: 24px 0;
transition: background .2s; cursor: default;
}
.pain-item:first-child { border-top: 1px solid var(--border); }
.pain-item:hover { background: var(--bg-2); padding-left: 8px; padding-right: 8px; border-radius: 4px; }
.pain-n {
font-family: var(--mono); font-size: 10px;
color: var(--gold); opacity: .6;
padding-top: 3px;
}
.pain-body {}
.pain-title {
font-family: var(--serif); font-size: 17px;
font-weight: 400; color: var(--text); margin-bottom: 6px;
}
.pain-desc { font-size: 13px; color: var(--text-muted); line-height: 1.65; }

/* ╔══════════════════════════════════════╗
║ SOLUTION CARDS ║
╚══════════════════════════════════════╝ */
.sol-grid {
display: grid;
grid-template-columns: repeat(3, 1fr);
gap: 2px;
}
.sol-card {
background: var(--surface);
border: 1px solid var(--border);
padding: 40px 36px;
position: relative; overflow: hidden;
transition: transform .3s var(--ease), box-shadow .3s, border-color .3s;
}
[data-theme="dark"] .sol-card { background: var(--surface); }
.sol-card::before {
content: '';
position: absolute; top: 0; left: 0; right: 0;
height: 2px;
background: linear-gradient(90deg, transparent, var(--gold), transparent);
opacity: 0; transition: opacity .3s;
}
.sol-card:hover {
transform: translateY(-4px);
box-shadow: var(--shadow-lg);
border-color: var(--gold-border);
}
.sol-card:hover::before { opacity: 1; }
.sol-n {
font-family: var(--mono); font-size: 10px;
letter-spacing: .14em; color: var(--gold); opacity: .55;
margin-bottom: 20px;
}
.sol-icon-wrap {
width: 44px; height: 44px; border-radius: 8px;
background: var(--bg-2);
border: 1px solid var(--border);
display: flex; align-items: center; justify-content: center;
font-size: 20px; margin-bottom: 22px;
}
.sol-title {
font-family: var(--serif); font-size: 20px;
font-weight: 400; color: var(--text);
margin-bottom: 12px; line-height: 1.2;
}
.sol-desc {
font-size: 13px; line-height: 1.75;
color: var(--text-muted); margin-bottom: 24px;
}
.sol-tag {
display: inline-flex; align-items: center; gap: 5px;
font-family: var(--mono); font-size: 9px;
letter-spacing: .1em; text-transform: uppercase;
color: var(--text-faint);
border: 1px solid var(--border);
padding: 4px 10px; border-radius: 2px;
}

/* ╔══════════════════════════════════════╗
║ FEATURES — SPLIT LAYOUT ║
╚══════════════════════════════════════╝ */
.feat-layout {
display: grid; grid-template-columns: 1fr 1fr;
gap: 80px; align-items: start;
}
.feat-list { display: flex; flex-direction: column; gap: 2px; }
.feat-item {
padding: 28px 24px;
border: 1px solid transparent;
border-radius: 6px; cursor: default;
transition: all .25s; position: relative;
}
.feat-item.act, .feat-item:hover {
background: var(--surface);
border-color: var(--border);
box-shadow: var(--shadow-sm);
}
.feat-item.act { border-left-color: var(--gold); }
.feat-n {
font-family: var(--mono); font-size: 9px;
letter-spacing: .15em; color: var(--gold); opacity: .55;
margin-bottom: 8px;
}
.feat-title {
font-family: var(--serif); font-size: 18px;
font-weight: 400; color: var(--text); margin-bottom: 8px;
}
.feat-desc { font-size: 13px; line-height: 1.7; color: var(--text-muted); }

/* feature visual panel */
.feat-visual { position: sticky; top: 100px; }
.fv-panel {
background: var(--surface);
border: 1px solid var(--border);
border-radius: 10px;
box-shadow: var(--shadow-xl);
overflow: hidden;
}
[data-theme="dark"] .fv-panel { background: #0e0e0c; border-color: rgba(242,237,228,.07); }
.fv-header {
background: var(--bg-2);
border-bottom: 1px solid var(--border);
padding: 13px 18px;
display: flex; align-items: center; gap: 10px;
font-family: var(--mono); font-size: 10px; color: var(--text-faint);
}
[data-theme="dark"] .fv-header { background: #0a0a08; }
.fv-hdot { width: 7px; height: 7px; border-radius: 50%; background: var(--border); }
.fv-body { padding: 28px; }

/* payment card in feature visual */
.pay-card {
background: #064e3b;
border: 1px solid rgba(16,185,129,.15);
border-radius: 10px; padding: 24px;
margin-bottom: 16px; position: relative; overflow: hidden;
}
.pay-card::before {
content: '';
position: absolute; top: -40px; right: -40px;
width: 120px; height: 120px; border-radius: 50%;
background: radial-gradient(circle, rgba(16,185,129,.12), transparent);
}
.pay-label { font-family: var(--mono); font-size: 9px; letter-spacing: .18em; text-transform: uppercase; color: rgba(242,237,228,.35); margin-bottom: 10px; }
.pay-amount { font-family: var(--mono); font-size: 32px; color: #f1f5f9; line-height: 1; }
.pay-amount span { font-size: 13px; color: rgba(242,237,228,.4); margin-right: 5px; }
.pay-sub { font-size: 11px; color: rgba(242,237,228,.35); margin: 4px 0 18px; }
.pay-hr { height: 1px; background: rgba(242,237,228,.07); margin-bottom: 16px; }
.pay-foot { display: flex; align-items: center; justify-content: space-between; }
.pay-badge {
display: flex; align-items: center; gap: 6px;
font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase;
background: rgba(16,185,129,.1); border: 1px solid rgba(16,185,129,.2); color: #6ee7b7;
padding: 5px 10px; border-radius: 2px;
}
.pay-badge-dot { width: 5px; height: 5px; border-radius: 50%; background: #10b981; animation: blink 2s ease infinite; }
.qr-block {
width: 52px; height: 52px; background: white;
border-radius: 4px; padding: 5px;
}
.qr-inner {
width: 42px; height: 42px;
background: repeating-conic-gradient(#111 0% 25%, white 0% 50%) 0 0 / 8px 8px;
}
.pay-steps { display: flex; flex-direction: column; gap: 7px; }
.pay-step {
display: flex; align-items: center; gap: 10px;
padding: 10px 14px;
background: var(--bg-2);
border: 1px solid var(--border);
border-radius: 4px;
font-size: 12px; color: var(--text-muted);
}
[data-theme="dark"] .pay-step { background: rgba(242,237,228,.025); border-color: rgba(242,237,228,.05); color: rgba(242,237,228,.5); }
.step-n { font-family: var(--mono); font-size: 9px; color: var(--gold); min-width: 14px; }
.pain-n, .sol-n, .feat-n, .step-n { display: none !important; }
.step-check { margin-left: auto; font-size: 13px; color: var(--leaf); }
.step-check.pending { color: var(--text-faint); }

/* ╔══════════════════════════════════════╗
║ METRICS BAND (EMERALD) ║
╚══════════════════════════════════════╝ */
.metrics-band {
padding: 80px 56px;
background: #064e3b;
position: relative; overflow: hidden;
}
[data-theme="dark"] .metrics-band { background: #053d2f; }
.metrics-band::before {
content: '';
position: absolute; inset: 0;
background:
radial-gradient(ellipse 50% 80% at 0% 50%, rgba(0,0,0,.25), transparent),
radial-gradient(ellipse 40% 50% at 100% 50%, rgba(16,185,129,.07), transparent);
pointer-events: none;
}
.metrics-band::after {
content: '';
position: absolute; inset: 0;
background-image:
linear-gradient(rgba(242,237,228,.02) 1px, transparent 1px),
linear-gradient(90deg, rgba(242,237,228,.02) 1px, transparent 1px);
background-size: 48px 48px;
pointer-events: none;
}
.metrics-grid {
display: grid; grid-template-columns: repeat(4,1fr);
position: relative; z-index: 1;
}
.metric-item {
padding: 0 40px;
border-right: 1px solid rgba(242,237,228,.08);
}
.metric-item:first-child { padding-left: 0; }
.metric-item:last-child { border-right: none; }
.metric-num {
font-family: var(--serif); font-size: clamp(40px, 4.5vw, 60px);
font-weight: 400; color: #f1f5f9; line-height: 1; margin-bottom: 10px;
}
.metric-num sup { font-size: .38em; vertical-align: super; color: #c9952a; font-family: var(--ui); }
.metric-lbl { font-size: 13px; line-height: 1.55; color: rgba(242,237,228,.45); }

/* ╔══════════════════════════════════════╗
║ AUDIENCE SECTION ║
╚══════════════════════════════════════╝ */
.aud-grid {
display: grid; grid-template-columns: repeat(3,1fr);
gap: 2px;
}
.aud-card {
background: var(--surface);
border: 1px solid var(--border);
padding: 48px 36px;
position: relative; overflow: hidden;
transition: transform .3s var(--ease), box-shadow .3s, border-color .3s;
}
.aud-card:hover { transform: translateY(-4px); box-shadow: var(--shadow-lg); border-color: var(--gold-border); }
.aud-card:nth-child(1) { border-top: 3px solid #7c3aed; background: linear-gradient(180deg, #EDE9FE 0%, var(--surface) 90px); }
.aud-card:nth-child(2) { border-top: 3px solid var(--leaf-deep); background: linear-gradient(180deg, #FDFBF7 0%, var(--surface) 90px); }
.aud-card:nth-child(3) { border-top: 3px solid #0ea5e9; background: linear-gradient(180deg, #E0F2FE 0%, var(--surface) 90px); }
.aud-card:nth-child(1) .aud-role { color: #7c3aed; opacity: .9; }
.aud-card:nth-child(2) .aud-role { color: var(--leaf-deep); opacity: .9; }
.aud-card:nth-child(3) .aud-role { color: #0ea5e9; opacity: .9; }
.aud-ghost {
position: absolute; top: -10px; right: -8px;
font-family: var(--mono); font-size: 80px;
font-weight: 500; letter-spacing: -.04em;
color: transparent;
-webkit-text-stroke: 1px var(--border);
line-height: 1; user-select: none; pointer-events: none;
}
[data-theme="dark"] .aud-ghost { -webkit-text-stroke-color: rgba(242,237,228,.05); }
.aud-role {
font-family: var(--mono); font-size: 9px;
letter-spacing: .2em; text-transform: uppercase;
color: var(--gold); opacity: .7; margin-bottom: 12px;
}
.aud-title {
font-family: var(--serif); font-size: 24px;
font-weight: 400; color: var(--text); line-height: 1.15;
margin-bottom: 14px;
}
.aud-title em { font-style: italic; color: var(--text-muted); }
.aud-desc { font-size: 13px; line-height: 1.75; color: var(--text-muted); margin-bottom: 24px; }
.aud-feats { list-style: none; display: flex; flex-direction: column; gap: 8px; }
.aud-feat {
font-size: 12px; color: var(--text-muted);
display: flex; align-items: flex-start; gap: 10px; line-height: 1.5;
}
.aud-feat::before { content: '—'; color: var(--leaf); opacity: .6; flex-shrink: 0; }

/* ╔══════════════════════════════════════╗
║ COMPLIANCE ║
╚══════════════════════════════════════╝ /
.comp-layout {
display: grid; grid-template-columns: 1fr 1fr;
gap: 80px; align-items: center;
}
.comp-badges {
display: grid; grid-template-columns: 1fr 1fr;
gap: 12px;
}
.comp-badge {
background: var(--surface);
border: 1px solid var(--border);
border-radius: 8px; padding: 26px 22px;
transition: border-color .25s, transform .25s var(--ease);
}
.comp-badge:hover { border-color: var(--gold-border); transform: translateY(-2px); }
/ SVG-based badge icon instead of emoji */
.comp-badge-icon {
width: 36px; height: 36px; margin-bottom: 14px;
display: flex; align-items: center; justify-content: center;
}
.cb-name {
font-family: var(--mono); font-size: 9px;
letter-spacing: .16em; text-transform: uppercase;
color: var(--gold); margin-bottom: 8px;
}
.cb-desc { font-size: 12px; color: var(--text-muted); line-height: 1.6; margin-bottom: 10px; }
.cb-status {
font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase;
color: var(--leaf); display: flex; align-items: center; gap: 6px;
}
.cb-status::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: var(--leaf); }

/* ╔══════════════════════════════════════╗
║ PRICING ║
╚══════════════════════════════════════╝ */
.price-grid {
display: grid; grid-template-columns: repeat(3,1fr);
gap: 2px;
}
.price-card {
background: var(--surface);
border: 1px solid var(--border);
padding: 44px 36px; position: relative;
transition: transform .3s var(--ease), box-shadow .3s;
}
.price-card:hover { transform: translateY(-4px); box-shadow: var(--shadow-lg); }
.price-card.feat {
background: #064e3b; color: #f1f5f9;
border-color: rgba(16,185,129,.3);
}
.price-card.feat .price-tier,
.price-card.feat .price-unit,
.price-card.feat .pf-item { color: rgba(242,237,228,.5); }
.price-card.feat .price-val { color: #f1f5f9; }
.price-card.feat .pf-item::before { color: #10b981; }
.featured-tag {
position: absolute; top: 22px; right: 22px;
font-family: var(--mono); font-size: 8px; letter-spacing: .14em; text-transform: uppercase;
color: var(--gold-3); background: rgba(16,185,129,.1);
border: 1px solid rgba(16,185,129,.25);
padding: 4px 10px; border-radius: 2px;
}
.price-tier {
font-family: var(--mono); font-size: 10px;
letter-spacing: .2em; text-transform: uppercase;
color: var(--text-faint); margin-bottom: 18px;
}
.price-val {
font-family: var(--serif); font-size: 52px;
font-weight: 400; color: var(--text); line-height: 1; margin-bottom: 4px;
}
.price-val sup { font-size: .3em; vertical-align: super; font-family: var(--ui); font-weight: 400; opacity: .45; }
.price-val sub { font-size: .25em; font-family: var(--ui); opacity: .35; }
.price-unit { font-size: 12px; color: var(--text-faint); margin-bottom: 28px; }
.price-hr { height: 1px; background: var(--border); margin-bottom: 24px; }
.price-card.feat .price-hr { background: rgba(242,237,228,.1); }
.pf-list { list-style: none; display: flex; flex-direction: column; gap: 10px; margin-bottom: 32px; }
.pf-item { font-size: 13px; color: var(--text-muted); display: flex; align-items: flex-start; gap: 9px; }
.pf-item::before { content: '—'; color: var(--leaf); opacity: .6; flex-shrink: 0; }
.price-btn {
display: block; width: 100%; text-align: center;
padding: 13px; border-radius: 4px;
font-family: var(--ui); font-size: 13px; font-weight: 600;
letter-spacing: .03em; cursor: pointer; text-decoration: none;
transition: all .2s;
}
.price-btn.outline {
background: transparent; color: var(--text-muted);
border: 1px solid var(--border);
}
.price-btn.outline:hover { border-color: var(--gold-border); color: var(--text); }
.price-btn.solid {
background: #10b981; color: #0a0a08; border: none;
}
.price-btn.solid:hover { background: var(--gold-2); transform: translateY(-1px); }

/* ╔══════════════════════════════════════╗
║ CTA SECTION ║
╚══════════════════════════════════════╝ */
.section-cta {
padding: 140px 56px;
text-align: center;
background: var(--bg-2);
position: relative; overflow: hidden;
}
[data-theme="dark"] .section-cta { background: var(--bg-2); }
.section-cta::before {
content: '';
position: absolute; inset: 0;
background:
radial-gradient(ellipse 55% 65% at 50% 50%, rgba(6,78,59,.07), transparent 65%),
radial-gradient(ellipse 30% 30% at 50% 50%, rgba(16,185,129,.05), transparent 55%);
pointer-events: none;
}
[data-theme="dark"] .section-cta::before {
background:
radial-gradient(ellipse 55% 65% at 50% 50%, rgba(6,78,59,.35), transparent 65%),
radial-gradient(ellipse 30% 30% at 50% 50%, rgba(16,185,129,.07), transparent 55%);
}
.cta-h2 {
font-family: var(--serif);
font-size: clamp(38px, 5vw, 68px);
font-weight: 400; line-height: 1.05;
letter-spacing: -.025em; color: var(--text);
margin-bottom: 20px; position: relative; z-index: 1;
}
.cta-h2 em { font-style: italic; color: var(--gold); }
.cta-sub {
font-size: 16px; color: var(--text-muted); line-height: 1.75;
max-width: 480px; margin: 0 auto 48px;
position: relative; z-index: 1;
}
.cta-actions {
display: flex; align-items: center; justify-content: center; gap: 16px;
position: relative; z-index: 1;
}
.cta-note {
margin-top: 24px;
font-family: var(--mono); font-size: 9px;
letter-spacing: .18em; text-transform: uppercase;
color: var(--text-faint); position: relative; z-index: 1;
}

/* ╔══════════════════════════════════════╗
║ FOOTER ║
╚══════════════════════════════════════╝ */
.footer {
background: var(--text);
color: var(--bg);
padding: 72px 56px 40px;
}
[data-theme="dark"] .footer { background: #0a0a08; color: var(--text); border-top: 1px solid var(--border); }
.footer-top {
display: grid; grid-template-columns: 1.4fr 1fr 1fr 1fr;
gap: 56px; margin-bottom: 56px;
}
.footer-logo-mark {
font-family: var(--serif); font-size: 26px;
font-weight: 400; letter-spacing: -.025em;
color: var(--bg); margin-bottom: 14px;
}
[data-theme="dark"] .footer-logo-mark { color: var(--text); }
.footer-logo-mark .d { color: var(--gold); }
.footer-logo-mark .io { font-style: italic; opacity: .4; }
.footer-brand-desc { font-size: 13px; color: rgba(247,243,236,.35); line-height: 1.7; max-width: 240px; }
[data-theme="dark"] .footer-brand-desc { color: var(--text-faint); }
.footer-col-title {
font-family: var(--mono); font-size: 9px;
letter-spacing: .2em; text-transform: uppercase;
color: rgba(247,243,236,.25); margin-bottom: 18px;
}
[data-theme="dark"] .footer-col-title { color: var(--text-faint); }
.footer-links { list-style: none; display: flex; flex-direction: column; gap: 10px; }
.footer-links a {
font-size: 13px; color: rgba(247,243,236,.3);
text-decoration: none; transition: color .2s;
}
[data-theme="dark"] .footer-links a { color: var(--text-faint); }
.footer-links a:hover { color: rgba(247,243,236,.75); }
[data-theme="dark"] .footer-links a:hover { color: var(--text); }
.footer-bottom {
display: flex; align-items: center; justify-content: space-between;
padding-top: 28px;
border-top: 1px solid rgba(247,243,236,.08);
}
[data-theme="dark"] .footer-bottom { border-color: var(--border); }
.footer-legal { font-family: var(--mono); font-size: 10px; letter-spacing: .1em; color: rgba(247,243,236,.2); }
[data-theme="dark"] .footer-legal { color: var(--text-faint); }
.footer-badges { display: flex; gap: 10px; }
.f-badge {
font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase;
color: rgba(247,243,236,.2); border: 1px solid rgba(247,243,236,.08);
padding: 4px 10px; border-radius: 2px;
}
[data-theme="dark"] .f-badge { color: var(--text-faint); border-color: var(--border); }

/* ╔══════════════════════════════════════╗
║ KEYFRAMES ║
╚══════════════════════════════════════╝ */
@keyframes fadeUp {
from { opacity: 0; transform: translateY(32px); }
to { opacity: 1; transform: translateY(0); }
}

/* ╔══════════════════════════════════════════════════╗
║ HAMBURGER MENU ║
╚══════════════════════════════════════════════════╝ */
.nav-hamburger {
display: none;
flex-direction: column;
justify-content: center;
gap: 5px;
width: 36px; height: 36px;
background: none; border: none;
cursor: pointer; padding: 4px;
border-radius: 4px;
transition: background .2s;
}
.nav-hamburger:hover { background: var(--bg-3); }
.nav-hamburger span {
display: block; width: 22px; height: 1.5px;
background: var(--text);
transition: transform .3s var(--ease), opacity .2s, width .3s;
transform-origin: center;
}
.nav-hamburger.open span:nth-child(1) { transform: translateY(6.5px) rotate(45deg); }
.nav-hamburger.open span:nth-child(2) { opacity: 0; width: 0; }
.nav-hamburger.open span:nth-child(3) { transform: translateY(-6.5px) rotate(-45deg); }

/* mobile nav drawer */
.nav-drawer {
position: fixed;
top: 68px; left: 0; right: 0; bottom: 0;
background: var(--bg);
z-index: 99;
padding: 32px 24px 48px;
display: flex; flex-direction: column;
gap: 0;
transform: translateX(100%);
transition: transform .4s var(--ease);
overflow-y: auto;
}
[data-theme="dark"] .nav-drawer { background: var(--bg-2); }
.nav-drawer.open { transform: translateX(0); }

.nav-drawer-links {
list-style: none;
display: flex; flex-direction: column; gap: 0;
margin-bottom: 32px;
}
.nav-drawer-links li a {
display: block;
padding: 18px 0;
font-family: var(--serif); font-size: 28px; font-weight: 400;
letter-spacing: -.02em; line-height: 1;
color: var(--text); text-decoration: none;
border-bottom: 1px solid var(--border);
transition: color .2s;
}
.nav-drawer-links li a:hover { color: var(--gold); }
.nav-drawer-links li:first-child a { border-top: 1px solid var(--border); }

.nav-drawer-actions {
display: flex; flex-direction: column; gap: 10px;
margin-top: auto;
}
.nav-drawer-actions .btn-primary,
.nav-drawer-actions .btn-secondary {
justify-content: center;
width: 100%;
padding: 16px;
font-size: 15px;
}
.nav-drawer-theme {
display: flex; align-items: center; justify-content: space-between;
padding: 20px 0;
border-bottom: 1px solid var(--border);
margin-bottom: 8px;
}
.nav-drawer-theme-label {
font-family: var(--mono); font-size: 10px;
letter-spacing: .18em; text-transform: uppercase;
color: var(--text-faint);
}

/* ╔══════════════════════════════════════════════════╗
║ TABLET — 768px to 1024px ║
╚══════════════════════════════════════════════════╝ */
@media (max-width: 1024px) {
.nav { padding: 0 32px; }

.hero { padding: 100px 32px 72px; }
.hero-h1 { font-size: clamp(36px, 6vw, 64px); }

.problem-grid { gap: 48px; }
.feat-layout { gap: 48px; }
.comp-layout { gap: 48px; }
.sol-grid { grid-template-columns: repeat(2, 1fr); }
.metrics-grid { grid-template-columns: repeat(2, 1fr); }
.metric-item {
padding: 40px 32px; border-right: none;
border-bottom: 1px solid rgba(242,237,228,.08);
}
.metric-item:nth-child(odd) { border-right: 1px solid rgba(242,237,228,.08); }
.metric-item:nth-child(3),
.metric-item:nth-child(4) { border-bottom: none; }
.aud-grid { grid-template-columns: 1fr; gap: 2px; }
.price-grid { grid-template-columns: 1fr; gap: 12px; max-width: 480px; margin: 0 auto; }
.footer-top { grid-template-columns: 1fr 1fr; gap: 40px; }
.section { padding: 80px 32px; }
.metrics-band { padding: 64px 32px; }
}

/* ╔══════════════════════════════════════════════════╗
║ MOBILE — max 767px ║
╚══════════════════════════════════════════════════╝ */
/* ── Nav mobile/tablet: hamburger on left ── */
@media (max-width: 959px) {
.nav { padding: 0 20px; height: 60px; }
.nav-links { display: none; }
.nav-right { display: none; }
.nav-hamburger { display: flex; order: -1; }
.nav-logo { margin-right: auto; }
.nav-drawer { top: 60px; }
}

@media (max-width: 767px) {

/* ── Nav ── */
.nav {
padding: 0 20px;
height: 60px;
}

/* ── Hero: centred, stack actions ── */
.hero {
min-height: auto;
padding: 96px 20px 60px;
}
.hero-h1 {
font-size: clamp(36px, 11vw, 52px);
margin-bottom: 20px;
}
.hero-sub {
font-size: 15px;
margin-bottom: 32px;
max-width: 100%;
}
.hero-actions {
flex-direction: column;
align-items: stretch;
gap: 10px;
}
.btn-primary, .btn-secondary {
justify-content: center;
padding: 16px 24px;
font-size: 15px;
width: 100%;
}
.eyebrow { margin-bottom: 24px; flex-wrap: wrap; gap: 8px; max-width: 100%; }
.eyebrow-pip { font-size: 9px; }
.eyebrow-slash { display: none; }
.hero-trust { margin-top: 36px; padding-top: 24px; }
.trust-logos { flex-wrap: wrap; gap: 6px; }
.trust-sep { display: none; }
.trust-logo { padding: 6px 12px; }

/* ── Platform flow: scroll horizontally on small screens ── */

/* ── Ticker ── */

/* ── Sections ── */
.section { padding: 64px 20px; }
.metrics-band { padding: 48px 20px; }
.section-cta { padding: 80px 20px; }

/* ── v3 bloom: shrink + soften on mobile ── */
.bloom { filter: blur(32px); }
.bloom-soft { filter: blur(44px); }
.hero .bloom,
.section .bloom,
.section-cta .bloom { transform: scale(.65); transform-origin: center; }

.sec-header { margin-bottom: 40px; }
.sec-h2 { font-size: clamp(28px, 8vw, 42px); }
.sec-lead { font-size: 15px; }

/* ── Problem grid: stack ── */
.problem-grid { grid-template-columns: 1fr; gap: 40px; }

/* ── Solution grid: 1 col ── */
.sol-grid { grid-template-columns: 1fr; }
.sol-card { padding: 28px 24px; }

/* ── Features: stack, hide sticky visual ── */
.feat-layout { grid-template-columns: 1fr; gap: 32px; }
.feat-visual { position: static; }
.fv-body { padding: 20px; }
.pay-amount { font-size: 24px; }
.feat-item { padding: 20px 18px; }

/* ── Metrics: 1 col ── */
.metrics-grid {
grid-template-columns: 1fr;
}
.metric-item {
padding: 28px 0;
border-right: none !important;
border-bottom: 1px solid rgba(242,237,228,.08);
display: flex;
align-items: center;
gap: 20px;
}
.metric-item:last-child { border-bottom: none; }
.metric-num {
font-size: clamp(36px, 10vw, 52px);
flex-shrink: 0;
margin-bottom: 0;
min-width: 80px;
}
.metric-lbl { font-size: 13px; }

/* ── Audience: 1 col ── */
.aud-grid { grid-template-columns: 1fr; }
.aud-card { padding: 32px 24px; }
.aud-ghost { font-size: 56px; }

/* ── Compliance: stack ── */
.comp-layout { grid-template-columns: 1fr; gap: 40px; }
.comp-badges { grid-template-columns: 1fr 1fr; gap: 10px; }
.comp-badge { padding: 20px 16px; }

/* ── Pricing: 1 col ── */
.price-grid { grid-template-columns: 1fr; gap: 10px; max-width: 100%; }
.price-card { padding: 32px 24px; }
.price-val { font-size: 44px; }

/* ── CTA ── */
.cta-h2 { font-size: clamp(30px, 9vw, 48px); }
.cta-sub { font-size: 15px; }
.cta-actions {
flex-direction: column;
align-items: stretch;
gap: 10px;
}
.cta-actions .btn-primary,
.cta-actions .btn-secondary {
justify-content: center;
width: 100%;
}

/* ── Footer: 2 cols then 1 ── /
.footer { padding: 48px 20px 32px; }
.footer-top {
grid-template-columns: 1fr 1fr;
gap: 32px;
margin-bottom: 40px;
}
.footer-top > div:first-child { grid-column: 1 / -1; } / brand full width */
.footer-bottom {
flex-direction: column;
align-items: flex-start;
gap: 16px;
}
.footer-badges { flex-wrap: wrap; gap: 8px; }

/* ── Pain items ── */
.pain-item { grid-template-columns: 36px 1fr; padding: 20px 0; }
.pain-title { font-size: 16px; }

/* ── Remove transforms on hover (touch devices) ── */
.sol-card:hover,
.aud-card:hover,
.price-card:hover,
.comp-badge:hover { transform: none; }
}

/* ╔══════════════════════════════════════════════════╗
║ SMALL MOBILE — max 400px ║
╚══════════════════════════════════════════════════╝ */
@media (max-width: 400px) {
.hero-h1 { font-size: 32px; }
.sec-h2 { font-size: 26px; }
.cta-h2 { font-size: 28px; }
.comp-badges { grid-template-columns: 1fr; }
.footer-top { grid-template-columns: 1fr; }
}

/* ╔══════════════════════════════════════════════════╗
║ MOBILE PERF — kill heavy SVG hero on small screens ║
╚══════════════════════════════════════════════════╝ */
@media (max-width: 767px) {
.hero-bg-svg { display: none; }
.hero .bloom:nth-of-type(n+3) { display: none; }
.section .bloom-soft:nth-of-type(n+2) { display: none; }
}
@media (prefers-reduced-motion: reduce) {
.h-ring, .h-arc { animation: none !important; }
.sr { opacity: 1 !important; transform: none !important; }
}

/* ╔══════════════════════════════════════════════════╗
║ AUDIENCE — Instagram-post editorial role panels ║
╚══════════════════════════════════════════════════╝ */
.aud-stack { display: flex; flex-direction: column; gap: 16px; }
.role-panel {
position: relative;
overflow: hidden;
border-radius: 24px;
padding: 88px 72px 72px;
min-height: 480px;
isolation: isolate;
display: grid;
grid-template-columns: 1.4fr 1fr;
gap: 56px;
align-items: center;
color: #fff;
}
.role-panel--manager { background: #090718; }
.role-panel--owner   { background: #031210; }
.role-panel--tenant  { background: #040E18; }
.role-panel--vendor  { background: #120C00; }

.role-panel .rp-g1, .role-panel .rp-g2 {
position: absolute; border-radius: 50%; pointer-events: none; z-index: 0;
}
.role-panel .rp-g1 { top: -180px; right: -180px; width: 720px; height: 720px; }
.role-panel .rp-g2 { bottom: -200px; left: -200px; width: 580px; height: 580px; }
.role-panel .rp-ring {
position: absolute; top: -110px; right: -110px;
width: 640px; height: 640px; border-radius: 50%;
pointer-events: none; z-index: 0;
}

.role-panel--manager .rp-g1 { background: radial-gradient(circle, rgba(124,58,237,.28), transparent 68%); }
.role-panel--manager .rp-g2 { background: radial-gradient(circle, rgba(124,58,237,.10), transparent 70%); }
.role-panel--manager .rp-ring { border: 1.5px solid rgba(124,58,237,.13); }

.role-panel--owner .rp-g1 { background: radial-gradient(circle, rgba(16,185,129,.22), transparent 68%); }
.role-panel--owner .rp-g2 { background: radial-gradient(circle, rgba(6,78,59,.45), transparent 70%); }
.role-panel--owner .rp-ring { border: 1.5px solid rgba(16,185,129,.13); }

.role-panel--tenant .rp-g1 { background: radial-gradient(circle, rgba(14,165,233,.24), transparent 68%); }
.role-panel--tenant .rp-g2 { background: radial-gradient(circle, rgba(14,165,233,.09), transparent 70%); }
.role-panel--tenant .rp-ring { border: 1.5px solid rgba(56,189,248,.13); }

.role-panel--vendor .rp-g1 { background: radial-gradient(circle, rgba(217,119,6,.22), transparent 68%); }
.role-panel--vendor .rp-g2 { background: radial-gradient(circle, rgba(217,119,6,.09), transparent 70%); }
.role-panel--vendor .rp-ring { border: 1.5px solid rgba(217,119,6,.14); }

.role-panel > * { position: relative; z-index: 1; }
.rp-body { max-width: 540px; }
.rp-kicker {
font-family: var(--mono);
font-size: 12px;
letter-spacing: .28em;
text-transform: uppercase;
display: inline-flex; align-items: center; gap: 12px;
margin-bottom: 26px;
}
.rp-kicker::before { content: ''; width: 24px; height: 1.5px; background: currentColor; opacity: .5; }
.role-panel--manager .rp-kicker { color: #A78BFA; }
.role-panel--owner   .rp-kicker { color: #10B981; }
.role-panel--tenant  .rp-kicker { color: #38BDF8; }
.role-panel--vendor  .rp-kicker { color: #F59E0B; }

.rp-h {
font-family: var(--serif);
font-weight: 400;
font-size: clamp(40px, 5vw, 72px);
line-height: 1.0;
letter-spacing: -.025em;
color: #fff;
margin-bottom: 26px;
}
.role-panel--manager .rp-h em { font-style: italic; color: #A78BFA; }
.role-panel--owner   .rp-h em { font-style: italic; color: #6EE7B7; }
.role-panel--tenant  .rp-h em { font-style: italic; color: #7DD3FC; }
.role-panel--vendor  .rp-h em { font-style: italic; color: #FCD34D; }

.rp-sub {
font-family: var(--ui);
font-size: 17px;
font-weight: 300;
line-height: 1.7;
color: rgba(255,255,255,.5);
margin-bottom: 30px;
max-width: 460px;
}
.rp-cta {
display: inline-flex; align-items: center; gap: 10px;
font-family: var(--ui); font-size: 13px; font-weight: 600;
letter-spacing: .04em; text-transform: uppercase;
padding: 13px 22px; border-radius: 4px;
text-decoration: none; transition: transform .2s var(--ease), opacity .2s;
}
.rp-cta:hover { transform: translateY(-2px); opacity: .92; }
.role-panel--manager .rp-cta { background: #7C3AED; color: #fff; }
.role-panel--owner   .rp-cta { background: #10B981; color: #031210; }
.role-panel--tenant  .rp-cta { background: #0EA5E9; color: #040E18; }
.role-panel--vendor  .rp-cta { background: #F59E0B; color: #120C00; }

.rp-stat {
border-left: 1px solid rgba(255,255,255,.08);
padding: 12px 0 12px 32px;
display: flex; flex-direction: column; gap: 18px;
}
.rp-stat-row { display: flex; flex-direction: column; gap: 4px; }
.rp-stat-num {
font-family: var(--serif);
font-size: 40px;
font-weight: 400;
line-height: 1;
color: #fff;
letter-spacing: -.02em;
}
.role-panel--manager .rp-stat-num { color: #A78BFA; }
.role-panel--owner   .rp-stat-num { color: #6EE7B7; }
.role-panel--tenant  .rp-stat-num { color: #7DD3FC; }
.role-panel--vendor  .rp-stat-num { color: #FCD34D; }
.rp-stat-lbl {
font-family: var(--mono); font-size: 10px;
letter-spacing: .18em; text-transform: uppercase;
color: rgba(255,255,255,.42);
}

@media (max-width: 900px) {
.role-panel { grid-template-columns: 1fr; padding: 64px 32px 56px; gap: 36px; min-height: 0; }
.rp-stat { border-left: none; border-top: 1px solid rgba(255,255,255,.08); padding: 28px 0 0; }
.role-panel .rp-g1 { width: 460px; height: 460px; top: -140px; right: -160px; }
.role-panel .rp-g2 { width: 360px; height: 360px; bottom: -140px; left: -140px; }
.role-panel .rp-ring { width: 360px; height: 360px; top: -80px; right: -80px; }
}
@media (max-width: 480px) {
.role-panel { padding: 48px 24px 40px; border-radius: 18px; }
.rp-stat-num { font-size: 32px; }
}
`;
const LANDING_HTML = `<!-- ══════════ GLOBAL BLOOM STAGE ══════════ -->
<div class="bloom-stage" aria-hidden="true">
<div class="orb orb-a"></div>
<div class="orb orb-b"></div>
<div class="orb orb-c"></div>
<div class="orb orb-d"></div>
</div>

<!-- ══════════ NAV ══════════ -->
<nav class="nav" id="nav">
<button class="nav-hamburger" id="hamburger" aria-label="Open menu" type="button" onclick="(function(b){var d=document.getElementById('navDrawer');if(!d)return;var o=d.classList.toggle('open');b.classList.toggle('open',o);document.body.style.overflow=o?'hidden':'';})(this)">
<span></span><span></span><span></span>
</button>
<a href="/" class="nav-logo" style="display:inline-flex;align-items:center;gap:10px;text-decoration:none;"><span class="nav-logo-light"><svg width=\"28\" height=\"28\" viewBox=\"0 0 100 100\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\" style=\"flex-shrink:0\"><rect width=\"100\" height=\"100\" rx=\"22\" fill=\"#F2F5F3\" stroke=\"#d1fae5\" stroke-width=\"2\"/><rect x=\"19\" y=\"14\" width=\"13\" height=\"72\" rx=\"4\" fill=\"#a7f3d0\"/><path d=\"M 32 20 L 32 80 A 28 28 0 1 0 32 20 Z\" fill=\"#064e3b\"/><rect x=\"19\" y=\"14\" width=\"13\" height=\"72\" rx=\"4\" fill=\"#a7f3d0\"/></svg><span style="display:inline-flex;align-items:baseline;"><span style=\"font-family:'Outfit',sans-serif;font-weight:700;letter-spacing:-0.03em;color:var(--text);font-size:22px;line-height:1;\">dwel</span><span style=\"font-family:'Outfit',sans-serif;font-weight:200;letter-spacing:0.04em;color:#94a3b8;margin-left:2px;font-size:22px;line-height:1;\">bh</span><span style=\"font-family:'Outfit',sans-serif;font-weight:500;letter-spacing:0.01em;color:#10b981;margin-left:1px;font-size:22px;line-height:1;\">.io</span></span></span><img class="nav-logo-dark" src="${dwelMarkV3.url}" alt="dwelbh" /></a>

<ul class="nav-links">
<li><a href="#solution">Platform</a></li>
<li><a href="#features">Features</a></li>
<li><a href="#audience">For Whom</a></li>
<li><a href="#pricing">Pricing</a></li>
</ul>
<div class="nav-right">
<button class="theme-toggle" id="themeToggle" title="Toggle dark mode" aria-label="Toggle dark mode" type="button"></button>
<a href="/auth" class="nav-cta-outline">Sign In</a>
<a href="/auth?mode=signup" class="nav-cta-solid">Request Access</a>
</div>
</nav>

<!-- ══════════ MOBILE DRAWER ══════════ -->
<div class="nav-drawer" id="navDrawer">
<div class="nav-drawer-theme">
<span class="nav-drawer-theme-label">Dark Mode</span>
<button class="theme-toggle" id="themeToggleMobile" aria-label="Toggle dark mode" type="button"></button>
</div>
<ul class="nav-drawer-links">
<li><a href="#solution" class="drawer-link">Platform</a></li>
<li><a href="#features" class="drawer-link">Features</a></li>
<li><a href="#audience" class="drawer-link">For Whom</a></li>
<li><a href="#pricing" class="drawer-link">Pricing</a></li>
</ul>
<div class="nav-drawer-actions">
<a href="/auth" class="btn-secondary">Sign In</a>
<a href="/auth?mode=signup" class="btn-primary">Request Access →</a>
</div>
</div>

<!-- ══════════ HERO ══════════ -->
<section class="hero" id="top">

<!-- v3 triad bloom -->
<div aria-hidden="true" class="bloom bloom-fill" style="width:420px;height:420px;top:-140px;right:-100px;background:#10B981;"></div>
<div aria-hidden="true" class="bloom bloom-fill" style="width:320px;height:320px;top:220px;left:-80px;background:#0EA5E9;"></div>
<div aria-hidden="true" class="bloom bloom-fill" style="width:280px;height:280px;bottom:-120px;right:18%;background:#7C3AED;"></div>
<div aria-hidden="true" class="bloom bloom-ring" style="width:180px;height:180px;top:60%;left:8%;color:#064E3B;"></div>

<!-- ── Animated background ── -->
<svg class="hero-bg-svg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<!-- Concentric rings centred slightly above mid -->
<g transform="translate(600, 370)">
<circle class="h-ring h-ring-1" r="220"/>
<circle class="h-ring h-ring-2" r="340"/>
<circle class="h-ring h-ring-3" r="460"/>
<circle class="h-ring h-ring-4" r="580"/>
</g>
<!-- Scattered dot constellation -->
<circle class="h-dot" cx="120" cy="140" r="1.8" fill="#064e3b" style="--dur:3.8s;--del:0s"/>
<circle class="h-dot" cx="195" cy="320" r="1.4" fill="#b8800a" style="--dur:5.2s;--del:.6s"/>
<circle class="h-dot" cx="80" cy="500" r="2.1" fill="#064e3b" style="--dur:4.1s;--del:1.1s"/>
<circle class="h-dot" cx="260" cy="660" r="1.5" fill="#064e3b" style="--dur:6s;--del:.3s"/>
<circle class="h-dot" cx="380" cy="100" r="1.6" fill="#b8800a" style="--dur:4.7s;--del:1.8s"/>
<circle class="h-dot" cx="430" cy="710" r="1.3" fill="#b8800a" style="--dur:5.5s;--del:.9s"/>
<circle class="h-dot" cx="600" cy="60" r="2.2" fill="#064e3b" style="--dur:3.5s;--del:.4s"/>
<circle class="h-dot" cx="600" cy="750" r="1.7" fill="#064e3b" style="--dur:4.9s;--del:2.1s"/>
<circle class="h-dot" cx="750" cy="90" r="1.5" fill="#b8800a" style="--dur:5.1s;--del:.7s"/>
<circle class="h-dot" cx="820" cy="680" r="2.0" fill="#064e3b" style="--dur:4.3s;--del:1.4s"/>
<circle class="h-dot" cx="950" cy="200" r="1.6" fill="#064e3b" style="--dur:6.2s;--del:.2s"/>
<circle class="h-dot" cx="990" cy="490" r="1.9" fill="#b8800a" style="--dur:3.9s;--del:1.6s"/>
<circle class="h-dot" cx="1090" cy="140" r="1.4" fill="#b8800a" style="--dur:5.7s;--del:.5s"/>
<circle class="h-dot" cx="1110" cy="600" r="2.0" fill="#064e3b" style="--dur:4.6s;--del:1.0s"/>
<circle class="h-dot" cx="1050" cy="740" r="1.3" fill="#064e3b" style="--dur:5.3s;--del:2.4s"/>
<!-- Corner arc lines — subtle sweep -->
<path class="h-arc" d="M0 200 Q200 0 400 80" stroke="#064e3b" stroke-width=".8" style="--dur:50s"/>
<path class="h-arc" d="M1200 150 Q1000 30 820 100" stroke="#b8800a" stroke-width=".7" style="--dur:65s"/>
<path class="h-arc" d="M50 700 Q300 800 500 720" stroke="#064e3b" stroke-width=".6" style="--dur:55s"/>
<path class="h-arc" d="M1150 700 Q900 780 700 720" stroke="#b8800a" stroke-width=".6" style="--dur:70s"/>
<!-- Small cross / plus marks -->
<g class="h-cross" style="--del:0s">
<line x1="150" y1="238" x2="150" y2="252" stroke="#064e3b" stroke-width=".9"/>
<line x1="143" y1="245" x2="157" y2="245" stroke="#064e3b" stroke-width=".9"/>
</g>
<g class="h-cross" style="--del:2s">
<line x1="1040" y1="310" x2="1040" y2="324" stroke="#b8800a" stroke-width=".9"/>
<line x1="1033" y1="317" x2="1047" y2="317" stroke="#b8800a" stroke-width=".9"/>
</g>
<g class="h-cross" style="--del:4s">
<line x1="480" y1="660" x2="480" y2="674" stroke="#064e3b" stroke-width=".9"/>
<line x1="473" y1="667" x2="487" y2="667" stroke="#064e3b" stroke-width=".9"/>
</g>
<g class="h-cross" style="--del:1.2s">
<line x1="720" y1="660" x2="720" y2="674" stroke="#b8800a" stroke-width=".9"/>
<line x1="713" y1="667" x2="727" y2="667" stroke="#b8800a" stroke-width=".9"/>
</g>
<!-- Diamond marks -->
<path d="M320 390 l7 -7 l7 7 l-7 7 Z" fill="none" stroke="#064e3b" stroke-width=".8" opacity=".2"/>
<path d="M880 390 l7 -7 l7 7 l-7 7 Z" fill="none" stroke="#b8800a" stroke-width=".8" opacity=".18"/>
</svg>
<div class="hero-inner">
<div class="eyebrow">
<div class="eyebrow-pip">
<div class="pip-dot"></div>
Now Onboarding · Bahrain
</div>
<span class="eyebrow-slash">Property OS · GCC</span>
</div>

<h1 class="hero-h1">
The OS for<br>
<em>institutional</em><br>
<span class="soft">real estate.</span>
</h1>

<p class="hero-sub">
One RERA-compliant platform for <strong>managers, owners, and tenants</strong> across the GCC.
</p>

<div class="hero-actions">
<a href="/auth?mode=signup" class="btn-primary">Request Founding Access →</a>
<a href="#solution" class="btn-secondary">See the Platform</a>
</div>

</div>
</section>

<!-- ══════════ AUDIENCE — editorial role panels ══════════ -->
<section class="section section-alt" id="audience">
<div class="sec-header centered sr">
<div class="sec-eyebrow">
<div class="ey-line"></div>
<span class="ey-text">Who It's For</span>
<div class="ey-line" style="transform:scaleX(-1)"></div>
</div>
<h2 class="sec-h2">One platform.<br>Four <em>stakeholders.</em></h2>
</div>

<div class="aud-stack">

<!-- PROPERTY MANAGER -->
<article class="role-panel role-panel--manager sr d1">
<div class="rp-g1"></div><div class="rp-g2"></div><div class="rp-ring"></div>
<div class="rp-body">
<div class="rp-kicker">For PM Firms</div>
<h3 class="rp-h">Operate <em>portfolios,</em><br>not spreadsheets.</h3>
<p class="rp-sub">Replace the manual back-office with a RERA-compliant operating layer. Dispatch maintenance, run AGMs, and reconcile rent across every building from one console.</p>
<a href="/auth?mode=signup" class="rp-cta">For Property Managers →</a>
</div>
<div class="rp-stat">
<div class="rp-stat-row"><div class="rp-stat-num">1-click</div><div class="rp-stat-lbl">Reconciliation</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">Auto</div><div class="rp-stat-lbl">RERA Audit Trail</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">∞</div><div class="rp-stat-lbl">Buildings · Units</div></div>
</div>
</article>

<!-- OWNER / CHAIRMAN -->
<article class="role-panel role-panel--owner sr d2">
<div class="rp-g1"></div><div class="rp-g2"></div><div class="rp-ring"></div>
<div class="rp-body">
<div class="rp-kicker">For Owners & Chairmen</div>
<h3 class="rp-h">Run your asset.<br>Run your <em>board.</em></h3>
<p class="rp-sub">Live yield, collection, and tax visibility for buy-to-let investors. OA chairmen run AGMs, proxy votes, and service-charge cycles under Resolution 1/2020 — without a single PDF.</p>
<a href="/auth?mode=signup" class="rp-cta">For Owners →</a>
</div>
<div class="rp-stat">
<div class="rp-stat-row"><div class="rp-stat-num">Real-time</div><div class="rp-stat-lbl">Yield Dashboard</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">Digital</div><div class="rp-stat-lbl">AGM & Proxy Vote</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">10%</div><div class="rp-stat-lbl">Municipal Tax Tracked</div></div>
</div>
</article>

<!-- TENANT -->
<article class="role-panel role-panel--tenant sr d3">
<div class="rp-g1"></div><div class="rp-g2"></div><div class="rp-ring"></div>
<div class="rp-body">
<div class="rp-kicker">For Tenants</div>
<h3 class="rp-h">Pay rent in <em>seconds.</em><br>No fees. No paper.</h3>
<p class="rp-sub">Scan a locked EMVCo QR, settle through BenefitPay, and receive an audited receipt instantly. Track maintenance and book lifestyle services from one app.</p>
<a href="/auth?mode=signup" class="rp-cta">For Tenants →</a>
</div>
<div class="rp-stat">
<div class="rp-stat-row"><div class="rp-stat-num">0%</div><div class="rp-stat-lbl">Transaction Fee</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">QR</div><div class="rp-stat-lbl">EMVCo Locked</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">24/7</div><div class="rp-stat-lbl">Maintenance Tracking</div></div>
</div>
</article>

<!-- DEVELOPER / INSTITUTIONAL -->
<article class="role-panel role-panel--vendor sr d4">
<div class="rp-g1"></div><div class="rp-g2"></div><div class="rp-ring"></div>
<div class="rp-body">
<div class="rp-kicker">For Developers & Vendors</div>
<h3 class="rp-h">Hand over with<br><em>compliance</em> built-in.</h3>
<p class="rp-sub">Master-developers and service vendors plug into a single regulated rail — CBB-aligned settlement, RERA strata registration, and MoF municipal filing handled per unit, per lease.</p>
<a href="/auth?mode=signup" class="rp-cta">For Institutions →</a>
</div>
<div class="rp-stat">
<div class="rp-stat-row"><div class="rp-stat-num">CBB</div><div class="rp-stat-lbl">Zero Liability Rail</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">RERA</div><div class="rp-stat-lbl">Strata Aligned</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">MoF</div><div class="rp-stat-lbl">Auto-Filed Tax</div></div>
</div>
</article>

</div>
</section>

<!-- ══════════ SOLUTION ══════════ -->
<section class="section" id="solution">
<div class="sec-header sr">
<div class="sec-eyebrow"><div class="ey-line"></div><span class="ey-text">The Platform</span></div>
<h2 class="sec-h2">One <em>OS</em> for every stakeholder<br>in the property lifecycle.</h2>
</div>
<div class="sol-grid">
<div class="sol-card sr d1">
<div class="sol-n">01</div>
<div class="sol-icon-wrap">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 2L12.4 7.6H18.4L13.7 11.2L15.6 17L10 13.4L4.4 17L6.3 11.2L1.6 7.6H7.6L10 2Z" stroke="var(--gold)" stroke-width="1.2" fill="none"/></svg>
</div>
<div class="sol-title">Zero-Fee Rent<br>Collection Rail</div>
<div class="sol-desc">Tenants pay landlords directly via BenefitPay. Auto-generated, locked EMVCo QR codes create a fully audited trail — zero fees, zero Central Bank liability.</div>
<span class="sol-tag">BenefitPay · EMVCo · Zero Fee</span>
</div>
<div class="sol-card sr d2">
<div class="sol-n">02</div>
<div class="sol-icon-wrap">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><rect x="3" y="2" width="14" height="16" rx="2" stroke="var(--gold)" stroke-width="1.2"/><line x1="7" y1="7" x2="13" y2="7" stroke="var(--gold)" stroke-width="1.2"/><line x1="7" y1="10" x2="13" y2="10" stroke="var(--gold)" stroke-width="1.2"/><line x1="7" y1="13" x2="10" y2="13" stroke="var(--gold)" stroke-width="1.2"/></svg>
</div>
<div class="sol-title">Automated HOA<br>Billing & AGM</div>
<div class="sol-desc">Quarterly service charges, AGM proxy voting, and OA board registration — fully automated under Bahrain Resolution 1/2020.</div>
<span class="sol-tag">RERA Strata · OA Bylaws</span>
</div>
<div class="sol-card sr d3">
<div class="sol-n">03</div>
<div class="sol-icon-wrap">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="var(--gold)" stroke-width="1.2"/><circle cx="10" cy="10" r="3" stroke="var(--gold)" stroke-width="1.2"/><line x1="10" y1="3" x2="10" y2="1" stroke="var(--gold)" stroke-width="1.2"/></svg>
</div>
<div class="sol-title">Real-Time Owner<br>Asset Intelligence</div>
<div class="sol-desc">Remote landlords get a live dashboard of collection status, maintenance history, municipal tax filings, and portfolio performance. Full visibility, zero overhead.</div>
<span class="sol-tag">Live Dashboard · BHD Reporting</span>
</div>
<div class="sol-card sr d1">
<div class="sol-n">04</div>
<div class="sol-icon-wrap">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 2L17 6V14L10 18L3 14V6L10 2Z" stroke="var(--gold)" stroke-width="1.2" fill="none"/><path d="M10 6L14 8.5V13.5L10 16L6 13.5V8.5L10 6Z" stroke="var(--gold)" stroke-width="1" stroke-dasharray="2 1" fill="none"/></svg>
</div>
<div class="sol-title">RERA Compliance<br>Automation</div>
<div class="sol-desc">Auto-generated audit reports, CID clearance tracking, and Strata license renewals. Every compliance obligation surfaced, tracked, and filed before it becomes a penalty.</div>
<span class="sol-tag">RERA · MoF · CBB Compliant</span>
</div>
<div class="sol-card sr d2">
<div class="sol-n">05</div>
<div class="sol-icon-wrap">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 3V17M7 6H13M5 10H15M7 14H13" stroke="var(--gold)" stroke-width="1.2" stroke-linecap="round"/></svg>
</div>
<div class="sol-title">Municipal Tax<br>Tracking & Filing</div>
<div class="sol-desc">The 10% expat municipal tax, calculated and tracked automatically against every lease. Filing documentation generated and archived with MoF reference numbers.</div>
<span class="sol-tag">10% Tax · MoF Filing</span>
</div>
<div class="sol-card sr d3">
<div class="sol-n">06</div>
<div class="sol-icon-wrap">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="8" r="4" stroke="var(--gold)" stroke-width="1.2"/><path d="M4 17C4 14.2 6.7 12 10 12s6 2.2 6 5" stroke="var(--gold)" stroke-width="1.2" stroke-linecap="round"/></svg>
</div>
<div class="sol-title">Concierge<br>Marketplace</div>
<div class="sol-desc">High-margin lifestyle services delivered through an integrated Tap Payments Destinations split. Revenue share for PMs, seamless convenience for residents.</div>
<span class="sol-tag">Tap Payments · Destinations</span>
</div>
</div>
</section>

<!-- ══════════ FEATURES ══════════ -->
<section class="section section-alt" id="features">
<div aria-hidden="true" class="bloom bloom-soft" style="width:520px;height:520px;top:-160px;right:-180px;background:#D97706;"></div>
<div aria-hidden="true" class="bloom bloom-soft" style="width:380px;height:380px;bottom:-140px;left:-120px;background:#064E3B;"></div>
<div class="sec-header sr">
<div class="sec-eyebrow"><div class="ey-line"></div><span class="ey-text">How It Works</span></div>
<h2 class="sec-h2">Built for the <em>operator.</em><br>Designed for trust.</h2>
</div>
<div class="feat-layout">
<div class="feat-list">
<div class="feat-item act sr d1">
<div class="feat-n">01</div>
<div class="feat-title">Locked QR Rent Collection</div>
<div class="feat-desc">Auto-generated EMVCo QR codes for every unit. Tenants photograph their bank confirmation. One-click landlord approval creates a fully audited, immutable receipt — no manual reconciliation, no disputed payments.</div>
</div>
<div class="feat-item sr d2">
<div class="feat-n">02</div>
<div class="feat-title">Strata Board Portal</div>
<div class="feat-desc">Complete digital governance for Owners Associations — service charge notices, AGM agendas, proxy votes, board resolutions, and RERA-compliant meeting minutes.</div>
</div>
<div class="feat-item sr d3">
<div class="feat-n">03</div>
<div class="feat-title">Owner Transparency Layer</div>
<div class="feat-desc">Buy-to-let investors access a private dashboard showing collection rate, lease expiry, service charge liability, maintenance history, and municipal tax position — in real-time, from any device.</div>
</div>
<div class="feat-item sr d4">
<div class="feat-n">04</div>
<div class="feat-title">Compliance Intelligence</div>
<div class="feat-desc">AI-driven compliance calendar surfaces every RERA obligation before it's due. CID renewals, Strata license anniversaries, and MoF filing deadlines — automatically routed to the responsible party.</div>
</div>
</div>

<div class="feat-visual sr d2">
<div class="fv-panel">
<div class="fv-header">
<div class="fv-hdot"></div><div class="fv-hdot"></div><div class="fv-hdot"></div>
<span style="margin-left:8px;">Payment Collection — Unit 4B</span>
</div>
<div class="fv-body">
<div class="pay-card">
<div class="pay-label">Rent Invoice · Aug 2025</div>
<div class="pay-amount"><span>BHD</span>850.000</div>
<div class="pay-sub">Tower 3, Unit 4B · Ahmed Al Dosari</div>
<div class="pay-hr"></div>
<div class="pay-foot">
<div class="pay-badge"><div class="pay-badge-dot"></div>EMVCo Locked</div>
<div class="qr-block"><div class="qr-inner"></div></div>
</div>
</div>
<div class="pay-steps">
<div class="pay-step">
<span class="step-n">01</span>
Tenant scans QR or pays via BenefitPay
<span class="step-check">✓</span>
</div>
<div class="pay-step">
<span class="step-n">02</span>
Tenant uploads payment screenshot
<span class="step-check">✓</span>
</div>
<div class="pay-step">
<span class="step-n">03</span>
Landlord approves in one click
<span class="step-check pending">○</span>
</div>
<div class="pay-step" style="opacity:.5;">
<span class="step-n">04</span>
Audited receipt auto-archived
<span class="step-check pending">○</span>
</div>
</div>
</div>
</div>
</div>
</div>
</section>

<!-- ══════════ VALUE BAND ══════════ -->
<div class="metrics-band">
<div class="metrics-grid">
<div class="metric-item sr">
<div class="metric-num">0<sup>%</sup></div>
<div class="metric-lbl">Transaction fee on<br>all rent collections — ever</div>
</div>
<div class="metric-item sr d1">
<div class="metric-num" style="font-size:clamp(28px,3vw,42px);line-height:1.15;">1-click</div>
<div class="metric-lbl">Landlord rent approval.<br>Full audit trail, zero manual work</div>
</div>
<div class="metric-item sr d2">
<div class="metric-num" style="font-size:clamp(28px,3vw,42px);line-height:1.15;">Real‑time</div>
<div class="metric-lbl">Owner visibility into collection,<br>tax, and compliance status</div>
</div>
<div class="metric-item sr d3">
<div class="metric-num">GCC</div>
<div class="metric-lbl">Built for Bahrain's regulatory<br>framework. Ready to expand</div>
</div>
</div>
</div>

<!-- ══════════ AUDIENCE — editorial role panels ══════════ -->
<section class="section section-alt" id="audience">
<div class="sec-header centered sr">
<div class="sec-eyebrow">
<div class="ey-line"></div>
<span class="ey-text">Who It's For</span>
<div class="ey-line" style="transform:scaleX(-1)"></div>
</div>
<h2 class="sec-h2">One platform.<br>Four <em>stakeholders.</em></h2>
</div>

<div class="aud-stack">

<!-- PROPERTY MANAGER -->
<article class="role-panel role-panel--manager sr d1">
<div class="rp-g1"></div><div class="rp-g2"></div><div class="rp-ring"></div>
<div class="rp-body">
<div class="rp-kicker">For PM Firms</div>
<h3 class="rp-h">Operate <em>portfolios,</em><br>not spreadsheets.</h3>
<p class="rp-sub">Replace the manual back-office with a RERA-compliant operating layer. Dispatch maintenance, run AGMs, and reconcile rent across every building from one console.</p>
<a href="/auth?mode=signup" class="rp-cta">For Property Managers →</a>
</div>
<div class="rp-stat">
<div class="rp-stat-row"><div class="rp-stat-num">1-click</div><div class="rp-stat-lbl">Reconciliation</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">Auto</div><div class="rp-stat-lbl">RERA Audit Trail</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">∞</div><div class="rp-stat-lbl">Buildings · Units</div></div>
</div>
</article>

<!-- OWNER / CHAIRMAN -->
<article class="role-panel role-panel--owner sr d2">
<div class="rp-g1"></div><div class="rp-g2"></div><div class="rp-ring"></div>
<div class="rp-body">
<div class="rp-kicker">For Owners & Chairmen</div>
<h3 class="rp-h">Run your asset.<br>Run your <em>board.</em></h3>
<p class="rp-sub">Live yield, collection, and tax visibility for buy-to-let investors. OA chairmen run AGMs, proxy votes, and service-charge cycles under Resolution 1/2020 — without a single PDF.</p>
<a href="/auth?mode=signup" class="rp-cta">For Owners →</a>
</div>
<div class="rp-stat">
<div class="rp-stat-row"><div class="rp-stat-num">Real-time</div><div class="rp-stat-lbl">Yield Dashboard</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">Digital</div><div class="rp-stat-lbl">AGM & Proxy Vote</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">10%</div><div class="rp-stat-lbl">Municipal Tax Tracked</div></div>
</div>
</article>

<!-- TENANT -->
<article class="role-panel role-panel--tenant sr d3">
<div class="rp-g1"></div><div class="rp-g2"></div><div class="rp-ring"></div>
<div class="rp-body">
<div class="rp-kicker">For Tenants</div>
<h3 class="rp-h">Pay rent in <em>seconds.</em><br>No fees. No paper.</h3>
<p class="rp-sub">Scan a locked EMVCo QR, settle through BenefitPay, and receive an audited receipt instantly. Track maintenance and book lifestyle services from one app.</p>
<a href="/auth?mode=signup" class="rp-cta">For Tenants →</a>
</div>
<div class="rp-stat">
<div class="rp-stat-row"><div class="rp-stat-num">0%</div><div class="rp-stat-lbl">Transaction Fee</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">QR</div><div class="rp-stat-lbl">EMVCo Locked</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">24/7</div><div class="rp-stat-lbl">Maintenance Tracking</div></div>
</div>
</article>

<!-- DEVELOPER / INSTITUTIONAL -->
<article class="role-panel role-panel--vendor sr d4">
<div class="rp-g1"></div><div class="rp-g2"></div><div class="rp-ring"></div>
<div class="rp-body">
<div class="rp-kicker">For Developers & Vendors</div>
<h3 class="rp-h">Hand over with<br><em>compliance</em> built-in.</h3>
<p class="rp-sub">Master-developers and service vendors plug into a single regulated rail — CBB-aligned settlement, RERA strata registration, and MoF municipal filing handled per unit, per lease.</p>
<a href="/auth?mode=signup" class="rp-cta">For Institutions →</a>
</div>
<div class="rp-stat">
<div class="rp-stat-row"><div class="rp-stat-num">CBB</div><div class="rp-stat-lbl">Zero Liability Rail</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">RERA</div><div class="rp-stat-lbl">Strata Aligned</div></div>
<div class="rp-stat-row"><div class="rp-stat-num">MoF</div><div class="rp-stat-lbl">Auto-Filed Tax</div></div>
</div>
</article>

</div>
</section>

<!-- ══════════ COMPLIANCE ══════════ -->
<section class="section section-alt" id="compliance">
<div class="comp-layout">
<div class="sr">
<div class="sec-header">
<div class="sec-eyebrow"><div class="ey-line"></div><span class="ey-text">Regulatory Alignment</span></div>
<h2 class="sec-h2">Built <em>inside</em> Bahrain's<br>regulatory framework.</h2>
<p class="sec-lead">Architected from day one around Bahrain's environment — not retrofitted to it. Zero Central Bank licensing liability. Full RERA, CBB, and MoF alignment.</p>
</div>
<p class="problem-prose">Our zero-liability architecture means dwelbh <strong>never touches the money</strong> — tenants pay landlords directly. dwelbh is the audit layer, not the payment processor.</p>
</div>
<div class="comp-badges sr d2">
<div class="comp-badge">
<div class="comp-badge-icon">
<svg width="28" height="28" viewBox="0 0 28 28" fill="none"><path d="M14 3L24 8V20L14 25L4 20V8L14 3Z" stroke="var(--gold)" stroke-width="1.3" fill="none"/><path d="M10 14L13 17L18 11" stroke="var(--leaf)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
</div>
<div class="cb-name">RERA Strata</div>
<div class="cb-desc">Full alignment with Bahrain RERA Strata Regulations. Board registration, service charge audits, AGM governance.</div>
<div class="cb-status">Active Compliance</div>
</div>
<div class="comp-badge">
<div class="comp-badge-icon">
<svg width="28" height="28" viewBox="0 0 28 28" fill="none"><rect x="5" y="8" width="18" height="14" rx="2" stroke="var(--gold)" stroke-width="1.3"/><path d="M9 8V6a5 5 0 0110 0v2" stroke="var(--gold)" stroke-width="1.3" stroke-linecap="round"/><circle cx="14" cy="15" r="2" fill="var(--gold)" opacity=".5"/></svg>
</div>
<div class="cb-name">CBB Framework</div>
<div class="cb-desc">Zero payment processing liability. Decoupled architecture avoids Central Bank of Bahrain licensing requirements entirely.</div>
<div class="cb-status">Zero Liability</div>
</div>
<div class="comp-badge">
<div class="comp-badge-icon">
<svg width="28" height="28" viewBox="0 0 28 28" fill="none"><path d="M7 20V10L14 5l7 5v10H7Z" stroke="var(--gold)" stroke-width="1.3" fill="none"/><path d="M11 20v-5h6v5" stroke="var(--gold)" stroke-width="1.3"/></svg>
</div>
<div class="cb-name">MoF Tax Filing</div>
<div class="cb-desc">10% expat municipal tax tracking, calculation, and Bahrain Ministry of Finance documentation — automated per lease.</div>
<div class="cb-status">Auto-Filed</div>
</div>
<div class="comp-badge">
<div class="comp-badge-icon">
<svg width="28" height="28" viewBox="0 0 28 28" fill="none"><path d="M14 4L17.5 11H25l-6 4.5 2.3 7L14 18.5 6.7 22.5 9 15.5 3 11h7.5L14 4Z" stroke="var(--gold)" stroke-width="1.3" fill="none"/></svg>
</div>
<div class="cb-name">Shariah Aligned</div>
<div class="cb-desc">Payment architecture and fee structures designed with Islamic financial principles. No interest, no ambiguous fee structures.</div>
<div class="cb-status">Fully Aligned</div>
</div>
</div>
</div>
</section>

<!-- ══════════ PRICING ══════════ -->
<section class="section" id="pricing">
<div class="sec-header centered sr">
<div class="sec-eyebrow">
<div class="ey-line"></div><span class="ey-text">Pricing</span>
<div class="ey-line" style="transform:scaleX(-1)"></div>
</div>
<h2 class="sec-h2">Transparent pricing.<br><em>No hidden fees.</em></h2>
<p class="sec-lead">All plans include zero-fee rent collection. You pay for the platform — never a cut of your rent.</p>
</div>
<div class="price-grid">
<div class="price-card sr d1">
<div class="price-tier">Starter</div>
<div class="price-val"><sup>BHD</sup>49<sub>/mo</sub></div>
<div class="price-unit">Up to 25 units</div>
<div class="price-hr"></div>
<ul class="pf-list">
<li class="pf-item">Zero-fee rent collection rail</li>
<li class="pf-item">EMVCo QR generation</li>
<li class="pf-item">Owner dashboard access</li>
<li class="pf-item">Basic compliance calendar</li>
<li class="pf-item">Email support</li>
</ul>
<a href="#" class="price-btn outline">Get Started</a>
</div>
<div class="price-card feat sr d2">
<div class="featured-tag">Most Popular</div>
<div class="price-tier">Professional</div>
<div class="price-val"><sup>BHD</sup>149<sub>/mo</sub></div>
<div class="price-unit">Up to 150 units</div>
<div class="price-hr"></div>
<ul class="pf-list">
<li class="pf-item">Everything in Starter</li>
<li class="pf-item">Full HOA billing automation</li>
<li class="pf-item">AGM voting & governance portal</li>
<li class="pf-item">RERA audit report generation</li>
<li class="pf-item">Municipal tax tracking & filing</li>
<li class="pf-item">Concierge marketplace access</li>
<li class="pf-item">Priority support</li>
</ul>
<a href="#" class="price-btn solid">Request Access</a>
</div>
<div class="price-card sr d3">
<div class="price-tier">Enterprise</div>
<div class="price-val" style="font-size:38px;line-height:1.1;">Custom</div>
<div class="price-unit">Unlimited units</div>
<div class="price-hr"></div>
<ul class="pf-list">
<li class="pf-item">Everything in Professional</li>
<li class="pf-item">White-label options</li>
<li class="pf-item">Custom integrations & API</li>
<li class="pf-item">Dedicated account manager</li>
<li class="pf-item">On-site onboarding & SLA</li>
</ul>
<a href="#" class="price-btn outline">Talk to Sales</a>
</div>
</div>
</section>

<!-- ══════════ CTA ══════════ -->
<div class="section-cta">
<div aria-hidden="true" class="bloom bloom-fill" style="width:340px;height:340px;top:40px;left:calc(50% - 320px);background:#7C3AED;"></div>
<div aria-hidden="true" class="bloom bloom-fill" style="width:340px;height:340px;top:180px;left:calc(50% - 130px);background:#0EA5E9;"></div>
<div aria-hidden="true" class="bloom bloom-fill" style="width:340px;height:340px;top:60px;left:calc(50% + 60px);background:#10B981;"></div>
<div class="sr">
<div class="sec-eyebrow" style="justify-content:center;">
<div class="ey-line"></div><span class="ey-text">Early Access</span>
<div class="ey-line" style="transform:scaleX(-1)"></div>
</div>
</div>
<h2 class="cta-h2 sr d1">Become a<br><em>Founding Partner.</em></h2>
<p class="cta-sub sr d2">We're onboarding a select group of institutional property managers in Bahrain. Founding partners receive lifetime preferred pricing, direct product influence, and co-branded RERA compliance materials.</p>
<div class="cta-actions sr d3">
<a href="#" class="btn-primary">Apply for Founding Access →</a>
<a href="#" class="btn-secondary">Schedule a Demo</a>
</div>
<div class="cta-note sr d4">Limited to 10 founding partners · Bahrain & GCC only</div>
</div>

<!-- ══════════ FOOTER ══════════ -->
<footer class="footer">
<div class="footer-top">
<div>
<div class="footer-logo-mark" style="display:inline-flex;align-items:center;gap:12px;"><svg width=\"28\" height=\"28\" viewBox=\"0 0 100 100\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\" style=\"flex-shrink:0\"><rect width=\"100\" height=\"100\" rx=\"22\" fill=\"#031210\" stroke=\"rgba(16,185,129,.35)\" stroke-width=\"2\"/><rect x=\"19\" y=\"14\" width=\"13\" height=\"72\" rx=\"4\" fill=\"#a7f3d0\"/><path d=\"M 32 20 L 32 80 A 28 28 0 1 0 32 20 Z\" fill=\"#064e3b\"/><rect x=\"19\" y=\"14\" width=\"13\" height=\"72\" rx=\"4\" fill=\"#a7f3d0\"/></svg><span style="display:inline-flex;align-items:baseline;"><span style=\"font-family:\'Outfit\',sans-serif;font-weight:700;letter-spacing:-0.03em;color:#ffffff;font-size:24px;line-height:1;\">dwel</span><span style=\"font-family:\'Outfit\',sans-serif;font-weight:200;letter-spacing:0.04em;color:rgba(255,255,255,.4);margin-left:2px;font-size:24px;line-height:1;\">bh</span><span style=\"font-family:\'Outfit\',sans-serif;font-weight:500;letter-spacing:0.01em;color:#10b981;margin-left:1px;font-size:24px;line-height:1;\">.io</span></span></div>
<p class="footer-brand-desc">The Property OS for the GCC's institutional real estate market. RERA-compliant, CBB-aligned, zero-fee.</p>
</div>
<div>
<div class="footer-col-title">Platform</div>
<ul class="footer-links">
<li><a href="#">Rent Collection</a></li>
<li><a href="#">HOA Management</a></li>
<li><a href="#">Owner Dashboard</a></li>
<li><a href="#">Compliance Suite</a></li>
<li><a href="#">Concierge</a></li>
</ul>
</div>
<div>
<div class="footer-col-title">Company</div>
<ul class="footer-links">
<li><a href="#">About dwelbh</a></li>
<li><a href="#">Founding Partners</a></li>
<li><a href="#">Blog</a></li>
<li><a href="#">Careers</a></li>
<li><a href="#">Contact</a></li>
</ul>
</div>
<div>
<div class="footer-col-title">Legal</div>
<ul class="footer-links">
<li><a href="#">Privacy Policy</a></li>
<li><a href="#">Terms of Service</a></li>
<li><a href="#">RERA Compliance</a></li>
<li><a href="#">CBB Framework</a></li>
</ul>
</div>
</div>
<div class="footer-bottom">
<div class="footer-legal">© 2025 dwelbh · Bahrain · All rights reserved</div>
<div class="footer-badges">
<span class="f-badge">RERA Aligned</span>
<span class="f-badge">CBB Framework</span>
<span class="f-badge">MoF Compliant</span>
</div>
</div>
</footer>`;

function Landing() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) navigate({ to: "/post-auth" });
  }, [user, loading, navigate]);

  useEffect(() => {
    // Theme — default to dark when nothing saved.
    const html = document.documentElement;
    const saved = localStorage.getItem("dwel-theme") || "dark";
    html.setAttribute("data-theme", saved);
    const setTheme = (next: string) => {
      html.setAttribute("data-theme", next);
      localStorage.setItem("dwel-theme", next);
    };
    // Re-query inside RAF so nodes from dangerouslySetInnerHTML exist.
    let tt: HTMLElement | null = null;
    let ttm: HTMLElement | null = null;
    const toggle = () => setTheme(html.getAttribute("data-theme") === "dark" ? "light" : "dark");
    const raf = requestAnimationFrame(() => {
      tt = document.getElementById("themeToggle");
      ttm = document.getElementById("themeToggleMobile");
      tt?.addEventListener("click", toggle);
      ttm?.addEventListener("click", toggle);
    });

    // Hamburger toggle is wired via inline onclick in markup so it works
    // even before React hydrates. We only need the close-on-link / close
    // helpers here.
    const hamburger = document.getElementById("hamburger");
    const drawer = document.getElementById("navDrawer");

    const closeDrawer = () => {
      drawer?.classList.remove("open");
      hamburger?.classList.remove("open");
      document.body.style.overflow = "";
    };
    const drawerLinks = document.querySelectorAll(".drawer-link");
    drawerLinks.forEach((l) => l.addEventListener("click", closeDrawer));
    const onDrawerClick = (e: Event) => { if (e.target === drawer) closeDrawer(); };
    drawer?.addEventListener("click", onDrawerClick);

    // Sticky nav
    const nav = document.getElementById("nav");
    const onScroll = () => nav?.classList.toggle("stuck", window.scrollY > 20);
    window.addEventListener("scroll", onScroll, { passive: true });

    // Scroll reveal
    const srEls = document.querySelectorAll(".sr");
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); obs.unobserve(e.target); }
      }),
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
    );
    srEls.forEach((el) => obs.observe(el));
    // Safety: reveal everything after 400ms so nothing can stay invisible
    const srFallback = window.setTimeout(() => {
      document.querySelectorAll(".sr").forEach((el) => el.classList.add("in"));
    }, 400);

    // Feature hover
    const featItems = document.querySelectorAll(".feat-item");
    const featHandlers: Array<() => void> = [];
    featItems.forEach((item) => {
      const h = () => {
        featItems.forEach((f) => f.classList.remove("act"));
        item.classList.add("act");
      };
      item.addEventListener("mouseenter", h);
      item.addEventListener("touchstart", h, { passive: true } as AddEventListenerOptions);
      featHandlers.push(() => {
        item.removeEventListener("mouseenter", h);
        item.removeEventListener("touchstart", h);
      });
    });

    // Hook auth CTAs (Sign In + Request/Apply/Get Started)
    const ctaClick = (e: Event) => {
      const t = e.target as HTMLElement;
      const el = t.closest("button, a") as HTMLElement | null;
      if (!el) return;
      const txt = (el.textContent || "").toLowerCase();
      if (!txt) return;
      const goSignup = /request access|founding|get started|apply|schedule|talk to sales/.test(txt);
      const goSignin = /sign in/.test(txt);
      if (goSignup) {
        e.preventDefault();
        closeDrawer();
        navigate({ to: "/auth", search: { mode: "signup" } });
      } else if (goSignin) {
        e.preventDefault();
        closeDrawer();
        navigate({ to: "/auth" });
      }
    };
    document.addEventListener("click", ctaClick);

    return () => {
      cancelAnimationFrame(raf);
      tt?.removeEventListener("click", toggle);
      ttm?.removeEventListener("click", toggle);
      void hamburger;
      drawerLinks.forEach((l) => l.removeEventListener("click", closeDrawer));
      drawer?.removeEventListener("click", onDrawerClick);
      window.removeEventListener("scroll", onScroll);
      obs.disconnect();
      window.clearTimeout(srFallback);
      featHandlers.forEach((fn) => fn());
      document.removeEventListener("click", ctaClick);
    };
  }, [navigate]);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: LANDING_STYLE }} />
      <div dangerouslySetInnerHTML={{ __html: LANDING_HTML }} />
    </>
  );
}
