// ИМПУЛЬС — аркада с управлением «один тап»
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

let W = 0, H = 0, U = 1, laneY = [0, 0];
let state = 'ready'; // ready | play | dead
let score = 0, best = Number(localStorage.getItem('impulse_best') || 0);
let speed = 0, dist = 0, elapsed = 0, deadTimer = 0, shake = 0, flash = 0;
let obstacles = [], orbs = [], particles = [], floaters = [], trail = [];
let ballLane = 0, ballY = 0, ballDisplayY = 0, ballX = 0, ballR = 12;
let muted = false, audioCtx = null;

bestEl.textContent = best;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  U = Math.max(0.6, Math.min(1.35, Math.min(W / 900, H / 600)));
  laneY = [H * 0.36, H * 0.70];
  ballR = 12 * U;
  ballX = W * 0.22;
  if (state !== 'play') ballDisplayY = laneY[ballLane];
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
  if (name === 'flip') beep(360, 660, 0.08, 'sine', 0.11);
  if (name === 'orb') { beep(880, 1320, 0.12, 'triangle', 0.13); beep(1320, 1760, 0.09, 'sine', 0.06); }
  if (name === 'pass') beep(520, 620, 0.045, 'sine', 0.045);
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
      life: 0.35 + Math.random() * 0.5, max: 0.85,
      r: (1.5 + Math.random() * 3) * U, color,
    });
  }
}
function floater(x, y, text, color) {
  floaters.push({ x, y, text, color, life: 0.8, max: 0.8 });
}

// ---------- Игра ----------
function spawnObstacle(x) {
  const side = Math.random() < 0.5 ? 0 : 1; // какая полоса закрыта
  obstacles.push({ x, side, passed: false });
  const safe = 1 - side;
  if (Math.random() < 0.72) orbs.push({ x: x + gap() * 0.52, lane: safe, taken: false });
}
function gap() {
  return Math.max(215, 350 - score * 2.8) * U * Math.max(0.75, Math.min(1.25, W / 900));
}

function start() {
  state = 'play';
  score = 0;
  elapsed = 0;
  dist = 0;
  speed = 340 * U;
  obstacles = [];
  orbs = [];
  particles = [];
  floaters = [];
  trail = [];
  shake = 0;
  flash = 0;
  deadTimer = 0;
  ballLane = 0;
  ballDisplayY = laneY[0];
  ballY = laneY[0];
  spawnObstacle(W + 220 * U);
  overlay.classList.add('hidden');
  scoreEl.textContent = '0';
}

function tap() {
  if (state === 'ready') { start(); return; }
  if (state === 'dead') {
    if (deadTimer > 0.45) start();
    return;
  }
  ballLane = 1 - ballLane;
  ballY = laneY[ballLane];
  sfx('flip');
  burst(ballX - ballR * 0.5, ballDisplayY, hueColor(0), 9, 130);
}

window.addEventListener('pointerdown', (e) => {
  if (e.target && e.target.closest && e.target.closest('a, button')) return;
  e.preventDefault();
  tap();
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Enter') e.preventDefault();
  tap();
});
document.addEventListener('visibilitychange', () => { last = performance.now(); });

function die() {
  state = 'dead';
  deadTimer = 0;
  shake = 14 * U;
  flash = 0.65;
  sfx('die');
  burst(ballX, ballDisplayY, '#ff5a7a', 55, 340);
  burst(ballX, ballDisplayY, '#ffffff', 20, 220);
  if (score > best) {
    best = score;
    localStorage.setItem('impulse_best', String(best));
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

function hueColor(light = 0) {
  const hue = (190 + Math.min(140, score * 1.6)) % 360;
  return `hsl(${hue}, 100%, ${72 + light}%)`;
}

function update(dt) {
  elapsed += dt;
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

  // Плавная, но очень быстрая анимация смены полосы
  ballDisplayY += (ballY - ballDisplayY) * Math.min(1, dt * 26);

  if (state !== 'play') {
    if (state === 'dead') deadTimer += dt;
    return;
  }

  speed = (340 + Math.min(340, score * 6.5)) * U;
  dist += speed * dt;

  trail.push({ y: ballDisplayY, life: 1 });
  if (trail.length > 20) trail.shift();
  for (const t of trail) t.life -= dt * 2.4;

  // Движение препятствий и spheres
  const ow = 46 * U;
  const hitHalf = ow * 0.28 + ballR * 0.4;
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.x -= speed * dt;
    if (!o.passed && o.x + ow / 2 < ballX - ballR) {
      o.passed = true;
      score++;
      scoreEl.textContent = score;
      floater(ballX + 30 * U, ballDisplayY - 34 * U, '+1', '#9fe8ff');
      sfx('pass');
    }
    if (Math.abs(o.x - ballX) < hitHalf && o.side === ballLane) { die(); return; }
    if (o.x < -ow) obstacles.splice(i, 1);
  }
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    o.x -= speed * dt;
    if (!o.taken && Math.hypot(o.x - ballX, laneY[o.lane] - ballDisplayY) < ballR + 16 * U) {
      o.taken = true;
      score += 3;
      scoreEl.textContent = score;
      burst(o.x, laneY[o.lane], '#ffd66e', 16, 180);
      floater(o.x, laneY[o.lane] - 22 * U, '+3', '#ffd66e');
      sfx('orb');
    }
    if (o.x < -30) orbs.splice(i, 1);
  }

  // Добавление новых препятствий с честным промежутком
  const rightmost = obstacles.length ? Math.max(...obstacles.map(o => o.x)) : W + 100;
  if (rightmost <= W - gap()) spawnObstacle(rightmost + gap());
}

// ---------- Отрисовка ----------
function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  // Фон
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#080716');
  bg.addColorStop(0.5, '#0c0b20');
  bg.addColorStop(1, '#060611');
  ctx.fillStyle = bg;
  ctx.fillRect(-20, -20, W + 40, H + 40);

  const col = hueColor();
  const mid = (laneY[0] + laneY[1]) / 2;

  // Сетка скорости
  ctx.strokeStyle = 'rgba(110, 170, 255, 0.07)';
  ctx.lineWidth = 1;
  const step = 90 * U;
  const shift = (dist % step);
  for (let x = -shift; x < W + step; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (const y of [laneY[0], mid, laneY[1]]) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  // Разделитель полос
  ctx.save();
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.22 + 0.08 * Math.sin(elapsed * 4);
  ctx.lineWidth = 2;
  ctx.setLineDash([12 * U, 14 * U]);
  ctx.lineDashOffset = -dist * 0.6;
  ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(W, mid); ctx.stroke();
  ctx.restore();

  // Препятствия
  const ow = 46 * U;
  const laneH = (laneY[1] - laneY[0]) * 0.62;
  for (const o of obstacles) {
    const cy = laneY[o.side];
    const top = o.side === 0 ? 0 : cy - laneH / 2;
    const h = o.side === 0 ? cy + laneH / 2 : H - (cy - laneH / 2);
    const grad = ctx.createLinearGradient(o.x - ow / 2, 0, o.x + ow / 2, 0);
    grad.addColorStop(0, '#ff3b6b');
    grad.addColorStop(0.5, '#9d1c5a');
    grad.addColorStop(1, '#ff3b6b');
    ctx.save();
    ctx.shadowColor = '#ff3b6b';
    ctx.shadowBlur = 18 * U;
    ctx.fillStyle = grad;
    ctx.fillRect(o.x - ow / 2, top, ow, h);
    ctx.restore();
    // Яркие края и полосы опасности
    ctx.fillStyle = 'rgba(255, 210, 225, 0.85)';
    ctx.fillRect(o.x - ow / 2, top, 3 * U, h);
    ctx.fillRect(o.x + ow / 2 - 3 * U, top, 3 * U, h);
    ctx.strokeStyle = 'rgba(255,140,170,0.45)';
    ctx.lineWidth = 2 * U;
    for (let y = top + 14 * U; y < top + h; y += 26 * U) {
      ctx.beginPath();
      ctx.moveTo(o.x - ow * 0.25, y);
      ctx.lineTo(o.x + ow * 0.25, y + 10 * U);
      ctx.stroke();
    }
    // Мягкое свежение на границе безопасной полосы
    const edgeY = o.side === 0 ? cy + laneH / 2 : cy - laneH / 2;
    const g2 = ctx.createRadialGradient(o.x, edgeY, 2, o.x, edgeY, 55 * U);
    g2.addColorStop(0, 'rgba(255,70,110,0.5)');
    g2.addColorStop(1, 'rgba(255,70,110,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(o.x - 55 * U, edgeY - 55 * U, 110 * U, 110 * U);
  }

  // Сферы
  for (const o of orbs) {
    const y = laneY[o.lane] + Math.sin(elapsed * 5 + o.x * 0.02) * 4 * U;
    const r = 10 * U;
    const g = ctx.createRadialGradient(o.x, y, 1, o.x, y, r * 2.8);
    g.addColorStop(0, '#fff8cf');
    g.addColorStop(0.35, '#ffd166');
    g.addColorStop(1, 'rgba(255,190,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(o.x, y, r * 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3b8';
    ctx.beginPath(); ctx.arc(o.x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  }

  // Шар и шлейф
  if (state !== 'dead') {
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      const k = (i + 1) / trail.length;
      ctx.fillStyle = col;
      ctx.globalAlpha = Math.max(0, t.life) * k * 0.35;
      ctx.beginPath();
      ctx.arc(ballX - (trail.length - i) * 3.2 * U, t.y, ballR * k * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const y = ballDisplayY;
    const glow = ctx.createRadialGradient(ballX, y, 1, ballX, y, ballR * 3.5);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.25, col);
    glow.addColorStop(1, 'rgba(80,200,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(ballX, y, ballR * 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ballX, y, ballR * 0.78, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.arc(ballX, y, ballR * 1.2, elapsed * 3, elapsed * 3 + Math.PI * 1.4); ctx.stroke();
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

  // Вспышка при столкновении
  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 60, 100, ${flash * 0.45})`;
    ctx.fillRect(0, 0, W, H);
  }
  // Виньетка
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
