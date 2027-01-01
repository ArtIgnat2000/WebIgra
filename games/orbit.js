// ОРБИТА — один тап разворачивает движение по кругу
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

let W = 0, H = 0, U = 1, cx = 0, cy = 0, R = 0;
let state = 'ready', score = 0, best = Number(localStorage.getItem('orbit_best') || 0);
let elapsed = 0, ang = -Math.PI / 2, dir = 1, deadTimer = 0, shake = 0, flash = 0;
let items = [], parts = [], rings = [], floaters = [], trail = [];
let muted = false, audioCtx = null;
bestEl.textContent = best;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  U = Math.max(0.6, Math.min(1.35, Math.min(W / 900, H / 600)));
  cx = W / 2; cy = H / 2 + 14 * U;
  R = Math.min(W * 0.34, H * 0.3, 230 * U);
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
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1500; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(c.destination); s.start();
}
function sfx(n) {
  if (n === 'flip') beep(300, 480, 0.07, 'triangle', 0.1);
  if (n === 'orb') { beep(780, 1320, 0.12, 'sine', 0.13); beep(1180, 1600, 0.08, 'triangle', 0.06); }
  if (n === 'die') { beep(220, 45, 0.45, 'sawtooth', 0.18); noise(0.32, 0.2); }
}
soundBtn.onclick = (e) => { e.stopPropagation(); muted = !muted; soundBtn.textContent = muted ? '🔇' : '🔊'; soundBtn.blur(); };

function burst(x, y, color, count, pow = 190) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, s = (0.2 + Math.random()) * pow * U;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.45, max: 0.75, r: (1.5 + Math.random() * 2.8) * U, color });
  }
}
function addItem(type, angle) {
  items.push({ a: angle, type });
}
function spawnAhead() {
  // Размещаем предмет в 1.1–2.4 рад от текущего положения в случайную сторону
  const delta = (1.1 + Math.random() * 1.3) * (Math.random() < 0.5 ? 1 : -1);
  const a = (ang + delta + Math.PI * 4) % (Math.PI * 2);
  const tooClose = items.some(it => Math.abs(Math.atan2(Math.sin(it.a - a), Math.cos(it.a - a))) < 0.45);
  if (tooClose) return;
  const redChance = Math.min(0.45, 0.25 + score * 0.004);
  addItem(Math.random() < redChance ? 'spike' : 'orb', a);
}

function start() {
  state = 'play'; score = 0; elapsed = 0; deadTimer = 0; shake = 0; flash = 0;
  ang = -Math.PI / 2; dir = 1; items = []; parts = []; rings = []; floaters = []; trail = [];
  addItem('orb', -Math.PI / 2 + 1.2);
  addItem('orb', -Math.PI / 2 + 2.4);
  addItem('spike', -Math.PI / 2 + 3.5);
  addItem('orb', -Math.PI / 2 - 1.3);
  scoreEl.textContent = '0';
  overlay.classList.add('hidden');
}
function tap() {
  if (state === 'ready') { start(); return; }
  if (state === 'dead') { if (deadTimer > 0.45) start(); return; }
  dir = -dir;
  sfx('flip');
  const x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R;
  burst(x, y, '#b98bff', 8, 110);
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
  state = 'dead'; deadTimer = 0; shake = 14 * U; flash = 0.65;
  sfx('die');
  const x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R;
  burst(x, y, '#ff4d6d', 50, 320);
  burst(x, y, '#ffffff', 16, 200);
  if (score > best) { best = score; localStorage.setItem('orbit_best', String(best)); }
  bestEl.textContent = best;
  finalScoreEl.textContent = score; finalBestEl.textContent = best;
  logoEl.classList.add('hidden'); hintEl.classList.add('hidden'); finalEl.classList.remove('hidden');
  playEl.textContent = 'ЕЩЁ РАЗ';
  overlay.classList.remove('hidden');
}

function update(dt) {
  elapsed += dt;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * U * dt;
    p.life -= dt; if (p.life <= 0) parts.splice(i, 1);
  }
  for (const arr of [rings, floaters]) for (let i = arr.length - 1; i >= 0; i--) {
    arr[i].life -= dt; if (arr[i].life <= 0) arr.splice(i, 1);
  }
  for (const f of floaters) f.y -= 45 * U * dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 40 * U);
  if (flash > 0) flash = Math.max(0, flash - dt * 1.6);
  if (state !== 'play') { if (state === 'dead') deadTimer += dt; return; }

  const omega = (2.0 + Math.min(1.5, score * 0.035)) * dir;
  ang = (ang + omega * dt + Math.PI * 4) % (Math.PI * 2);
  const bx = cx + Math.cos(ang) * R, by = cy + Math.sin(ang) * R;

  trail.push({ x: bx, y: by, life: 1 });
  if (trail.length > 22) trail.shift();
  for (const t of trail) t.life -= dt * 2.6;

  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    const da = Math.abs(Math.atan2(Math.sin(it.a - ang), Math.cos(it.a - ang)));
    if (da < 0.14) {
      const ix = cx + Math.cos(it.a) * R, iy = cy + Math.sin(it.a) * R;
      if (it.type === 'spike') { die(); return; }
      score++; scoreEl.textContent = score;
      burst(ix, iy, '#ffd166', 14, 180);
      rings.push({ x: ix, y: iy, r: 10 * U, life: 0.3, max: 0.3, color: '#ffd166' });
      floaters.push({ x: ix, y: iy - 18 * U, text: '+1', color: '#ffd166', life: 0.7, max: 0.7 });
      sfx('orb');
      items.splice(i, 1);
      spawnAhead();
    }
  }
  if (items.length < 4 && Math.random() < dt * 1.4) spawnAhead();
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(W, H) * 0.75);
  bg.addColorStop(0, '#19102e'); bg.addColorStop(0.6, '#0c0a1c'); bg.addColorStop(1, '#060611');
  ctx.fillStyle = bg; ctx.fillRect(-20, -20, W + 40, H + 40);

  // Кольца и деления
  ctx.strokeStyle = 'rgba(160, 130, 255, 0.12)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.55, 0, Math.PI * 2); ctx.stroke();
  ctx.save();
  ctx.shadowColor = '#9d7bff'; ctx.shadowBlur = 14 * U;
  ctx.strokeStyle = 'rgba(185, 139, 255, 0.6)'; ctx.lineWidth = 2 * U;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2 + elapsed * 0.12 * dir;
    const r1 = R - 12 * U, r2 = R - (i % 3 === 0 ? 24 : 17) * U;
    ctx.strokeStyle = 'rgba(185,139,255,0.22)'; ctx.lineWidth = 1.5 * U;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
  }
  // Ядро
  const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, 48 * U);
  core.addColorStop(0, 'rgba(220,190,255,0.5)'); core.addColorStop(1, 'rgba(120,80,255,0)');
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, 48 * U, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8d9ff'; ctx.beginPath(); ctx.arc(cx, cy, 5 * U, 0, Math.PI * 2); ctx.fill();

  // Предметы на орбите
  for (const it of items) {
    const x = cx + Math.cos(it.a) * R, y = cy + Math.sin(it.a) * R;
    if (it.type === 'orb') {
      const g = ctx.createRadialGradient(x, y, 1, x, y, 20 * U);
      g.addColorStop(0, '#fff8cf'); g.addColorStop(0.4, '#ffd166'); g.addColorStop(1, 'rgba(255,190,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 20 * U, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff5c0'; ctx.beginPath(); ctx.arc(x, y, 5 * U, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(-it.a);
      ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 16 * U;
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.moveTo(0, -16 * U); ctx.lineTo(11 * U, 8 * U); ctx.lineTo(0, 3 * U); ctx.lineTo(-11 * U, 8 * U); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  // Шлейф и шар
  if (state !== 'dead') {
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      ctx.globalAlpha = Math.max(0, t.life) * ((i + 1) / trail.length) * 0.45;
      ctx.fillStyle = '#b98bff';
      ctx.beginPath(); ctx.arc(t.x, t.y, (i + 1) / trail.length * 9 * U, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const bx = cx + Math.cos(ang) * R, by = cy + Math.sin(ang) * R;
    const g = ctx.createRadialGradient(bx, by, 1, bx, by, 26 * U);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#c7a8ff'); g.addColorStop(1, 'rgba(150,100,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, 26 * U, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, 7 * U, 0, Math.PI * 2); ctx.fill();
  }

  for (const r of rings) {
    ctx.globalAlpha = Math.max(0, r.life / r.max);
    ctx.strokeStyle = r.color; ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (1 + (1 - r.life / r.max) * 1.6), 0, Math.PI * 2); ctx.stroke();
  }
  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = `bold ${Math.round(20 * U)}px 'Trebuchet MS', sans-serif`;
  for (const f of floaters) { ctx.globalAlpha = Math.max(0, f.life / f.max); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;
  if (flash > 0) { ctx.fillStyle = `rgba(255,50,90,${flash * 0.45})`; ctx.fillRect(0, 0, W, H); }
  const v = ctx.createRadialGradient(cx, cy, H * 0.25, cx, cy, Math.max(W, H) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw(); requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
