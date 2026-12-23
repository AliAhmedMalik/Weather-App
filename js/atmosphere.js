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
  const dt = Math.min((time - last) / 1000, 0.05);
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
      const g = ctx.createRadialGradient(p.x, cy, 0, p.x, cy, r);
      g.addColorStop(0, `rgba(215,205,240,${sky === 'mist' ? 0.2 : 0.11})`); g.addColorStop(1, 'rgba(215,205,240,0)');
      ctx.fillStyle = g; ctx.fillRect(p.x - r, cy - r, r * 2, r * 2);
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

function sync() {
  const visible = enabled && !document.hidden && particles.length && scrollY < innerHeight * 1.1 && !prefersReducedMotion();
  if (visible && !frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
  if (!visible && frame) { cancelAnimationFrame(frame); frame = 0; }
  if (!visible && drawn && (!enabled || !particles.length)) { ctx.clearRect(0, 0, width, height); drawn = false; }
}

function resize() {
  if (innerWidth === width && Math.abs(innerHeight - height) < 120) return; // ignore mobile address bar
  width = innerWidth; height = innerHeight;
  const ratio = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = width * ratio; canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  spawn();
}

export function setAtmosphere(next) {
  enabled = next.enabled;
  lean = clamp((next.wind ?? 0) / 120, 0, 0.5) * ((next.windDir ?? 270) > 180 ? 1 : -1);
  if (next.sky !== sky || next.night !== night) { sky = next.sky; night = next.night; spawn(); }
  sync();
}

export function startAtmosphere() {
  resize();
  addEventListener('resize', () => { resize(); sync(); });
  document.addEventListener('visibilitychange', sync);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', sync);
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    document.documentElement.style.setProperty('--scrolled', clamp(scrollY / (innerHeight * 0.6), 0, 1).toFixed(3));
    sync();
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
}
