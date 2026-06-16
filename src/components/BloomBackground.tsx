/**
 * Animated bloom orbs background — extracted from the landing page so
 * the same calming, role-coloured motif can be reused on auth and other
 * marketing-adjacent surfaces.
 *
 * Render once at the top of a full-viewport layout. It is `position: fixed`,
 * pointer-events: none, and respects `prefers-reduced-motion`.
 */
export function BloomBackground() {
  return (
    <>
      <style>{BLOOM_CSS}</style>
      <div className="dwel-bloom-stage" aria-hidden="true">
        <div className="dwel-orb dwel-orb-a" />
        <div className="dwel-orb dwel-orb-b" />
        <div className="dwel-orb dwel-orb-c" />
        <div className="dwel-orb dwel-orb-d" />
      </div>
    </>
  );
}

const BLOOM_CSS = `
.dwel-bloom-stage {
  position: fixed; inset: 0;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
  mix-blend-mode: multiply;
  opacity: .28;
}
[data-theme="dark"] .dwel-bloom-stage,
.dark .dwel-bloom-stage {
  mix-blend-mode: screen;
  opacity: .38;
}
.dwel-bloom-stage .dwel-orb {
  position: absolute;
  border-radius: 9999px;
  filter: blur(70px);
  will-change: transform, opacity;
  opacity: .8;
}
.dwel-orb-a { width: 480px; height: 480px; background: #7C3AED; top: -10%; left: -8%;  animation: dwel-drift-a 46s ease-in-out infinite alternate, dwel-breathe 9s  ease-in-out infinite; }
.dwel-orb-b { width: 420px; height: 420px; background: #0EA5E9; top:  55%; left: -6%;  animation: dwel-drift-b 52s ease-in-out infinite alternate, dwel-breathe 11s ease-in-out infinite -2s; }
.dwel-orb-c { width: 460px; height: 460px; background: #10B981; top:  -8%; right: -10%; animation: dwel-drift-c 49s ease-in-out infinite alternate, dwel-breathe 10s ease-in-out infinite -4s; }
.dwel-orb-d { width: 380px; height: 380px; background: #D97706; bottom: -12%; right: -4%; animation: dwel-drift-d 55s ease-in-out infinite alternate, dwel-breathe 12s ease-in-out infinite -6s; }
@keyframes dwel-drift-a {
  0%   { transform: translate(0,0) scale(1); }
  35%  { transform: translate(32vw, 28vh) scale(1.05); }
  55%  { transform: translate(36vw, 30vh) scale(1.08); opacity: 1; }
  70%  { transform: translate(28vw, 42vh) scale(1.02); }
  100% { transform: translate(10vw, 70vh) scale(.98); }
}
@keyframes dwel-drift-b {
  0%   { transform: translate(0,0) scale(1); }
  30%  { transform: translate(30vw, -18vh) scale(1.04); }
  55%  { transform: translate(38vw, -26vh) scale(1.07); opacity: 1; }
  75%  { transform: translate(46vw, -10vh) scale(1.02); }
  100% { transform: translate(58vw, 6vh) scale(1); }
}
@keyframes dwel-drift-c {
  0%   { transform: translate(0,0) scale(1); }
  40%  { transform: translate(-22vw, 36vh) scale(1.05); }
  70%  { transform: translate(-14vw, 58vh) scale(1.02); }
  100% { transform: translate(-30vw, 72vh) scale(.96); }
}
@keyframes dwel-drift-d {
  0%   { transform: translate(0,0) scale(1); }
  35%  { transform: translate(-24vw, -32vh) scale(1.04); }
  65%  { transform: translate(-36vw, -54vh) scale(1.06); }
  100% { transform: translate(-48vw, -70vh) scale(1); }
}
@keyframes dwel-breathe {
  0%,100% { opacity: .65; }
  50%     { opacity: .85; }
}
@media (prefers-reduced-motion: reduce) {
  .dwel-bloom-stage .dwel-orb { animation: none !important; }
}
@media (max-width: 768px) {
  .dwel-bloom-stage .dwel-orb { filter: blur(48px); }
  .dwel-orb-a { width: 280px; height: 280px; }
  .dwel-orb-b { width: 260px; height: 260px; }
  .dwel-orb-c { width: 280px; height: 280px; }
  .dwel-orb-d { width: 240px; height: 240px; }
  .dwel-bloom-stage { opacity: .24; }
  [data-theme="dark"] .dwel-bloom-stage,
  .dark .dwel-bloom-stage { opacity: .32; }
}
`;
