// Анимированные превью и промпты на главной странице
for (const el of document.querySelectorAll('[data-best]')) {
  el.textContent = localStorage.getItem(el.dataset.best) || '0';
}

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) {}
  ta.remove();
  return ok;
}

document.querySelectorAll('.copy-btn').forEach(btn => {
  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = btn.closest('.prompt-block').querySelector('.prompt-text').textContent.trim();
    const ok = await copyText(text);
    btn.textContent = ok ? 'Скопировано ✓' : 'Не удалось';
    btn.classList.toggle('copied', ok);
    setTimeout(() => { btn.textContent = 'Копировать'; btn.classList.remove('copied'); }, 1600);
  });
});

const bg = document.getElementById('bg');
const bctx = bg.getContext('2d');
let BW = 0, BH = 0;
function resizeBg() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  BW = window.innerWidth; BH = window.innerHeight;
  bg.width = Math.round(BW * dpr); bg.height = Math.round(BH * dpr);
  bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeBg); resizeBg();

const stars = Array.from({ length: 70 }, () => ({
  x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6,
  v: 0.004 + Math.random() * 0.015, a: 0.15 + Math.random() * 0.5,
  hue: Math.random() > 0.3 ? 200 : 280,
}));

function drawBg(t) {
  bctx.clearRect(0, 0, BW, BH);
  for (const s of stars) {
    const y = ((s.y - t * s.v) % 1 + 1) % 1;
    const x = s.x * BW + Math.sin(t * 0.5 + s.y * 9) * 8;
    bctx.fillStyle = `hsla(${s.hue}, 90%, 72%, ${s.a * (0.65 + 0.35 * Math.sin(t * 2 + s.x * 10))})`;
    bctx.beginPath(); bctx.arc(x, y * BH, s.r, 0, Math.PI * 2); bctx.fill();
  }
}

const precanvas = document.querySelectorAll('.preview');
const pctx = Array.from(precanvas).map(c => c.getContext('2d'));
const PW = 420, PH = 120;

function impulsePreview(c, t) {
  c.fillStyle = '#080a1a'; c.fillRect(0, 0, PW, PH);
  c.strokeStyle = 'rgba(108,230,255,0.18)'; c.setLineDash([8, 10]);
  c.beginPath(); c.moveTo(0, 60); c.lineTo(PW, 60); c.stroke(); c.setLineDash([]);
  for (const y of [37, 83]) {
    c.strokeStyle = 'rgba(108,230,255,0.09)';
    c.beginPath(); c.moveTo(0, y); c.lineTo(PW, y); c.stroke();
  }
  const shift = (t * 120) % 135;
  for (let i = -1; i < 5; i++) {
    const x = 460 + i * 135 - shift;
    const y = i % 2 === 0 ? 0 : 60;
    c.fillStyle = 'rgba(255,59,107,0.78)';
    c.shadowColor = '#ff3b6b'; c.shadowBlur = 10;
    c.fillRect(x, y, 24, 60);
    c.shadowBlur = 0;
  }
  const lane = Math.floor(t * 0.85) % 2 === 0 ? 37 : 83;
  const bx = 85;
  c.fillStyle = 'rgba(108,230,255,0.35)';
  for (let i = 1; i <= 6; i++) { c.beginPath(); c.arc(bx - i * 7, lane, 4.5 * (1 - i / 8), 0, 6.28); c.fill(); }
  c.shadowColor = '#6ce6ff'; c.shadowBlur = 16;
  c.fillStyle = '#eaffff'; c.beginPath(); c.arc(bx, lane, 7, 0, 6.28); c.fill();
  c.shadowBlur = 0;
}

function jumpPreview(c, t) {
  const g = 94;
  const bg = c.createLinearGradient(0, 0, 0, PH);
  bg.addColorStop(0, '#081014'); bg.addColorStop(1, '#0b1b1c');
  c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
  c.fillStyle = 'rgba(20,55,55,0.45)';
  for (let x = -((t * 30) % 90); x < PW; x += 90) {
    c.beginPath(); c.moveTo(x, g); c.lineTo(x + 45, g - 26); c.lineTo(x + 90, g); c.fill();
  }
  c.fillStyle = '#0b1718'; c.fillRect(0, g, PW, PH - g);
  c.strokeStyle = '#7dff9b'; c.shadowColor = '#7dff9b'; c.shadowBlur = 10;
  c.lineWidth = 2; c.beginPath(); c.moveTo(0, g); c.lineTo(PW, g); c.stroke(); c.shadowBlur = 0;
  const shift = (t * 120) % 150;
  c.fillStyle = '#ff4d7a'; c.shadowColor = '#ff4d7a'; c.shadowBlur = 10;
  for (let i = 0; i < 4; i++) {
    const x = 460 + i * 150 - shift;
    c.beginPath(); c.moveTo(x, g); c.lineTo(x + 10, g - 22); c.lineTo(x + 20, g); c.fill();
  }
  c.shadowBlur = 0;
  const phase = (t * 0.85) % 1;
  const y = g - 16 - Math.sin(phase * Math.PI) * 42;
  c.fillStyle = '#7dff9b'; c.shadowColor = '#7dff9b'; c.shadowBlur = 14;
  c.fillRect(65, y, 16, 16); c.shadowBlur = 0;
  c.fillStyle = '#f2fff5'; c.fillRect(69, y + 3, 3, 3); c.fillRect(75, y + 3, 3, 3);
}

function popPreview(c, t) {
  const bg = c.createLinearGradient(0, 0, PW, PH);
  bg.addColorStop(0, '#150a20'); bg.addColorStop(1, '#0a0a1e');
  c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
  const defs = [
    { x: 80, y: 95, r: 17, type: 'blue', speed: 23 },
    { x: 175, y: 60, r: 13, type: 'gold', speed: 30 },
    { x: 265, y: 90, r: 19, type: 'bomb', speed: 20 },
    { x: 355, y: 55, r: 15, type: 'blue', speed: 27 },
  ];
  for (const d of defs) {
    const y = ((d.y - t * d.speed + 180) % 180) - 30;
    const x = d.x + Math.sin(t * 1.5 + d.x) * 9;
    const c1 = d.type === 'bomb' ? '#ff6b7f' : d.type === 'gold' ? '#ffe28a' : '#a8f0ff';
    const c2 = d.type === 'bomb' ? '#95122b' : d.type === 'gold' ? '#c98a22' : '#2f74d0';
    const gr = c.createRadialGradient(x - d.r * 0.3, y - d.r * 0.3, 2, x, y, d.r);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, c1); gr.addColorStop(1, c2);
    c.fillStyle = gr; c.shadowColor = c1; c.shadowBlur = 12;
    c.beginPath(); c.arc(x, y, d.r, 0, 6.28); c.fill(); c.shadowBlur = 0;
    if (d.type === 'bomb') { c.fillStyle = '#fff'; c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.fillText('✕', x, y + 5); }
  }
}

function orbitPreview(c, t) {
  const cx = 210, cy = 60, R = 44;
  const bg = c.createRadialGradient(cx, cy, 8, cx, cy, 210);
  bg.addColorStop(0, '#1a1030'); bg.addColorStop(1, '#070714');
  c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
  c.strokeStyle = 'rgba(185,139,255,0.55)'; c.shadowColor = '#b98bff'; c.shadowBlur = 10;
  c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R, 0, 6.28); c.stroke(); c.shadowBlur = 0;
  c.strokeStyle = 'rgba(185,139,255,0.12)';
  c.beginPath(); c.arc(cx, cy, R * 0.55, 0, 6.28); c.stroke();
  c.fillStyle = '#e8d9ff'; c.beginPath(); c.arc(cx, cy, 3.5, 0, 6.28); c.fill();
  const items = [
    { a: 0.7, type: 'orb' }, { a: 2.0, type: 'spike' }, { a: 3.4, type: 'orb' }, { a: 4.9, type: 'orb' },
  ];
  for (const it of items) {
    const x = cx + Math.cos(it.a) * R, y = cy + Math.sin(it.a) * R;
    if (it.type === 'orb') {
      c.fillStyle = '#ffd166'; c.shadowColor = '#ffd166'; c.shadowBlur = 12;
      c.beginPath(); c.arc(x, y, 4.5, 0, 6.28); c.fill(); c.shadowBlur = 0;
    } else {
      c.save(); c.translate(x, y); c.rotate(-it.a);
      c.fillStyle = '#ff4d6d'; c.shadowColor = '#ff4d6d'; c.shadowBlur = 10;
      c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 5); c.lineTo(-7, 5); c.closePath(); c.fill();
      c.restore(); c.shadowBlur = 0;
    }
  }
  const a = -Math.PI / 2 + Math.sin(t * 0.9) * 1.7;
  const bx = cx + Math.cos(a) * R, by = cy + Math.sin(a) * R;
  for (let i = 1; i <= 6; i++) {
    const ta = a - Math.cos(t * 0.9) * 0.06 * i;
    c.fillStyle = `rgba(185,139,255,${0.3 * (1 - i / 7)})`;
    c.beginPath(); c.arc(cx + Math.cos(ta) * R, cy + Math.sin(ta) * R, 5 * (1 - i / 8), 0, 6.28); c.fill();
  }
  c.fillStyle = '#fff'; c.shadowColor = '#b98bff'; c.shadowBlur = 14;
  c.beginPath(); c.arc(bx, by, 5.5, 0, 6.28); c.fill(); c.shadowBlur = 0;
}

const drawers = [impulsePreview, jumpPreview, popPreview, orbitPreview];
function loop(now) {
  const t = now / 1000;
  drawBg(t);
  drawers.forEach((fn, i) => fn(pctx[i], t));
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
