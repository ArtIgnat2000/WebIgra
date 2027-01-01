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

function colorPreview(c, t) {
  const bg = c.createLinearGradient(0, 0, 0, PH);
  bg.addColorStop(0, '#150c22'); bg.addColorStop(1, '#080611');
  c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
  c.strokeStyle = 'rgba(255,157,226,0.22)'; c.setLineDash([6, 9]);
  c.beginPath(); c.moveTo(210, 0); c.lineTo(210, PH); c.stroke(); c.setLineDash([]);
  const cols = ['#6ce6ff', '#ff8ad4', '#ffd166'];
  const ci = Math.floor(t * 1.1) % 3;
  const cy = PH - 16;
  const gr = c.createRadialGradient(210, cy, 2, 210, cy, 30);
  gr.addColorStop(0, cols[ci]); gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr; c.beginPath(); c.arc(210, cy, 30, 0, 6.28); c.fill();
  c.shadowColor = cols[ci]; c.shadowBlur = 12;
  c.fillStyle = '#fff'; c.beginPath(); c.arc(210, cy, 9, 0, 6.28); c.fill();
  c.shadowBlur = 0;
  for (let i = 0; i < 3; i++) {
    const y = ((t * 62 + i * 52) % 150) - 25;
    const cc = cols[(i + 2) % 3];
    c.fillStyle = cc; c.shadowColor = cc; c.shadowBlur = 8;
    c.beginPath(); c.arc(210 + Math.sin(t * 2 + i * 2) * 5, y, 6, 0, 6.28); c.fill();
    c.shadowBlur = 0;
  }
}

function towerPreview(c, t) {
  const bg = c.createLinearGradient(0, 0, 0, PH);
  bg.addColorStop(0, '#161028'); bg.addColorStop(1, '#060510');
  c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
  c.fillStyle = '#cfd8ff';
  for (const [sx, sy, r] of [[60, 18, 1.1], [150, 40, 0.9], [330, 14, 1.3], [392, 46, 0.8], [255, 10, 1]]) {
    c.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(t * 1.7 + sx));
    c.beginPath(); c.arc(sx, sy, r, 0, 6.28); c.fill();
  }
  c.globalAlpha = 1;
  const hues = [45, 79, 113, 147, 181];
  const widths = [150, 138, 122, 104, 88];
  const offs = [0, -4, 7, -9, 12];
  const h = 13, base = PH - 8;
  for (let i = 0; i < 5; i++) {
    const y = base - i * h - h;
    const w = widths[i], x = 210 + offs[i] - w / 2;
    c.fillStyle = `hsl(${hues[i]}, 95%, 62%)`;
    c.shadowColor = `hsl(${hues[i]}, 100%, 60%)`; c.shadowBlur = 8;
    c.fillRect(x, y, w, h - 2);
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(x + 2, y + 1, w - 4, 1.5);
  }
  const slide = Math.sin(t * 2.3) * 120;
  const y = base - 5 * h - h;
  c.fillStyle = '#ffffff'; c.shadowColor = '#ffd166'; c.shadowBlur = 10;
  c.fillRect(210 + slide - 44, y, 88, h - 2);
  c.shadowBlur = 0;
}

function tilesPreview(c, t) {
  const field = 200, fx = (PW - field) / 2, cw = field / 4;
  const bg = c.createLinearGradient(0, 0, 0, PH);
  bg.addColorStop(0, '#0a1420'); bg.addColorStop(1, '#05070f');
  c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.fillRect(0, 0, fx, PH); c.fillRect(fx + field, 0, fx, PH);
  c.strokeStyle = 'rgba(140,220,255,0.15)';
  c.lineWidth = 1;
  for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(fx + i * cw, 0); c.lineTo(fx + i * cw, PH); c.stroke(); }
  const hues = [335, 45, 160, 262];
  for (let i = 0; i < 4; i++) {
    const y = ((t * 78 + i * 47) % 165) - 34;
    c.fillStyle = `hsl(${hues[i]}, 95%, 60%)`;
    c.shadowColor = `hsl(${hues[i]}, 100%, 62%)`; c.shadowBlur = 9;
    c.fillRect(fx + i * cw + 4, y, cw - 8, 26);
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(255,255,255,0.4)';
    c.fillRect(fx + i * cw + 8, y + 3, cw - 16, 3);
  }
  c.strokeStyle = 'rgba(255,90,122,0.55)';
  c.shadowColor = '#ff5a7a'; c.shadowBlur = 6;
  c.beginPath(); c.moveTo(fx, PH - 4); c.lineTo(fx + field, PH - 4); c.stroke();
  c.shadowBlur = 0;
}

const drawers = [impulsePreview, colorPreview, towerPreview, tilesPreview];
function loop(now) {
  const t = now / 1000;
  drawBg(t);
  drawers.forEach((fn, i) => fn(pctx[i], t));
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
