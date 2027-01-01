// БАШНЯ — одна плита, один тап, высота в небо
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

let W = 0, H = 0, U = 1, lastU = 1;
let state = 'ready'; // ready | play | dead
let score = 0, best = Number(localStorage.getItem('tower_best') || 0);
let elapsed = 0, deadTimer = 0, shake = 0, flash = 0;
let slabs = [];
let current = null;
let debris = [], particles = [], floaters = [];
let muted = false, audioCtx = null;

bestEl.textContent = best;

function SH() { return 24 * U; }
function groundY() { return H * 0.84; }

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const oldU = lastU;
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  U = Math.max(0.6, Math.min(1.35, Math.min(W / 900, H / 600)));
  if (slabs.length) {
    const k = U / oldU;
    for (const s of slabs) { s.x = W / 2 + (s.x - W / 2) * k; s.w *= k; }
    if (current) { current.x = W / 2 + (current.x - W / 2) * k; current.w *= k; current.vx *= k; }
  }
  lastU = U;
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
  f.type = 'lowpass'; f.frequency.value = 1200;
  g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(c.destination);
  src.start();
}
function sfx(name) {
  if (name === 'place') { beep(180, 120, 0.12, 'triangle', 0.16); beep(520, 660, 0.08, 'sine', 0.07); }
  if (name === 'perfect') { beep(740, 1180, 0.14, 'triangle', 0.14); beep(1180, 1560, 0.12, 'sine', 0.08); }
  if (name === 'die') { beep(220, 44, 0.5, 'sawtooth', 0.18); noise(0.4, 0.2); }
}
soundBtn.onclick = (e) => {
  e.stopPropagation();
  muted = !muted;
  soundBtn.textContent = muted ? '🔇' : '🔊';
  soundBtn.blur();
};

// ---------- Частицы ----------
function burst(x, y, color, count, power = 220, spread = Math.PI * 2, baseAngle = 0) {
  for (let i = 0; i < count; i++) {
    const a = baseAngle + (Math.random() - 0.5) * spread;
    const s = (0.25 + Math.random()) * power * U;
    particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.4 + Math.random() * 0.5, max: 0.9,
      r: (1.5 + Math.random() * 3) * U, color,
    });
  }
}
function floater(x, y, text, color) {
  floaters.push({ x, y, text, color, life: 0.9, max: 0.9 });
}

// ---------- Игра ----------
function baseHue() { return 45; }

function resetTower() {
  slabs = [{ x: W / 2, y: groundY(), w: Math.min(150 * U, W * 0.42), hue: baseHue() }];
  debris = [];
  particles = [];
  floaters = [];
  current = null;
}
resetTower();

function spawnNext() {
  const top = slabs[slabs.length - 1];
  const dir = Math.random() < 0.5 ? 1 : -1;
  current = {
    x: W / 2,
    y: top.y - SH(),
    w: top.w,
    hue: (top.hue + 34) % 360,
    vx: dir * (175 + Math.min(430, score * 16)) * U,
  };
}
spawnNext();

function start() {
  state = 'play';
  score = 0;
  elapsed = 0;
  shake = 0;
  flash = 0;
  deadTimer = 0;
  resetTower();
  spawnNext();
  overlay.classList.add('hidden');
  scoreEl.textContent = '0';
}

function addDebris(x, y, w, hue, dir) {
  debris.push({
    x, y, w, hue,
    vx: dir * (60 + Math.random() * 90) * U,
    vy: 30 * U,
    vr: dir * (1.5 + Math.random() * 2),
    rot: 0,
    alpha: 1,
  });
}

function placeSlab() {
  const prev = slabs[slabs.length - 1];
  const cur = current;
  const prevL = prev.x - prev.w / 2, prevR = prev.x + prev.w / 2;
  const curL = cur.x - cur.w / 2, curR = cur.x + cur.w / 2;
  const left = Math.max(prevL, curL);
  const right = Math.min(prevR, curR);
  const overlap = right - left;

  if (overlap <= 0) {
    addDebris(cur.x, cur.y, cur.w, cur.hue, cur.x < prev.x ? -1 : 1);
    die();
    return;
  }

  const perfect = Math.abs(cur.x - prev.x) < 6 * U;
  let nx, nw;
  if (perfect) {
    nx = prev.x;
    nw = cur.w;
    flash = 0.22;
    floater(nx, cur.y - 14 * U, 'ИДЕАЛ', '#ffffff');
    sfx('perfect');
  } else {
    nx = (left + right) / 2;
    nw = overlap;
    if (curL < left) addDebris((curL + left) / 2, cur.y, left - curL, cur.hue, -1);
    if (curR > right) addDebris((right + curR) / 2, cur.y, curR - right, cur.hue, 1);
    sfx('place');
  }
  slabs.push({ x: nx, y: cur.y, w: nw, hue: cur.hue });
  score++;
  scoreEl.textContent = score;
  burst(nx, cur.y + SH() * 0.5, `hsl(${cur.hue},100%,70%)`, 14, 170, Math.PI, 0);

  // Камера: если верхушка выше линии, сдвигаем мир вниз
  const line = H * 0.32;
  if (cur.y < line) {
    const shift = line - cur.y;
    for (const s of slabs) s.y += shift;
    for (const d of debris) d.y += shift;
  }
  spawnNext();
}

function tap() {
  if (state === 'ready') { start(); return; }
  if (state === 'dead') {
    if (deadTimer > 0.45) start();
    return;
  }
  if (current) placeSlab();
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
  flash = 0.6;
  sfx('die');
  if (current) { debris.push({ x: current.x, y: current.y, w: current.w, hue: current.hue, vx: 0, vy: 40 * U, vr: 2, rot: 0, alpha: 1 }); current = null; }
  const top = slabs[slabs.length - 1];
  burst(top.x, top.y, '#ff8a5c', 45, 300);
  if (score > best) {
    best = score;
    localStorage.setItem('tower_best', String(best));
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

function update(dt) {
  elapsed += dt;
  // Частицы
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
  // Отломанные куски падают
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.vy += 900 * U * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.rot += d.vr * dt;
    if (d.y > H + 80) debris.splice(i, 1);
  }
  if (shake > 0) shake = Math.max(0, shake - dt * 40 * U);
  if (flash > 0) flash = Math.max(0, flash - dt * 1.8);

  if (state !== 'play') {
    if (state === 'dead') deadTimer += dt;
    return;
  }

  // Скользящая плита отскакивает от краёв
  if (current) {
    current.x += current.vx * dt;
    const half = current.w / 2 + 12 * U;
    if (current.x < half) { current.x = half; current.vx = Math.abs(current.vx); }
    if (current.x > W - half) { current.x = W - half; current.vx = -Math.abs(current.vx); }
  }
}

// ---------- Отрисовка ----------
const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: ((i * 137.508) % 100) / 100,
  y: ((i * 89.3) % 62) / 100,
  r: 0.6 + ((i * 53) % 10) / 9 * 1.4,
}));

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

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#161028');
  bg.addColorStop(0.55, '#0d0a1c');
  bg.addColorStop(1, '#060510');
  ctx.fillStyle = bg;
  ctx.fillRect(-20, -20, W + 40, H + 40);

  // Звёзды
  for (const s of STARS) {
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 1.6 + s.x * 40));
    ctx.globalAlpha = tw * 0.8;
    ctx.fillStyle = '#cfd8ff';
    ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r * U, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Горизонтальное свечение у основания
  const gy = groundY() + SH();
  const hg = ctx.createRadialGradient(W / 2, gy, 4, W / 2, gy, W * 0.6);
  hg.addColorStop(0, 'rgba(255, 209, 102, 0.3)');
  hg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, gy - H * 0.3, W, H * 0.4);
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
  ctx.lineWidth = 2 * U;
  ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();

  // Отрисовка плит башни
  for (const s of slabs) {
    const h = SH();
    const g = ctx.createLinearGradient(s.x - s.w / 2, 0, s.x + s.w / 2, 0);
    g.addColorStop(0, `hsl(${s.hue}, 95%, 62%)`);
    g.addColorStop(0.5, `hsl(${s.hue}, 100%, 74%)`);
    g.addColorStop(1, `hsl(${s.hue}, 95%, 55%)`);
    ctx.fillStyle = g;
    ctx.shadowColor = `hsl(${s.hue}, 100%, 65%)`;
    ctx.shadowBlur = 16 * U;
    rr(s.x - s.w / 2, s.y, s.w, h - 3 * U, 5 * U);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(s.x - s.w / 2 + 4 * U, s.y + 2 * U, s.w - 8 * U, 2 * U);
  }

  // Падающая/скользящая плита
  if (current) {
    const h = SH();
    const g = ctx.createLinearGradient(current.x - current.w / 2, 0, current.x + current.w / 2, 0);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, `hsl(${current.hue}, 100%, 82%)`);
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.shadowColor = `hsl(${current.hue}, 100%, 70%)`;
    ctx.shadowBlur = 22 * U;
    rr(current.x - current.w / 2, current.y, current.w, h - 3 * U, 5 * U);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Направляющая линия вниз
    const prev = slabs[slabs.length - 1];
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.setLineDash([6 * U, 10 * U]);
    ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.moveTo(current.x, current.y + h); ctx.lineTo(current.x, prev.y); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Отломанные куски
  for (const d of debris) {
    ctx.save();
    ctx.translate(d.x, d.y + SH() / 2);
    ctx.rotate(d.rot);
    ctx.globalAlpha = d.alpha;
    ctx.fillStyle = `hsl(${d.hue}, 90%, 60%)`;
    ctx.shadowColor = `hsl(${d.hue}, 100%, 60%)`;
    ctx.shadowBlur = 10 * U;
    rr(-d.w / 2, -SH() / 2 + 1.5 * U, d.w, SH() - 3 * U, 4 * U);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // Частицы и всплывающий текст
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
    ctx.fillStyle = `rgba(255, 240, 210, ${flash * 0.5})`;
    ctx.fillRect(0, 0, W, H);
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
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
