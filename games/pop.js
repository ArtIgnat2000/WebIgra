// ЛОПНИ! — кликай по пузырям, не трогай красные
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

let W = 0, H = 0, U = 1;
let state = 'ready', score = 0, best = Number(localStorage.getItem('pop_best') || 0);
let elapsed = 0, spawnTimer = 0, deadTimer = 0, shake = 0, flash = 0;
let bubbles = [], parts = [], rings = [], floaters = [];
let muted = false, audioCtx = null;
bestEl.textContent = best;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  U = Math.max(0.6, Math.min(1.35, Math.min(W / 900, H / 600)));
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
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1600; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(c.destination); s.start();
}
function sfx(n) {
  if (n === 'pop') beep(420, 950, 0.09, 'sine', 0.13);
  if (n === 'gold') { beep(760, 1400, 0.12, 'triangle', 0.14); beep(1200, 1800, 0.09, 'sine', 0.07); }
  if (n === 'die') { beep(220, 45, 0.45, 'sawtooth', 0.18); noise(0.35, 0.22); }
}
soundBtn.onclick = (e) => { e.stopPropagation(); muted = !muted; soundBtn.textContent = muted ? '🔇' : '🔊'; soundBtn.blur(); };

function spawnBubble() {
  const bomb = Math.random() < Math.min(0.3, 0.14 + score * 0.002);
  const gold = !bomb && Math.random() < 0.18;
  const r = (bomb ? 22 + Math.random() * 5 : gold ? 17 : 24 + Math.random() * 14) * U;
  bubbles.push({
    x: r + 16 * U + Math.random() * Math.max(20, W - 2 * r - 32 * U),
    y: H + r + 10,
    r,
    type: bomb ? 'bomb' : gold ? 'gold' : 'blue',
    vy: (75 + Math.random() * 40 + Math.min(120, score * 1.4)) * U,
    drift: (Math.random() - 0.5) * 34 * U,
    phase: Math.random() * 6.28,
  });
}
function burst(x, y, color, count, pow = 190) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, s = (0.2 + Math.random()) * pow * U;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.45, max: 0.75, r: (1.5 + Math.random() * 3) * U, color });
  }
}

function start() {
  state = 'play'; score = 0; elapsed = 0; spawnTimer = 0; deadTimer = 0; shake = 0; flash = 0;
  bubbles = []; parts = []; rings = []; floaters = [];
  scoreEl.textContent = '0';
  overlay.classList.add('hidden');
  for (let i = 0; i < 4; i++) spawnBubble();
}
function die(b) {
  state = 'dead'; deadTimer = 0; shake = 16 * U; flash = 0.7;
  sfx('die');
  burst(b.x, b.y, '#ff415f', 55, 330);
  burst(b.x, b.y, '#ffd0d8', 20, 210);
  rings.push({ x: b.x, y: b.y, r: b.r, life: 0.5, max: 0.5, color: '#ff415f' });
  if (score > best) { best = score; localStorage.setItem('pop_best', String(best)); }
  bestEl.textContent = best;
  finalScoreEl.textContent = score; finalBestEl.textContent = best;
  logoEl.classList.add('hidden'); hintEl.classList.add('hidden'); finalEl.classList.remove('hidden');
  playEl.textContent = 'ЕЩЁ РАЗ';
  overlay.classList.remove('hidden');
}
function tap(x, y) {
  if (state === 'ready') { start(); return; }
  if (state === 'dead') { if (deadTimer > 0.45) start(); return; }
  // Проверяем сверху вниз (последние — ближе)
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (Math.hypot(x - b.x, y - b.y) <= b.r + 10 * U) {
      if (b.type === 'bomb') { die(b); return; }
      const pts = b.type === 'gold' ? 3 : 1;
      score += pts; scoreEl.textContent = score;
      const color = b.type === 'gold' ? '#ffd166' : '#6ce6ff';
      burst(b.x, b.y, color, 16, 210);
      rings.push({ x: b.x, y: b.y, r: b.r, life: 0.32, max: 0.32, color });
      floaters.push({ x: b.x, y: b.y - b.r, text: '+' + pts, color, life: 0.7, max: 0.7 });
      b.type === 'gold' ? sfx('gold') : sfx('pop');
      bubbles.splice(i, 1);
      return;
    }
  }
}
window.addEventListener('pointerdown', (e) => {
  if (e.target && e.target.closest && e.target.closest('a, button')) return;
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  tap(e.clientX - r.left, e.clientY - r.top);
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (['Space', 'Enter'].includes(e.code)) e.preventDefault();
  tap(W / 2, H / 2);
});
document.addEventListener('visibilitychange', () => { last = performance.now(); });

function update(dt) {
  elapsed += dt;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 180 * U * dt;
    p.life -= dt; if (p.life <= 0) parts.splice(i, 1);
  }
  for (const arr of [rings, floaters]) for (let i = arr.length - 1; i >= 0; i--) {
    arr[i].life -= dt; if (arr[i].life <= 0) arr.splice(i, 1);
  }
  for (const f of floaters) f.y -= 45 * U * dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 40 * U);
  if (flash > 0) flash = Math.max(0, flash - dt * 1.6);
  if (state !== 'play') { if (state === 'dead') deadTimer += dt; return; }

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnBubble();
    spawnTimer = Math.max(0.24, 0.65 - score * 0.007) * (0.8 + Math.random() * 0.4);
  }
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.y -= b.vy * dt;
    b.x += (b.drift + Math.sin(elapsed * 2.4 + b.phase) * 24 * U) * dt;
    if (b.x < b.r) { b.x = b.r; b.drift = Math.abs(b.drift); }
    if (b.x > W - b.r) { b.x = W - b.r; b.drift = -Math.abs(b.drift); }
    if (b.y < -b.r - 20) bubbles.splice(i, 1);
  }
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#150a20'); bg.addColorStop(0.5, '#0e0a22'); bg.addColorStop(1, '#080a1c');
  ctx.fillStyle = bg; ctx.fillRect(-20, -20, W + 40, H + 40);

  // Мягкие фоновые пятна
  for (let i = 0; i < 3; i++) {
    const x = W * (0.2 + i * 0.3), y = H * (0.3 + (i % 2) * 0.35) + Math.sin(elapsed * 0.6 + i) * 20;
    const g = ctx.createRadialGradient(x, y, 5, x, y, 190 * U);
    g.addColorStop(0, i === 1 ? 'rgba(255,130,210,0.08)' : 'rgba(120,120,255,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 190 * U, y - 190 * U, 380 * U, 380 * U);
  }

  // Пузыри
  for (const b of bubbles) {
    const bomb = b.type === 'bomb', gold = b.type === 'gold';
    const c1 = bomb ? '#ff6b7f' : gold ? '#ffe28a' : '#a8f0ff';
    const c2 = bomb ? '#95122b' : gold ? '#c98a22' : '#2f74d0';
    const g = ctx.createRadialGradient(b.x - b.r * 0.32, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.22, c1); g.addColorStop(1, c2);
    ctx.save();
    ctx.shadowColor = c1; ctx.shadowBlur = (bomb ? 22 : 15) * U;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = bomb ? 'rgba(255,180,190,0.8)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5 * U;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
    // Блик
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(b.x - b.r * 0.35, b.y - b.r * 0.38, b.r * 0.2, b.r * 0.11, -0.6, 0, Math.PI * 2); ctx.fill();
    if (bomb) {
      const p = 0.6 + 0.4 * Math.sin(elapsed * 9 + b.phase);
      ctx.strokeStyle = `rgba(255,60,80,${p})`;
      ctx.lineWidth = 2 * U;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 6 * U, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(b.r * 1.1)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('✕', b.x, b.y + 1 * U);
      ctx.textBaseline = 'alphabetic';
    }
  }

  for (const r of rings) {
    ctx.globalAlpha = Math.max(0, r.life / r.max);
    ctx.strokeStyle = r.color; ctx.lineWidth = 2.5 * U;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (1 + (1 - r.life / r.max) * 1.3), 0, Math.PI * 2); ctx.stroke();
  }
  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = `bold ${Math.round(22 * U)}px 'Trebuchet MS', sans-serif`;
  for (const f of floaters) { ctx.globalAlpha = Math.max(0, f.life / f.max); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;
  if (flash > 0) { ctx.fillStyle = `rgba(255,50,90,${flash * 0.45})`; ctx.fillRect(0, 0, W, H); }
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
