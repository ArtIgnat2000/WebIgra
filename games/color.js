// ЦВЕТ — лови только свои сферы одним тапом
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const hintEl = document.getElementById('hint');
const logoEl = document.querySelector('.logo');
const finalEl = document.getElementById('final');
const playEl = document.getElementById('play');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const finalScoreEl = document.getElementById('final-score-val');
const finalBestEl = document.getElementById('final-best-val');
const soundBtn = document.getElementById('sound');

const COLORS = [
  { main: '#6ce6ff', glow: '#3ec9ff', dark: '#0f3a4d' },
  { main: '#ff8ad4', glow: '#ff4fc4', dark: '#471234' },
  { main: '#ffd166', glow: '#ffb133', dark: '#4d3a0f' },
];

let W = 0, H = 0, U = 1;
let state = 'ready'; // ready | play | dead
let score = 0, best = Number(localStorage.getItem('color_best') || 0);
let speed = 0, elapsed = 0, deadTimer = 0, shake = 0, flash = 0, spawnT = 0.8;
let drops = [], particles = [], floaters = [];
let coreColor = 0;
let muted = false, audioCtx = null;

bestEl.textContent = best;

function coreX() { return W / 2; }
function coreY() { return H * 0.74; }

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  U = Math.max(0.6, Math.min(1.35, Math.min(W / 900, H / 600)));
}
window.addEventListener('resize', resize);
resize();

// ---------- Звук ----------
function ac() {
  if (muted) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
function beep(f0, f1, dur, type = 'sine', vol = 0.12) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.18) {
  const c = ac();
  if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  src.buffer = buf;
  f.type = 'lowpass'; f.frequency.value = 1400;
  g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(c.destination);
  src.start();
}
function sfx(name) {
  if (name === 'flip') beep(420, 640, 0.07, 'square', 0.08);
  if (name === 'orb') { beep(660, 990, 0.12, 'triangle', 0.13); beep(990, 1320, 0.09, 'sine', 0.07); }
  if (name === 'die') { beep(240, 46, 0.45, 'sawtooth', 0.18); noise(0.35, 0.2); }
}
soundBtn.onclick = (e) => {
  e.stopPropagation();
  muted = !muted;
  soundBtn.textContent = muted ? '🔇' : '🔊';
  soundBtn.blur();
};

// ---------- Частицы ----------
function burst(x, y, color, count, power = 220) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (0.25 + Math.random()) * power * U;
    particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.35 + Math.random() * 0.5, max: 0.85,
      r: (1.5 + Math.random() * 3) * U, color,
    });
  }
}
function floater(x, y, text, color) {
  floaters.push({ x, y, text, color, life: 0.8, max: 0.8 });
}

// ---------- Игра ----------
function start() {
  state = 'play';
  score = 0;
  elapsed = 0;
  speed = 300 * U;
  drops = [];
  particles = [];
  floaters = [];
  shake = 0;
  flash = 0;
  deadTimer = 0;
  spawnT = 0.7;
  coreColor = 0;
  overlay.classList.add('hidden');
  scoreEl.textContent = '0';
}

function tap() {
  if (state === 'ready') { start(); return; }
  if (state === 'dead') {
    if (deadTimer > 0.45) start();
    return;
  }
  coreColor = (coreColor + 1) % 3;
  sfx('flip');
  burst(coreX(), coreY(), COLORS[coreColor].main, 8, 120);
}

window.addEventListener('pointerdown', (e) => {
  if (e.target && e.target.closest && e.target.closest('a, button')) return;
  e.preventDefault();
  tap();
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') e.preventDefault();
  tap();
});
document.addEventListener('visibilitychange', () => { last = performance.now(); });

function die() {
  state = 'dead';
  deadTimer = 0;
  shake = 14 * U;
  flash = 0.65;
  sfx('die');
  burst(coreX(), coreY(), COLORS[coreColor].main, 55, 340);
  burst(coreX(), coreY(), '#ffffff', 20, 220);
  if (score > best) {
    best = score;
    localStorage.setItem('color_best', String(best));
  }
  bestEl.textContent = best;
  finalScoreEl.textContent = score;
  finalBestEl.textContent = best;
  logoEl.classList.add('hidden');
  hintEl.classList.add('hidden');
  finalEl.classList.remove('hidden');
  playEl.textContent = 'ЕЩЁ РАЗ';
  overlay.classList.remove('hidden');
}

function spawnDrop() {
  drops.push({
    xOff: (Math.random() - 0.5) * 96 * U,
    y: -30 * U,
    color: Math.floor(Math.random() * 3),
    r: 13 * U,
    wob: Math.random() * Math.PI * 2,
  });
}

function update(dt) {
  elapsed += dt;
  speed = (300 + Math.min(560, score * 20)) * U;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 240 * U * dt;
    p.vx *= 0.985;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 45 * U * dt;
    f.life -= dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }
  if (shake > 0) shake = Math.max(0, shake - dt * 40 * U);
  if (flash > 0) flash = Math.max(0, flash - dt * 1.6);

  if (state !== 'play') {
    if (state === 'dead') deadTimer += dt;
    return;
  }

  spawnT -= dt;
  if (spawnT <= 0) {
    spawnDrop();
    spawnT = Math.max(0.4, 1.02 - score * 0.03) * (0.85 + Math.random() * 0.35);
  }

  const cy = coreY();
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.y += speed * dt;
    if (d.y >= cy - 8 * U) {
      if (d.color === coreColor) {
        score++;
        scoreEl.textContent = score;
        burst(coreX() + d.xOff, cy, COLORS[d.color].main, 18, 190);
        floater(coreX() + d.xOff, cy - 28 * U, '+1', COLORS[d.color].main);
        sfx('orb');
      } else {
        die();
        return;
      }
      drops.splice(i, 1);
    }
  }
}

// ---------- Отрисовка ----------
function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  const cx = coreX(), cy = coreY();
  const cur = COLORS[coreColor];

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#150c22');
  bg.addColorStop(0.6, '#0d0918');
  bg.addColorStop(1, '#080611');
  ctx.fillStyle = bg;
  ctx.fillRect(-20, -20, W + 40, H + 40);

  // Мягкое свечение под цветом ядра
  const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, H * 0.45);
  halo.addColorStop(0, cur.glow + '33');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // Центральная полоса
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2 * U;
  ctx.setLineDash([10 * U, 14 * U]);
  ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();
  ctx.setLineDash([]);

  // Падающие сферы
  for (const d of drops) {
    const x = cx + d.xOff + Math.sin(elapsed * 2 + d.wob) * 10 * U;
    const col = COLORS[d.color];
    const g = ctx.createRadialGradient(x - d.r * 0.35, d.y - d.r * 0.35, 1, x, d.y, d.r * 2.4);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, col.main);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, d.y, d.r * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col.main;
    ctx.shadowColor = col.main; ctx.shadowBlur = 16 * U;
    ctx.beginPath(); ctx.arc(x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(x - d.r * 0.3, d.y - d.r * 0.3, d.r * 0.32, 0, Math.PI * 2); ctx.fill();
  }

  // Ядро (не рисуем после смерти — от него только искры)
  if (state !== 'dead') {
    const coreR = 17 * U;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, coreR * 3.2);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.22, cur.main);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, coreR * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cur.main;
    ctx.shadowColor = cur.main; ctx.shadowBlur = 22 * U;
    ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy, coreR * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = cur.main;
    ctx.lineWidth = 2.5 * U;
    ctx.beginPath(); ctx.arc(cx, cy, coreR * 1.45, elapsed * 2.5, elapsed * 2.5 + Math.PI * 1.35); ctx.stroke();
  }

  // Индикатор цветов: три точки, активная крупнее
  const dotY = H * 0.92;
  const gap = 42 * U;
  for (let i = 0; i < 3; i++) {
    const dx = cx + (i - 1) * gap;
    const active = i === coreColor;
    ctx.globalAlpha = active ? 1 : 0.35;
    ctx.fillStyle = COLORS[i].main;
    if (active) { ctx.shadowColor = COLORS[i].main; ctx.shadowBlur = 12 * U; }
    ctx.beginPath(); ctx.arc(dx, dotY, active ? 9 * U : 6 * U, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // Частицы и всплывающие очки
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.font = `bold ${Math.round(20 * U)}px 'Trebuchet MS', sans-serif`;
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.max);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 70, 120, ${flash * 0.45})`;
    ctx.fillRect(0, 0, W, H);
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
