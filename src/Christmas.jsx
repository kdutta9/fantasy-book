// The week-16 dressing. A week opts in with `theme: christmas` in its note's
// frontmatter (content/<league>/w<N>.md), so no other posted week changes and the
// lights come down by themselves when week 17's note does not ask for them.
//
// The snow falls BEHIND the panels: this book is read, and nothing moves over
// the prose. Everything here is decoration, so it is hidden from screen readers
// and holds still under prefers-reduced-motion.
const BULBS = 24;

export default function Christmas() {
  return (
    <>
      <style>{css}</style>
      <div className="xm-snow" aria-hidden="true"><i /><i /><i /></div>
      <div className="xm-lights" aria-hidden="true">
        {Array.from({ length: BULBS }, (_, i) => <i key={i} />)}
      </div>
    </>
  );
}

const css = `
.book-root.christmas {
  --xm-red: #D8402F; --xm-green: #3E9B62; --xm-snow: #F4F7FA;
  position: relative;
  background:
    radial-gradient(90% 60% at 50% 0%, rgba(62,155,98,0.20) 0%, rgba(62,155,98,0) 60%),
    radial-gradient(70% 45% at 100% 8%, rgba(216,64,47,0.13) 0%, rgba(216,64,47,0) 60%),
    #0A1012;
}
.christmas .book-wrap { position: relative; z-index: 1; }

/* Snow: three tiled layers, nearer ones bigger and faster. */
.xm-snow { position: fixed; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
.xm-snow i { position: absolute; left: 0; right: 0; top: -400px; bottom: 0; background-repeat: repeat; will-change: transform; }
.xm-snow i:nth-child(1) {
  background-size: 200px 200px; opacity: 0.35; animation: xm-fall-s 26s linear infinite;
  background-image: radial-gradient(circle at 30px 40px, #fff 1px, transparent 1.6px), radial-gradient(circle at 130px 90px, #fff 1px, transparent 1.6px), radial-gradient(circle at 80px 170px, #fff 1px, transparent 1.6px), radial-gradient(circle at 172px 22px, #fff 1px, transparent 1.6px), radial-gradient(circle at 14px 128px, #fff 1px, transparent 1.6px);
}
.xm-snow i:nth-child(2) {
  background-size: 300px 300px; opacity: 0.5; animation: xm-fall-m 22s linear infinite;
  background-image: radial-gradient(circle at 60px 80px, #fff 1.6px, transparent 2.4px), radial-gradient(circle at 220px 190px, #fff 1.6px, transparent 2.4px), radial-gradient(circle at 150px 270px, #fff 1.4px, transparent 2.2px), radial-gradient(circle at 268px 48px, #fff 1.5px, transparent 2.3px), radial-gradient(circle at 18px 212px, #fff 1.5px, transparent 2.3px);
}
.xm-snow i:nth-child(3) {
  background-size: 400px 400px; opacity: 0.6; animation: xm-fall-l 17s linear infinite;
  background-image: radial-gradient(circle at 90px 120px, #fff 2.4px, transparent 3.6px), radial-gradient(circle at 310px 300px, #fff 2.2px, transparent 3.4px), radial-gradient(circle at 205px 30px, #fff 2.3px, transparent 3.5px), radial-gradient(circle at 24px 352px, #fff 2px, transparent 3.2px);
}
@keyframes xm-fall-s { to { transform: translate3d(0, 200px, 0); } }
@keyframes xm-fall-m { 50% { transform: translate3d(14px, 150px, 0); } to { transform: translate3d(0, 300px, 0); } }
@keyframes xm-fall-l { 50% { transform: translate3d(-20px, 200px, 0); } to { transform: translate3d(0, 400px, 0); } }

/* A string of lights hung from the lobby bar. */
.xm-lights { position: relative; z-index: 1; display: flex; justify-content: space-between; height: 34px; margin: -26px -14px 14px; padding: 0 6px; overflow: hidden; pointer-events: none; }
.xm-lights::before { content: ''; position: absolute; left: 0; right: 0; top: 4px; border-top: 2px solid #24372B; }
.xm-lights i { position: relative; width: 9px; height: 14px; margin-top: 8px; border-radius: 50% 50% 50% 50% / 38% 38% 62% 62%; background: var(--bulb); box-shadow: 0 3px 12px 1px var(--bulb); animation: xm-twinkle 2.8s ease-in-out infinite; }
.xm-lights i:nth-child(even) { margin-top: 13px; }
.xm-lights i::before { content: ''; position: absolute; left: 2px; top: -5px; width: 5px; height: 6px; background: #24372B; border-radius: 1px; }
.xm-lights i:nth-child(4n+1) { --bulb: #E2503E; }
.xm-lights i:nth-child(4n+2) { --bulb: #F0C75A; animation-delay: -0.7s; }
.xm-lights i:nth-child(4n+3) { --bulb: #4FB877; animation-delay: -1.4s; }
.xm-lights i:nth-child(4n+4) { --bulb: #6FB1E8; animation-delay: -2.1s; }
@keyframes xm-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (max-width: 640px) { .xm-lights i:nth-child(n+13) { display: none; } }

/* Candy cane where the gold rules were; gold stays on the prices. */
.christmas .bk-eyebrow { color: #8FD3A8; }
.christmas .bk-title { color: var(--xm-snow); text-shadow: 0 2px 0 rgba(216,64,47,0.85); }
.christmas .bk-banner { background: var(--xm-red); color: #fff; }
.christmas .bk-chip { border-color: rgba(79,184,119,0.45); }
.christmas .bk-backbar { background: rgba(10,16,18,0.9); border-bottom-color: rgba(79,184,119,0.25); }
.christmas .fb-viewnav a.active { background: var(--xm-red); color: #fff; }
.christmas .bk-panel { position: relative; background: #11191A; border-color: #24332D; }
.christmas .bk-panel::before {
  content: ''; position: absolute; left: 14px; right: 14px; top: -5px; height: 9px;
  border-radius: 9px 9px 5px 5px; background: linear-gradient(180deg, #fff, #D5E1EA);
  box-shadow: 0 1px 3px rgba(0,0,0,0.5);
}
.christmas .bk-panel-title { color: #F0D27C; border-bottom: none; padding-bottom: 14px; margin-bottom: 16px; background: repeating-linear-gradient(-45deg, var(--xm-red) 0 9px, var(--xm-snow) 9px 18px) left bottom / 100% 4px no-repeat; }
.christmas .fb-lede { border-left: 1px solid #24332D; }
.christmas .md-h3 { color: #8FD3A8; }
.christmas .md-quote { border-left-color: var(--xm-red); }
.christmas .md-list li::marker { color: var(--xm-red); }
.christmas .group-link { background: #11191A; border-color: #24332D; }
.christmas .group-link:hover { border-color: var(--xm-red); background: rgba(216,64,47,0.10); }

@media (prefers-reduced-motion: reduce) { .xm-snow i, .xm-lights i { animation: none; } }
`;
