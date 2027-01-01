// ПЛИТЫ — тапай по падающим неоновым плитам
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

const COLS = 4;
const TILE_HUES = [335, 45, 160, 262];
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

let W = 0, H = 0, U = 1;
let state = 'ready'; // ready | play | dead
let score = 0, best = Number(localStorage.getItem('tiles_best') || 0);
let speed = 0, elapsed = 0, deadTimer = 0, shake = 0, flash = 0, spawnT = 0.6, streak = 0;
let tiles = [], particles = [], floaters = [];
let muted = false, audioCtx = null;

bestEl.textContent = best;

function field() {
  const fw = Math.min(W, 620);
  const fx = (W - fw) / 2;
  return { fw, fx, colW: fw / COLS };
}
function tileH() { return 108 * U; }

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
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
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
  if (name === 'note') beep(PENTA[streak % PENTA.length], PENTA[streak % PENTA.length], 0.22, 'triangle', 0.14);
  if (name === 'die') { beep(220, 48, 0.45, 'sawtooth', 0.18); noise(0.35, 0.2); }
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
      life: 0.3 + Math.random() * 0.45, max: 0.75,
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
  speed = 260 * U;
  tiles = [];
  particles = [];
  floaters = [];
  shake = 0;
  flash = 0;
  deadTimer = 0;
  spawnT = 0.45;
  streak = 0;
  overlay.classList.add('hidden');
  scoreEl.textContent = '0';
}

function tap(x, y) {
  if (state === 'ready') { start(); return; }
  if (state === 'dead') {
    if (deadTimer > 0.45) start();
    return;
  }
  // Проверяем попадание по плитам (сверху вниз приоритет нижней)
  let hit = -1;
  for (let i = tiles.length - 1; i >= 0; i--) {
    const t = tiles[i];
    const { fx, colW } = field();
    const tx = fx + t.col * colW;
    if (x >= tx && x < tx + colW && y >= t.y && y < t.y + tileH()) { hit = i; break; }
  }
  if (hit >= 0) {
    const t = tiles[hit];
    const { fx, colW } = field();
    const cxp = fx + t.col * colW + colW / 2;
    score++;
    streak++;
    scoreEl.textContent = score;
    const hue = TILE_HUES[t.col];
    burst(cxp, t.y + tileH() / 2, `hsl(${hue},100%,68%)`, 16, 200);
    burst(cxp, t.y + tileH() / 2, '#ffffff', 6, 130);
    floater(cxp, t.y + tileH() / 2, '+1', `hsl(${hue},100%,78%)`);
    if (streak > 0 && streak % 10 === 0) floater(cxp, t.y - 10 * U, 'СЕРИЯ ' + streak, '#ffd166');
    sfx('note');
    tiles.splice(hit, 1);
  } else {
    streak = 0; // промах мимо плиты рвёт серию
  }
}

window.addEventListener('pointerdown', (e) => {
  if (e.target && e.target.closest && e.target.closest('a, button')) return;
  e.preventDefault();
  tap(e.clientX || 0, e.clientY || 0);
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter') e.preventDefault();
  if (state !== 'play') { tap(0, 0); return; }
  // Клавиатура: 1–4 — ударить по колонке (нижняя видимая плита)
  const idx = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[e.code];
  if (idx === undefined) { tap(0, 0); return; }
  let target = -1, bestY = -1;
  for (let i = tiles.length - 1; i >= 0; i--) {
    if (tiles[i].col === idx && tiles[i].y > bestY) { bestY = tiles[i].y; target = i; }
  }
  if (target >= 0) {
    const { fx, colW } = field();
    tap(fx + idx * colW + colW / 2, tiles[target].y + tileH() / 2);
  } else {
    streak = 0;
  }
});
document.addEventListener('visibilitychange', () => { last = performance.now(); });

function die() {
  state = 'dead';
  deadTimer = 0;
  shake = 14 * U;
  flash = 0.65;
  sfx('die');
  const f = field();
  burst(f.fx + f.fw / 2, H * 0.85, '#ff5a7a', 50, 320);
  if (score > best) {
    best = score;
    localStorage.setItem('tiles_best', String(best));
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

function spawnTile() {
  const col = Math.floor(Math.random() * COLS);
  tiles.push({ col, y: -tileH() - Math.random() * 60 * U });
}

function update(dt) {
  elapsed += dt;
  speed = (260 + Math.min(560, score * 18)) * U;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 260 * U * dt;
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
    spawnTile();
    spawnT = Math.max(0.3, 0.85 - score * 0.026) * (0.8 + Math.random() * 0.4);
  }

  const h = tileH();
  for (let i = tiles.length - 1; i >= 0; i--) {
    const t = tiles[i];
    t.y += speed * dt;
    if (t.y > H + 4) { die(); return; } // плита ушла за нижний край
  }
}

// ---------- Отрисовка ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  const { fw, fx, colW } = field();
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a1420');
  bg.addColorStop(1, '#05070f');
  ctx.fillStyle = bg;
  ctx.fillRect(-20, -20, W + 40, H + 40);

  // Затемнение фона за пределами поля
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(-20, -20, fx + 20, H + 40);
  ctx.fillRect(fx + fw, -20, W - fx - fw + 20, H + 40);

  // Полосы колонок
  for (let c = 0; c < COLS; c++) {
    if (c % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.028)';
      ctx.fillRect(fx + c * colW, 0, colW, H);
    }
  }
  ctx.strokeStyle = 'rgba(140, 220, 255, 0.14)';
  ctx.lineWidth = 1.5 * U;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath(); ctx.moveTo(fx + c * colW, 0); ctx.lineTo(fx + c * colW, H); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx, H); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx + fw, 0); ctx.lineTo(fx + fw, H); ctx.stroke();

  // Нижняя линия
  ctx.strokeStyle = 'rgba(255, 90, 122, 0.4)';
  ctx.lineWidth = 2 * U;
  ctx.shadowColor = '#ff5a7a';
  ctx.shadowBlur = 10 * U;
  ctx.beginPath(); ctx.moveTo(fx, H - 3); ctx.lineTo(fx + fw, H - 3); ctx.stroke();
  ctx.shadowBlur = 0;

  // Плиты
  const h = tileH();
  for (const t of tiles) {
    const x = fx + t.col * colW;
    const hue = TILE_HUES[t.col];
    const pad = 7 * U;
    const g = ctx.createLinearGradient(0, t.y, 0, t.y + h);
    g.addColorStop(0, `hsl(${hue}, 95%, 68%)`);
    g.addColorStop(0.5, `hsl(${hue}, 100%, 55%)`);
    g.addColorStop(1, `hsl(${hue}, 95%, 42%)`);
    ctx.fillStyle = g;
    ctx.shadowColor = `hsl(${hue}, 100%, 60%)`;
    ctx.shadowBlur = 16 * U;
    rr(x + pad, t.y, colW - pad * 2, h, 9 * U);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(x + pad + 5 * U, t.y + 5 * U, colW - pad * 2 - 10 * U, 5 * U, 3 * U);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `bold ${Math.round(20 * U)}px 'Trebuchet MS', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('✦', x + colW / 2, t.y + h / 2 + 7 * U);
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
    ctx.fillStyle = `rgba(255, 70, 120, ${flash * 0.4})`;
    ctx.fillRect(0, 0, W, H);
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.5)');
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
