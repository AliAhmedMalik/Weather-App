/** Live weather drawn over the skyline photo. Runs only when it can be seen. */
import { clamp, prefersReducedMotion } from './util.js';

const canvas = document.querySelector('.backdrop-weather');
const ctx = canvas.getContext('2d');
const AMOUNT = { rain: 170, drizzle: 90, storm: 230, snow: 130, mist: 9, clouds: 6 };
let width = 0;
let height = 0;
let sky = 'clear';
let night = true;
let lean = 0;
let enabled = true;
let particles = [];
let frame = 0;
let last = 0;
let flash = 0;
let nextFlash = 0;
let drawn = false;
let ratio = 1;
let scrollingUntil = 0;

const FRAME_MS = 1000 / 32; // plenty for rain and snow, half the work of a full 60

/** One soft puff, drawn once and stamped for every cloud. */
const puff = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
{
  const p = puff.getContext('2d');
  const g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(215,205,240,1)');
  g.addColorStop(1, 'rgba(215,205,240,0)');
  p.fillStyle = g;
  p.fillRect(0, 0, 128, 128);
}

const rand = (a, b) => a + Math.random() * (b - a);

function spawn() {
  const scale = clamp((width * height) / (1440 * 900), 0.35, 1.4);
  const kind = sky === 'clear' ? (night ? 'stars' : 'none') : sky;
  const n = kind === 'stars' ? 70 : Math.round((AMOUNT[kind] ?? 0) * (kind === 'mist' || kind === 'clouds' ? 1 : scale));
  particles = Array.from({ length: n }, () => ({
    kind: { drizzle: 'rain', storm: 'rain', clouds: 'mist' }[kind] ?? kind,
    x: rand(0, width), y: kind === 'stars' ? rand(0, height * 0.42) : rand(0, height), z: rand(0.4, 1), phase: rand(0, 6.28),
  }));
}

function draw(time) {
  frame = requestAnimationFrame(draw);
  const soft = sky === 'mist' || sky === 'clouds';
  if (time - last < (soft ? 80 : FRAME_MS) - 2 || time < scrollingUntil) return; // slow drift needs few frames; scrolling gets them all
  const dt = Math.min((time - last) / 1000, 0.1);
  last = time;
  ctx.clearRect(0, 0, width, height);
  for (const p of particles) {
    if (p.kind === 'rain') {
      const speed = (sky === 'drizzle' ? 480 : 950) * p.z;
      const length = (sky === 'drizzle' ? 9 : 22) * p.z;
      p.y += speed * dt; p.x += speed * lean * dt;
      if (p.y > height) { p.y = -length; p.x = rand(-width * 0.2, width * 1.2); }
      ctx.strokeStyle = `rgba(190,215,255,${0.1 + p.z * 0.28})`;
      ctx.lineWidth = p.z * 1.4;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + length * lean, p.y + length); ctx.stroke();
    } else if (p.kind === 'snow') {
      p.phase += dt; p.y += (28 + 45 * p.z) * dt; p.x += (Math.sin(p.phase) * 14 + lean * 60) * dt;
      if (p.y > height + 5) { p.y = -5; p.x = rand(0, width); }
      if (p.x > width + 5) p.x = -5; else if (p.x < -5) p.x = width + 5;
      ctx.fillStyle = `rgba(240,248,255,${0.25 + p.z * 0.6})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 0.8 + p.z * 2.2, 0, 6.284); ctx.fill();
    } else if (p.kind === 'mist') {
      const r = width * (0.22 + p.z * 0.2);
      p.x += (6 + 10 * p.z) * dt;
      if (p.x - r > width) p.x = -r;
      const cy = height * (sky === 'mist' ? 0.35 + (p.phase / 6.28) * 0.5 : (p.phase / 6.28) * 0.3);
      ctx.globalAlpha = sky === 'mist' ? 0.2 : 0.11;
      ctx.drawImage(puff, p.x - r, cy - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    } else if (p.kind === 'stars') {
      p.phase += dt * p.z;
      ctx.fillStyle = `rgba(255,244,225,${0.18 + 0.42 * (0.5 + 0.5 * Math.sin(p.phase))})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 0.5 + p.z * 0.7, 0, 6.284); ctx.fill();
    }
  }
  // Slow, soft and rare: one gentle glow, never a strobe.
  if (sky === 'storm') {
    if (time > nextFlash) { if (nextFlash) flash = 0.2; nextFlash = time + rand(9000, 20000); }
    if (flash > 0) { ctx.fillStyle = `rgba(215,200,255,${flash})`; ctx.fillRect(0, 0, width, height); flash -= dt * 0.22; }
  }
  drawn = true;
}

export function sync() {
  const visible = enabled && !document.hidden && particles.length && scrollY < innerHeight * 0.6 && document.documentElement.dataset.view === 'today' && !prefersReducedMotion();
  if (visible && !frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
  if (!visible && frame) { cancelAnimationFrame(frame); frame = 0; }
  if (!visible && drawn && (!enabled || !particles.length)) { ctx.clearRect(0, 0, width, height); drawn = false; }
}

/** Blurry skies are drawn small and stretched; crisp ones at one pixel per pixel. */
function size() {
  ratio = sky === 'mist' || sky === 'clouds' ? 0.25 : 1;
  canvas.width = Math.ceil(width * ratio); canvas.height = Math.ceil(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function resize() {
  if (innerWidth === width && Math.abs(innerHeight - height) < 120) return; // ignore mobile address bar
  width = innerWidth; height = innerHeight;
  size();
  spawn();
}

export function setAtmosphere(next) {
  enabled = next.enabled;
  lean = clamp((next.wind ?? 0) / 120, 0, 0.5) * ((next.windDir ?? 270) > 180 ? 1 : -1);
  if (next.sky !== sky || next.night !== night) { sky = next.sky; night = next.night; size(); spawn(); }
  sync();
}

export function startAtmosphere() {
  resize();
  addEventListener('resize', () => { resize(); sync(); });
  document.addEventListener('visibilitychange', sync);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', sync);
  const blur = document.querySelector('.backdrop-blur');
  const topbar = document.querySelector('.topbar');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    // Touch only the two elements that change, so the rest of the page keeps its styles.
    const veil = (clamp(scrollY / (innerHeight * 0.6), 0, 1) * 0.93).toFixed(2);
    if (blur.style.opacity !== veil) blur.style.opacity = veil;
    topbar.classList.toggle('is-solid', scrollY > 24);
    sync();
  };
  addEventListener('scroll', () => { scrollingUntil = performance.now() + 120; if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
  if (innerWidth > 700 && innerWidth * devicePixelRatio > 1700) addEventListener('load', () => setTimeout(sharpen, 1500), { once: true });
}

/** Swap in the largest skyline only after everything useful has loaded. */
async function sharpen() {
  const image = Object.assign(new Image(), { src: 'Images/city1-2560.webp' });
  try { await image.decode(); document.documentElement.classList.add('is-hd'); } catch { /* the standard photo stays */ }
}
