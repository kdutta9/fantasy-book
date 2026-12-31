// The week-17 dressing. A week opts in with `theme: newyear` in its note's
// frontmatter, same as Christmas.jsx, so week 16 keeps its snow.
//
// Confetti and fireworks stay BEHIND the panels: nothing moves over the prose.
// The ball drops once, when the page opens. Everything here is decoration, so it
// is hidden from screen readers and holds still under prefers-reduced-motion.
const RAYS = 12;

export default function NewYear() {
  return (
    <>
      <style>{css}</style>
      <div className="ny-sky" aria-hidden="true">
        {[0, 1, 2].map((b) => (
          <span key={b} className="ny-burst">
            {Array.from({ length: RAYS }, (_, i) => <i key={i} style={{ "--a": `${(360 / RAYS) * i}deg` }} />)}
          </span>
        ))}
        <b className="ny-confetti" /><b className="ny-confetti" />
      </div>
      <div className="ny-drop" aria-hidden="true">
        <span className="ny-pole" />
        <span className="ny-ball" />
        <span className="ny-year">2027</span>
      </div>
    </>
  );
}

const css = `
.book-root.newyear {
  --ny-gold: #E9C46A; --ny-silver: #D9E1EE; --ny-rose: #E58FA6;
  position: relative;
  background:
    radial-gradient(80% 50% at 50% 0%, rgba(233,196,106,0.17) 0%, rgba(233,196,106,0) 62%),
    radial-gradient(70% 50% at 0% 30%, rgba(92,108,214,0.17) 0%, rgba(92,108,214,0) 60%),
    #080B18;
}
.newyear .book-wrap { position: relative; z-index: 1; }
.ny-sky { position: fixed; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }

/* Confetti: two tiled layers of paper, the nearer one bigger and faster. */
.ny-confetti { position: absolute; left: 0; right: 0; top: -420px; bottom: 0; background-repeat: repeat; will-change: transform; }
.ny-confetti:nth-of-type(1) {
  background-size: 300px 300px; opacity: 0.45; animation: ny-fall-s 24s linear infinite;
  background-image: radial-gradient(circle at 40px 50px, #E9C46A 1.6px, transparent 2.3px), radial-gradient(circle at 210px 110px, #D9E1EE 1.5px, transparent 2.2px), radial-gradient(circle at 120px 230px, #8FA2F0 1.6px, transparent 2.3px), radial-gradient(circle at 270px 262px, #E58FA6 1.5px, transparent 2.2px);
}
.ny-confetti:nth-of-type(2) { opacity: 0.6; animation: ny-fall-l 17s linear infinite; background-size: 420px 420px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='420' height='420'%3E%3Cg%3E%3Crect x='50' y='60' width='5' height='10' fill='%23E9C46A' transform='rotate(24 52 65)'/%3E%3Crect x='190' y='30' width='4' height='9' fill='%23D9E1EE' transform='rotate(-38 192 34)'/%3E%3Crect x='330' y='110' width='5' height='10' fill='%23E58FA6' transform='rotate(62 332 115)'/%3E%3Crect x='110' y='200' width='4' height='9' fill='%238FA2F0' transform='rotate(-15 112 204)'/%3E%3Crect x='260' y='250' width='5' height='10' fill='%23E9C46A' transform='rotate(48 262 255)'/%3E%3Crect x='380' y='320' width='4' height='9' fill='%23D9E1EE' transform='rotate(12 382 324)'/%3E%3Crect x='30' y='350' width='5' height='10' fill='%23E9C46A' transform='rotate(-55 32 355)'/%3E%3Crect x='180' y='370' width='4' height='9' fill='%23E58FA6' transform='rotate(33 182 374)'/%3E%3C/g%3E%3C/svg%3E"); }
@keyframes ny-fall-s { to { transform: translate3d(0, 300px, 0); } }
@keyframes ny-fall-l { 50% { transform: translate3d(-18px, 210px, 0); } to { transform: translate3d(0, 420px, 0); } }

/* Fireworks: three bursts, each a ring of rays, taking turns. */
.ny-burst { position: absolute; width: 0; height: 0; color: var(--ny-gold); }
.ny-burst:nth-child(1) { left: 12%; top: 20%; }
.ny-burst:nth-child(2) { left: 87%; top: 32%; color: var(--ny-rose); }
.ny-burst:nth-child(3) { left: 24%; top: 68%; color: #8FA2F0; }
.ny-burst i { position: absolute; left: -1px; top: 0; width: 2px; height: 26px; border-radius: 2px; background: linear-gradient(currentColor, transparent); transform-origin: 1px 0; opacity: 0; animation: ny-burst 7.5s ease-out infinite; }
.ny-burst:nth-child(2) i { animation-delay: 2.5s; }
.ny-burst:nth-child(3) i { animation-delay: 5s; }
@keyframes ny-burst {
  0% { transform: rotate(var(--a)) translateY(4px) scaleY(0.2); opacity: 0; }
  4% { opacity: 0.85; }
  22% { transform: rotate(var(--a)) translateY(84px) scaleY(1); opacity: 0; }
  100% { transform: rotate(var(--a)) translateY(84px) scaleY(1); opacity: 0; }
}

/* The ball comes down the pole once and lights the year. */
.ny-drop { position: relative; z-index: 1; height: 112px; margin: -28px auto 8px; width: 160px; pointer-events: none; }
.ny-pole { position: absolute; left: 79px; top: 0; width: 2px; height: 76px; background: linear-gradient(#58617F, #2A3150); }
.ny-ball {
  position: absolute; left: 62px; top: 0; width: 36px; height: 36px; border-radius: 50%;
  background:
    repeating-linear-gradient(60deg, rgba(8,11,24,0.32) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(-60deg, rgba(8,11,24,0.32) 0 1px, transparent 1px 7px),
    radial-gradient(circle at 34% 28%, #FFFDF4 0%, #F4DC98 32%, #C99A3B 72%, #8A6423 100%);
  box-shadow: 0 0 22px 4px rgba(233,196,106,0.5);
  transform: translateY(42px); animation: ny-drop 4.5s cubic-bezier(0.45,0,0.4,1) both;
}
@keyframes ny-drop { from { transform: translateY(0); } to { transform: translateY(42px); } }
.ny-year {
  position: absolute; left: 0; right: 0; bottom: 0; text-align: center;
  font-size: 24px; line-height: 26px; font-weight: 800; letter-spacing: 0.2em; text-indent: 0.2em;
  color: #FBE7B0; text-shadow: 0 0 16px rgba(233,196,106,0.85); animation: ny-lit 5.4s ease-out both;
}
@keyframes ny-lit { 0%, 82% { opacity: 0.18; text-shadow: none; } 100% { opacity: 1; } }

/* Champagne where the gold rules were; black tie everywhere else. */
.newyear .bk-eyebrow { color: var(--ny-gold); }
.newyear .bk-title { color: #FFF9E8; text-shadow: 0 0 26px rgba(233,196,106,0.45); }
.newyear .bk-banner { background: linear-gradient(100deg, #C99A3B, #F6E0A0 50%, #C99A3B); color: #14162A; }
.newyear .bk-chip { border-color: rgba(233,196,106,0.4); }
.newyear .bk-backbar { background: rgba(8,11,24,0.92); border-bottom-color: rgba(233,196,106,0.25); }
.newyear .fb-viewnav a.active { background: var(--ny-gold); color: #14162A; }
.newyear .bk-panel { background: #10142A; border-color: #29304F; border-top: 3px solid var(--ny-gold); }
.newyear .bk-panel-title { color: #F6E0A0; border-bottom-color: rgba(217,225,238,0.22); }
.newyear .fb-lede { border-left: 1px solid #29304F; }
.newyear .md-h3 { color: #AAB8F5; }
.newyear .md-quote { border-left-color: var(--ny-rose); }
.newyear .md-list li::marker { color: var(--ny-gold); }
.newyear .group-link { background: #10142A; border-color: #29304F; }
.newyear .group-link:hover { border-color: var(--ny-gold); background: rgba(233,196,106,0.10); }

@media (prefers-reduced-motion: reduce) { .ny-confetti, .ny-burst i, .ny-ball, .ny-year { animation: none; } }
`;
