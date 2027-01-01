// ПРЫЖОК — один тап, прыгаем через шипы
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

let W = 0, H = 0, U = 1, groundY = 0;
let state = 'ready', score = 0, best = Number(localStorage.getItem('jump_best') || 0);
let speed = 0, dist = 0, elapsed = 0, deadTimer = 0, shake = 0, flash = 0;
let py = 0, vy = 0, size = 0, squash = 0;
let spikes = [], dust = [], floaters = [];
let muted = false, audioCtx = null;
bestEl.textContent = best;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  U = Math.max(0.6, Math.min(1.35, Math.min(W / 900, H / 600)));
  groundY = H * 0.76;
  size = 24 * U;
  if (state !== 'play' && state !== 'dead') py = groundY - size;
}
window.addEventListener('resize', resize); resize();

function ac() {
  if (muted) return null;
  if (!audioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; audioCtx = new AC(); }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
function beep(f0, f1, dur, type = 'sine', vol = 0.12) {
  const c = ac(); if (!c) return;
  const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.18) {
  const c = ac(); if (!c) return;
  const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1300; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(c.destination); s.start();
}
function sfx(n) {
  if (n === 'jump') beep(280, 620, 0.11, 'triangle', 0.13);
  if (n === 'land') beep(160, 90, 0.05, 'sine', 0.06);
  if (n === 'point') beep(660, 880, 0.05, 'sine', 0.05);
  if (n === 'die') { beep(210, 45, 0.42, 'sawtooth', 0.18); noise(0.3, 0.2); }
}
soundBtn.onclick = (e) => { e.stopPropagation(); muted = !muted; soundBtn.textContent = muted ? '🔇' : '🔊'; soundBtn.blur(); };

const px = () => W * 0.22;

function puff(x, y, color, count, pow = 150) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, s = (0.2 + Math.random()) * pow * U;
    dust.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30 * U, life: 0.3 + Math.random() * 0.4, max: 0.7, r: (1.5 + Math.random() * 2.5) * U, color });
  }
}
function floater(text, color) { floaters.push({ x: px(), y: py - 18 * U, text, color, life: 0.75, max: 0.75 }); }

function spawnSpike() {
  const count = Math.random() < 0.45 ? 1 : Math.random() < 0.8 ? 2 : 3;
  const w = count * 22 * U;
  const gap = Math.max(290, 440 - score * 4) * U * Math.max(0.8, Math.min(1.2, W / 900));
  const x = spikes.length ? Math.max(...spikes.map(s => s.x + s.w)) + gap : W + 160 * U;
  spikes.push({ x, w, passed: false, tall: Math.random() < 0.25 ? 1.35 : 1 });
}

function start() {
  state = 'play'; score = 0; dist = 0; elapsed = 0; deadTimer = 0; shake = 0; flash = 0;
  speed = 350 * U; spikes = []; dust = []; floaters = [];
  py = groundY - size; vy = 0; squash = 0;
  spawnSpike();
  scoreEl.textContent = '0';
  overlay.classList.add('hidden');
}
function tap() {
  if (state === 'ready') { start(); return; }
  if (state === 'dead') { if (deadTimer > 0.45) start(); return; }
  if (py >= groundY - size - 1) {
    vy = -670 * U;
    squash = 1;
    sfx('jump');
    puff(px(), groundY, '#7dff9b', 10, 110);
  }
}
window.addEventListener('pointerdown', (e) => {
  if (e.target && e.target.closest && e.target.closest('a, button')) return;
  e.preventDefault(); tap();
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'Enter'].includes(e.code)) e.preventDefault();
  tap();
});
document.addEventListener('visibilitychange', () => { last = performance.now(); });

function die() {
  state = 'dead'; deadTimer = 0; shake = 14 * U; flash = 0.6;
  sfx('die');
  puff(px(), py + size / 2, '#ff4d7a', 50, 320);
  puff(px(), py + size / 2, '#ffffff', 16, 200);
  if (score > best) { best = score; localStorage.setItem('jump_best', String(best)); }
  bestEl.textContent = best;
  finalScoreEl.textContent = score; finalBestEl.textContent = best;
  logoEl.classList.add('hidden'); hintEl.classList.add('hidden'); finalEl.classList.remove('hidden');
  playEl.textContent = 'ЕЩЁ РАЗ';
  overlay.classList.remove('hidden');
}

function update(dt) {
  elapsed += dt;
  for (let i = dust.length - 1; i >= 0; i--) {
    const p = dust[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * U * dt;
    p.life -= dt;
    if (p.life <= 0) dust.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    floaters[i].y -= 45 * U * dt; floaters[i].life -= dt;
    if (floaters[i].life <= 0) floaters.splice(i, 1);
  }
  if (shake > 0) shake = Math.max(0, shake - dt * 40 * U);
  if (flash > 0) flash = Math.max(0, flash - dt * 1.6);
  if (squash > 0) squash = Math.max(0, squash - dt * 4);

  if (state !== 'play') { if (state === 'dead') deadTimer += dt; return; }

  speed = (350 + Math.min(330, score * 6)) * U;
  dist += speed * dt;

  // Физика прыжка
  vy += 1850 * U * dt;
  py += vy * dt;
  if (py >= groundY - size) {
    if (vy > 200 * U) { sfx('land'); puff(px(), groundY, '#7dff9b', 6, 90); squash = 0.7; }
    py = groundY - size; vy = 0;
  }
  if (Math.random() < 0.4) {
    dust.push({ x: px() - size * 0.4, y: groundY - 2 * U, vx: -speed * 0.35, vy: -20 * U, life: 0.25, max: 0.25, r: 2 * U, color: '#7dff9b' });
  }

  const bx = px(), bw = size * 0.72, bh = size * 0.85;
  for (let i = spikes.length - 1; i >= 0; i--) {
    const s = spikes[i];
    s.x -= speed * dt;
    const sh = 34 * U * s.tall;
    if (!s.passed && s.x + s.w < bx - bw / 2) {
      s.passed = true; score++; scoreEl.textContent = score;
      floater('+1', '#9effba'); sfx('point');
    }
    // Щедрый хитбокс
    if (s.x + 5 * U < bx + bw / 2 && s.x + s.w - 5 * U > bx - bw / 2 && py + size - 5 * U > groundY - sh) {
      die(); return;
    }
    if (s.x + s.w < -20) spikes.splice(i, 1);
  }
  const right = spikes.length ? Math.max(...spikes.map(s => s.x + s.w)) : W + 100;
  if (right <= W - 20 * U) spawnSpike();
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#081014'); bg.addColorStop(0.6, '#0a1a1c'); bg.addColorStop(1, '#060c10');
  ctx.fillStyle = bg; ctx.fillRect(-20, -20, W + 40, H + 40);

  // Луна / свечение
  const sun = ctx.createRadialGradient(W * 0.78, H * 0.28, 10, W * 0.78, H * 0.28, 160 * U);
  sun.addColorStop(0, 'rgba(125,255,155,0.18)'); sun.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);

  // Параллакс-силуэты
  ctx.fillStyle = 'rgba(20, 55, 55, 0.45)';
  const bs = 140 * U, shift = (dist * 0.25) % bs;
  for (let x = -bs - shift; x < W + bs; x += bs) {
    ctx.beginPath();
    ctx.moveTo(x, groundY); ctx.lineTo(x + bs * 0.5, groundY - 70 * U); ctx.lineTo(x + bs, groundY);
    ctx.fill();
  }

  // Земля
  ctx.fillStyle = '#0b1718'; ctx.fillRect(0, groundY, W, H - groundY);
  ctx.save();
  ctx.shadowColor = '#7dff9b'; ctx.shadowBlur = 16 * U;
  ctx.strokeStyle = '#7dff9b'; ctx.lineWidth = 2.5 * U;
  ctx.beginPath(); ctx.moveTo(0, groundY); ctx.lineTo(W, groundY); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(125,255,155,0.13)'; ctx.lineWidth = 1;
  const step = 60 * U, gs = dist % step;
  for (let x = -gs; x < W; x += step) {
    ctx.beginPath(); ctx.moveTo(x, groundY + 10 * U); ctx.lineTo(x - 24 * U, H); ctx.stroke();
  }

  // Шипы
  for (const s of spikes) {
    const sh = 34 * U * s.tall, n = Math.max(1, Math.round(s.w / (22 * U))), sw = s.w / n;
    ctx.save();
    ctx.shadowColor = '#ff4d7a'; ctx.shadowBlur = 16 * U;
    ctx.fillStyle = '#ff4d7a';
    for (let i = 0; i < n; i++) {
      const x0 = s.x + i * sw;
      ctx.beginPath(); ctx.moveTo(x0, groundY); ctx.lineTo(x0 + sw / 2, groundY - sh); ctx.lineTo(x0 + sw, groundY); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,220,230,0.75)';
    for (let i = 0; i < n; i++) {
      const x0 = s.x + i * sw;
      ctx.beginPath(); ctx.moveTo(x0 + sw * 0.38, groundY - sh); ctx.lineTo(x0 + sw * 0.5, groundY - sh * 0.72); ctx.lineTo(x0 + sw * 0.62, groundY - sh); ctx.fill();
    }
  }

  // Игрок
  if (state !== 'dead') {
    const sx = 1 + squash * 0.22, sy = 1 - squash * 0.25;
    ctx.save();
    ctx.translate(px(), py + size);
    ctx.scale(sx, sy);
    ctx.shadowColor = '#7dff9b'; ctx.shadowBlur = 22 * U;
    ctx.fillStyle = '#7dff9b';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-size / 2, -size, size, size, 6 * U) : ctx.fillRect(-size / 2, -size, size, size);
    ctx.fill();
    ctx.fillStyle = '#f2fff5';
    ctx.fillRect(-size * 0.25, -size * 0.75, size * 0.22, size * 0.22);
    ctx.fillRect(size * 0.05, -size * 0.75, size * 0.22, size * 0.22);
    ctx.restore();
  }

  for (const p of dust) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = `bold ${Math.round(19 * U)}px 'Trebuchet MS', sans-serif`;
  for (const f of floaters) { ctx.globalAlpha = Math.max(0, f.life / f.max); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;
  if (flash > 0) { ctx.fillStyle = `rgba(255,60,100,${flash * 0.45})`; ctx.fillRect(0, 0, W, H); }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw(); requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
