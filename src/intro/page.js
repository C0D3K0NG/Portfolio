// The reading sections: a thread that follows the scroll, and small scenes that only run in view.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js');

const seen = new IntersectionObserver((list) => {
  for (const e of list) {
    if (e.isIntersecting) e.target.classList.add('seen');
    e.target.classList.toggle('live', e.isIntersecting && !still);
  }
}, { threshold: 0.3 });
document.querySelectorAll('.path li, .project').forEach((el) => seen.observe(el));

const path = document.querySelector('.path');
let queued = false;
const draw = () => {
  queued = false;
  const r = path.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  path.style.setProperty('--drawn', still ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.72 - r.top) / r.height)).toFixed(4));
};
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(draw); } }, { passive: true });
addEventListener('resize', draw);
draw();

// Which section is behind the buttons
const under = new IntersectionObserver((list) => {
  for (const e of list) if (e.isIntersecting) document.documentElement.classList.toggle('reading', !e.target.matches('.ride, #skills'));
}, { rootMargin: '-88% 0px -11% 0px' });
document.querySelectorAll('.ride, main > section').forEach((el) => under.observe(el));
