// Dawnwater Ledger — one fishing day at a painted cove.
// Cast into three spots, read the bite, fight the fish on line tension,
// fill the catch log, and spend the day's coins on better gear before dusk.
import { SPECIES, SPOTS, RARITY, rollFish, rollWeight, fishValue } from './fish-species.js';
import { drawFish } from './render-fish.js';
import { sfx, setMuted, isMuted } from './audio.js';

const W = 1280, H = 720, WATER_Y = 438;
const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

// Seeded random so ?seed= replays a day and screenshots are deterministic.
let seed = Number(params.get('seed') ?? (Date.now() % 100000));
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

const UPGRADES = [
  { id: 'rod',  name: 'Bamboo Rod+',   desc: 'reel 25% faster',        costs: [60, 140, 300] },
  { id: 'line', name: 'Silk Line+',    desc: 'tension forgives more',  costs: [50, 120, 260] },
  { id: 'lure', name: 'Glow Lure+',    desc: 'rarer fish bite',        costs: [70, 160, 340] },
];

const S = {
  phase: 'ready', // ready | charging | casting | waiting | bite | hooked | caught | escaped | dayover
  time: 0, hour: 6.2, day: 1,
  spot: 1, power: 0, powerDir: 1,
  bobber: null, castT: 0, castFrom: null, castTo: null,
  waitT: 0, biteIn: 0, biteWindow: 0, nibbles: 0,
  fish: null, fishKg: 0, fishValue: 0, distance: 0, tension: 0.3,
  runT: 0, running: false, slackT: 0, strainT: 0, fishAngle: 0, fishJump: 0,
  coins: 40, catches: [], totalKg: 0, bestKg: 0, casts: 0,
  gear: { rod: 0, line: 0, lure: 0 },
  overlay: null, // 'log' | null
  banner: '', bannerT: 0, toast: '', toastT: 0,
  particles: [], ripples: [], holding: false, reelClickT: 0,
  caughtCard: null, shake: 0,
};
const buttons = [];

function luck() { return 1 + S.gear.lure * 0.55; }
function reelRate() { return 26 * (1 + S.gear.rod * 0.25); }
function tensionLimit() { return 1 + S.gear.line * 0.18; }
function clockText() {
  const h = Math.floor(S.hour), m = Math.floor((S.hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function say(text, secs = 2.6) { S.banner = text; S.bannerT = secs; }
function toast(text) { S.toast = text; S.toastT = 3.2; }

// ---------- flow ----------
function startCharge() {
  if (S.phase !== 'ready' || S.overlay) return;
  S.phase = 'charging'; S.power = 0; S.powerDir = 1;
}
function releaseCast() {
  if (S.phase !== 'charging') return;
  const reach = 300 + S.power * 560 + S.spot * 40;
  S.castFrom = rodTip();
  S.castTo = { x: 330 + reach, y: WATER_Y + 26 + S.power * 90 + rand() * 30 };
  S.castTo.x = Math.min(S.castTo.x, 1180);
  S.castT = 0; S.phase = 'casting'; S.casts++;
  sfx.cast();
}
function landBobber() {
  S.bobber = { x: S.castTo.x, y: S.castTo.y };
  S.phase = 'waiting';
  S.biteIn = 1.6 + rand() * 3.6 - S.gear.lure * 0.3;
  S.nibbles = 0;
  splash(S.bobber.x, S.bobber.y, 14);
  ripple(S.bobber.x, S.bobber.y);
  sfx.plop();
  advanceClock(0.12);
}
function startBite() {
  S.phase = 'bite';
  S.biteWindow = 0.85;
  S.fish = rollFish(S.spot, luck(), S.hour, rand);
  S.fishKg = rollWeight(S.fish, rand);
  S.fishValue = fishValue(S.fish, S.fishKg);
  splash(S.bobber.x, S.bobber.y, 22);
  ripple(S.bobber.x, S.bobber.y);
  sfx.bite();
}
function hookFish() {
  if (S.phase !== 'bite') return;
  S.phase = 'hooked';
  S.distance = 55 + S.fishKg * 4 + S.spot * 14;
  S.tension = 0.42; S.runT = 1.2 + rand() * 1.6; S.running = false;
  S.slackT = 0; S.strainT = 0; S.fishJump = 0;
  S.shake = 6;
  splash(S.bobber.x, S.bobber.y, 30);
  sfx.hook(); sfx.splash();
  say('Hooked! Hold to reel — ease off when it runs!', 2.2);
}
function landFish() {
  const entry = { species: S.fish, kg: S.fishKg, value: S.fishValue, spot: S.spot, hour: S.hour };
  S.catches.push(entry);
  S.coins += S.fishValue;
  S.totalKg += S.fishKg;
  S.bestKg = Math.max(S.bestKg, S.fishKg);
  S.caughtCard = entry;
  S.phase = 'caught';
  splash(430, WATER_Y + 10, 42);
  sfx.fanfare(); sfx.coin();
  advanceClock(0.22);
}
function loseFish(why) {
  S.phase = 'escaped';
  S.banner = why; S.bannerT = 2.6;
  if (why.includes('snapped')) sfx.snap(); else sfx.splash();
  advanceClock(0.15);
}
function backToReady() {
  S.phase = S.hour >= 18 ? 'dayover' : 'ready';
  S.bobber = null; S.fish = null; S.caughtCard = null; S.tension = 0.3;
  if (S.phase === 'dayover') { S.overlay = 'log'; say('Dusk. The ledger closes — press Enter for a new dawn.', 6); }
}
function advanceClock(hours) { S.hour = Math.min(18.4, S.hour + hours); }
function newDay() {
  S.day++; S.hour = 6.2; S.catches = []; S.totalKg = 0; S.bestKg = 0; S.casts = 0;
  S.overlay = null; S.phase = 'ready'; S.bobber = null; S.fish = null;
  say(`Day ${S.day} — first light on Dawnwater Cove.`, 3);
}
function buyUpgrade(u) {
  const lvl = S.gear[u.id];
  if (lvl >= 3) return toast('Already the finest in the cove.');
  const cost = u.costs[lvl];
  if (S.coins < cost) return toast(`Need ${cost} coins — the fish are waiting.`);
  S.coins -= cost; S.gear[u.id]++;
  sfx.buy();
  toast(`${u.name} level ${S.gear[u.id]} fitted. ${u.desc}.`);
}

// ---------- effects ----------
function splash(x, y, n) {
  for (let i = 0; i < n; i++) {
    S.particles.push({
      x, y, vx: (rand() - 0.5) * 260, vy: -60 - rand() * 240,
      life: 0.5 + rand() * 0.5, r: 1.6 + rand() * 3.2,
    });
  }
}
function ripple(x, y) { S.ripples.push({ x, y, r: 6, life: 1.6 }); }
function rodTip() {
  const bend = S.phase === 'hooked' ? S.tension * 46 : S.phase === 'charging' ? -S.power * 26 : 0;
  return { x: 356 - bend * 0.5, y: 268 + bend };
}

// ---------- update ----------
function update(dt) {
  S.time += dt;
  S.bannerT = Math.max(0, S.bannerT - dt);
  S.toastT = Math.max(0, S.toastT - dt);
  S.shake = Math.max(0, S.shake - dt * 14);
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 720 * dt; p.life -= dt; }
  S.particles = S.particles.filter((p) => p.life > 0);
  for (const r of S.ripples) { r.r += 46 * dt; r.life -= dt; }
  S.ripples = S.ripples.filter((r) => r.life > 0);
  if (S.overlay) return;

  if (S.phase === 'charging') {
    S.power += S.powerDir * dt * 0.85;
    if (S.power > 1) { S.power = 1; S.powerDir = -1; }
    if (S.power < 0.05 && S.powerDir < 0) { S.power = 0.05; S.powerDir = 1; }
  } else if (S.phase === 'casting') {
    S.castT += dt * 1.5;
    if (S.castT >= 1) landBobber();
  } else if (S.phase === 'waiting') {
    S.biteIn -= dt;
    if (S.biteIn < 1.1 && S.nibbles === 0) { S.nibbles = 1; ripple(S.bobber.x, S.bobber.y); }
    if (S.biteIn < 0.45 && S.nibbles === 1) { S.nibbles = 2; ripple(S.bobber.x + 14, S.bobber.y + 4); splash(S.bobber.x, S.bobber.y, 5); }
    if (S.biteIn <= 0) startBite();
  } else if (S.phase === 'bite') {
    S.biteWindow -= dt;
    if (S.biteWindow <= 0) { loseFish('Too slow — it spat the hook and slipped away.'); }
  } else if (S.phase === 'hooked') {
    updateFight(dt);
  }
}

function updateFight(dt) {
  const fight = S.fish.fight;
  S.runT -= dt;
  if (S.runT <= 0) {
    S.running = !S.running;
    S.runT = S.running ? 0.8 + rand() * 0.9 : 1.1 + rand() * 1.7;
    if (S.running) { splash(fishPos().x, WATER_Y + 24, 16); sfx.splash(); }
  }
  const reeling = S.holding;
  let tensionDelta = -0.34; // line relaxes when you give it room
  if (reeling) tensionDelta += 0.62 + fight * 0.14;
  if (S.running) tensionDelta += 0.55 * fight;
  S.tension = Math.max(0, Math.min(1.35, S.tension + tensionDelta * dt));
  if (reeling && S.tension < tensionLimit()) {
    S.distance -= reelRate() * dt * (S.running ? 0.25 : 1);
    S.reelClickT -= dt;
    if (S.reelClickT <= 0) { sfx.reel(); S.reelClickT = 0.09; }
  }
  if (S.running && !reeling) S.distance += 7 * fight * dt;
  S.distance = Math.max(0, S.distance);
  if (S.tension >= tensionLimit()) {
    S.strainT += dt;
    if (S.strainT > 0.55) return loseFish('The line snapped! Ease off when the fish runs.');
  } else S.strainT = Math.max(0, S.strainT - dt * 2);
  if (S.tension < 0.08) {
    S.slackT += dt;
    if (S.slackT > 1.6) return loseFish('Too much slack — the hook fell free.');
  } else S.slackT = 0;
  S.fishJump = Math.max(0, S.fishJump - dt * 1.4);
  if (rand() < dt * 0.5) { S.fishJump = 1; splash(fishPos().x, WATER_Y + 20, 12); }
  if (S.distance <= 0) landFish();
}

function fishPos() {
  const t = Math.max(0, Math.min(1, S.distance / 130));
  const x = 430 + t * (S.bobber ? S.bobber.x - 430 : 420);
  const jump = Math.sin(Math.min(1, S.fishJump) * Math.PI) * 92;
  const y = WATER_Y + 58 + Math.sin(S.time * 3.1) * 14 - jump;
  return { x, y, jump };
}

// ---------- scene painting ----------
function skyPalette() {
  const t = Math.max(0, Math.min(1, (S.hour - 6) / 12));
  const dawn = [255, 183, 120], noon = [135, 206, 235], dusk = [255, 140, 105];
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const top = t < 0.5 ? mix([58, 92, 140], [84, 160, 205], t * 2) : mix([84, 160, 205], [70, 70, 130], (t - 0.5) * 2);
  const glow = t < 0.5 ? mix(dawn, noon, t * 2) : mix(noon, dusk, (t - 0.5) * 2);
  return { top: `rgb(${top})`, glow: `rgb(${glow})`, sunT: t };
}

function drawScene() {
  const { top, glow, sunT } = skyPalette();
  const grad = g.createLinearGradient(0, 0, 0, WATER_Y);
  grad.addColorStop(0, top); grad.addColorStop(0.72, glow); grad.addColorStop(1, '#ffe3b3');
  g.fillStyle = grad; g.fillRect(0, 0, W, WATER_Y + 2);
  // Sun travelling its arc.
  const sunX = 180 + sunT * 920, sunY = 360 - Math.sin(sunT * Math.PI) * 250;
  const halo = g.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  halo.addColorStop(0, 'rgba(255,236,180,0.95)'); halo.addColorStop(1, 'rgba(255,236,180,0)');
  g.fillStyle = halo; g.fillRect(sunX - 160, sunY - 160, 320, 320);
  g.fillStyle = '#fff3c4';
  g.beginPath(); g.arc(sunX, sunY, 34, 0, Math.PI * 2); g.fill();
  drawClouds(); drawMountains(); drawLighthouse();
  drawWater(sunX);
  drawPierAndFisher();
  drawLineAndBobber();
  drawAmbientFish();
  if (S.phase === 'hooked' && S.fish) drawHookedFish();
  for (const r of S.ripples) {
    g.strokeStyle = `rgba(230,248,255,${0.55 * r.life})`; g.lineWidth = 2;
    g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * 0.32, 0, 0, Math.PI * 2); g.stroke();
  }
  g.fillStyle = 'rgba(235,250,255,0.9)';
  for (const p of S.particles) { g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); }
}

function drawClouds() {
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 6; i++) {
    const x = ((i * 260 + S.time * (4 + i)) % 1450) - 90;
    const y = 52 + (i % 3) * 44;
    for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-36, 8, 24], [12, -14, 24]]) {
      g.beginPath(); g.ellipse(x + dx, y + dy, r * 1.5, r * 0.55, 0, 0, Math.PI * 2); g.fill();
    }
  }
  g.strokeStyle = 'rgba(40,60,80,0.7)'; g.lineWidth = 2.4; g.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const x = 620 + i * 120 + Math.sin(S.time * 0.7 + i) * 18;
    const y = 96 + (i % 2) * 36 + Math.cos(S.time * 1.3 + i * 2) * 6;
    const flap = Math.sin(S.time * 6 + i * 1.7) * 7;
    g.beginPath();
    g.moveTo(x - 14, y + flap); g.quadraticCurveTo(x - 4, y - 6, x, y);
    g.quadraticCurveTo(x + 4, y - 6, x + 14, y + flap);
    g.stroke();
  }
}

function drawMountains() {
  const ridge = (base, amp, color, phase) => {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, WATER_Y);
    for (let x = 0; x <= W; x += 40) {
      g.lineTo(x, base - Math.abs(Math.sin(x * 0.004 + phase)) * amp - Math.sin(x * 0.011 + phase) * 18);
    }
    g.lineTo(W, WATER_Y); g.closePath(); g.fill();
  };
  ridge(WATER_Y - 40, 190, 'rgba(70,105,135,0.55)', 1.2);
  ridge(WATER_Y - 6, 120, 'rgba(44,84,96,0.8)', 4.0);
  // Pine silhouettes on the near ridge.
  g.fillStyle = 'rgba(26,58,54,0.9)';
  for (let i = 0; i < 26; i++) {
    const x = 470 + i * 32 + ((i * 53) % 17);
    const y = WATER_Y - 14 - Math.abs(Math.sin(x * 0.004 + 4)) * 96;
    const hgt = 26 + (i % 4) * 7;
    g.beginPath();
    g.moveTo(x, y - hgt); g.lineTo(x - 8, y); g.lineTo(x + 8, y); g.closePath(); g.fill();
  }
}

function drawLighthouse() {
  const x = 1152, base = WATER_Y + 4;
  g.fillStyle = '#3d5a66';
  g.beginPath(); g.ellipse(x + 26, base + 6, 86, 20, 0, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#e8e2d4' : '#c84b3f';
    const wTop = 30 - i * 3, wBot = 33 - i * 3, y = base - i * 34;
    g.beginPath();
    g.moveTo(x - wBot, y); g.lineTo(x + wBot, y);
    g.lineTo(x + wTop, y - 34); g.lineTo(x - wTop, y - 34);
    g.closePath(); g.fill();
  }
  g.fillStyle = '#2c3e46'; g.fillRect(x - 16, base - 158, 32, 22);
  g.fillStyle = '#ffe9a3'; g.fillRect(x - 10, base - 153, 20, 13);
  g.beginPath(); g.moveTo(x - 20, base - 158); g.lineTo(x, base - 180); g.lineTo(x + 20, base - 158); g.closePath();
  g.fillStyle = '#8c352c'; g.fill();
  if (S.hour > 16.8 || S.hour < 7) {
    const beam = g.createLinearGradient(x, base - 146, x - 340, base - 110);
    beam.addColorStop(0, 'rgba(255,233,163,0.5)'); beam.addColorStop(1, 'rgba(255,233,163,0)');
    g.fillStyle = beam;
    g.beginPath(); g.moveTo(x - 8, base - 150); g.lineTo(x - 350, base - 176); g.lineTo(x - 350, base - 92); g.closePath(); g.fill();
  }
}

function drawWater(sunX) {
  const grad = g.createLinearGradient(0, WATER_Y, 0, H);
  grad.addColorStop(0, '#2e7d9b'); grad.addColorStop(0.35, '#1d5f80'); grad.addColorStop(1, '#0d3a57');
  g.fillStyle = grad; g.fillRect(0, WATER_Y, W, H - WATER_Y);
  // Sun glitter path.
  for (let i = 0; i < 46; i++) {
    const y = WATER_Y + 8 + i * 6;
    const spread = 26 + i * 3.4;
    const x = sunX + Math.sin(i * 12.9898) * spread;
    g.fillStyle = `rgba(255,226,160,${0.5 - i * 0.009})`;
    g.fillRect(x - 14 - (i % 5) * 4, y, 28 + (i % 5) * 8, 2.4);
  }
  // Rolling wave strokes.
  g.lineWidth = 2.2; g.lineCap = 'round';
  for (let row = 0; row < 9; row++) {
    const y = WATER_Y + 22 + row * 30;
    g.strokeStyle = `rgba(190,230,245,${0.34 - row * 0.028})`;
    g.beginPath();
    for (let x = -20; x <= W + 20; x += 26) {
      const yy = y + Math.sin(x * 0.02 + S.time * 1.7 + row * 1.3) * 3.4;
      if (x === -20) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }
  // Kelp in the middle spot, rocks in the shallows.
  if (S.spot === 1) {
    g.strokeStyle = 'rgba(46,125,80,0.75)'; g.lineWidth = 7;
    for (let i = 0; i < 12; i++) {
      const x = 560 + i * 52;
      g.beginPath(); g.moveTo(x, H - 6);
      g.quadraticCurveTo(x + Math.sin(S.time * 1.2 + i) * 22, H - 90, x + Math.sin(S.time + i * 2) * 30, H - 150 - (i % 3) * 26);
      g.stroke();
    }
  }
  g.fillStyle = 'rgba(30,60,75,0.85)';
  for (const [x, y, r] of [[470, 668, 52], [1030, 690, 70], [760, 700, 44]]) {
    g.beginPath(); g.ellipse(x, y, r, r * 0.36, 0, 0, Math.PI * 2); g.fill();
  }
}

function drawAmbientFish() {
  const shadows = [
    { sp: SPECIES[1], x: 640, y: 560, len: 74, speed: 0.11, phase: 0 },
    { sp: SPECIES[4], x: 900, y: 618, len: 92, speed: -0.08, phase: 2.4 },
    { sp: SPECIES[0], x: 520, y: 640, len: 52, speed: 0.14, phase: 4.1 },
    { sp: SPECIES[7], x: 1040, y: 548, len: 118, speed: -0.06, phase: 1.2 },
  ];
  for (const f of shadows) {
    const x = f.x + Math.sin(S.time * f.speed * 6 + f.phase) * 130;
    const flip = Math.cos(S.time * f.speed * 6 + f.phase) * f.speed < 0;
    drawFish(g, x, f.y + Math.sin(S.time * 1.4 + f.phase) * 8, f.len, 0, f.sp,
      { shadow: true, flip, wiggle: S.time * 5 + f.phase });
  }
  // The approaching fish while waiting: shadow circles the bobber.
  if ((S.phase === 'waiting' || S.phase === 'bite') && S.bobber) {
    const a = S.time * 1.5;
    const near = S.phase === 'bite' ? 12 : 52 - S.nibbles * 16;
    drawFish(g, S.bobber.x + Math.cos(a) * near, S.bobber.y + 34 + Math.sin(a * 2) * 8,
      84, Math.sin(a) * 0.25, SPECIES[6], { shadow: true, flip: Math.sin(a) > 0, wiggle: S.time * 7 });
  }
}

function drawPierAndFisher() {
  // Pier deck and posts.
  g.fillStyle = '#6d4a2f';
  g.fillRect(0, WATER_Y + 26, 408, 16);
  g.fillStyle = '#7d5836';
  for (let x = 6; x < 408; x += 34) g.fillRect(x, WATER_Y + 26, 28, 5);
  g.fillStyle = '#54381f';
  for (const x of [36, 150, 264, 378]) g.fillRect(x, WATER_Y + 40, 16, 120);
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2;
  for (const x of [44, 158, 272, 386]) {
    g.beginPath(); g.ellipse(x, WATER_Y + 118, 26 + Math.sin(S.time * 2 + x) * 4, 6, 0, 0, Math.PI * 2); g.stroke();
  }
  // Bucket + tackle box + lantern.
  g.fillStyle = '#b8452f'; g.beginPath();
  g.moveTo(96, WATER_Y + 26); g.lineTo(104, WATER_Y - 8); g.lineTo(140, WATER_Y - 8); g.lineTo(148, WATER_Y + 26); g.closePath(); g.fill();
  g.fillStyle = '#d9d9d9'; g.fillRect(102, WATER_Y - 13, 40, 6);
  if (S.catches.length) drawFish(g, 122, WATER_Y - 16, 44, -0.5, S.catches[S.catches.length - 1].species, { wiggle: S.time * 9 });
  g.fillStyle = '#2f5d50'; g.fillRect(160, WATER_Y + 2, 52, 24);
  g.fillStyle = '#ffd696'; g.fillRect(180, WATER_Y + 10, 12, 8);
  g.strokeStyle = '#3a2c1c'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(52, WATER_Y + 26); g.lineTo(52, WATER_Y - 66); g.stroke();
  const lampGlow = g.createRadialGradient(52, WATER_Y - 76, 2, 52, WATER_Y - 76, 52);
  lampGlow.addColorStop(0, 'rgba(255,214,130,0.9)'); lampGlow.addColorStop(1, 'rgba(255,214,130,0)');
  g.fillStyle = lampGlow; g.fillRect(0, WATER_Y - 130, 110, 110);
  g.fillStyle = '#ffdf9e'; g.beginPath(); g.arc(52, WATER_Y - 76, 9, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3a2c1c'; g.strokeRect(43, WATER_Y - 88, 18, 24);

  // Fisher: boots, coat, hat, arms to the rod.
  const fx = 268, fy = WATER_Y + 26;
  const lean = S.phase === 'hooked' ? S.tension * 10 : S.phase === 'charging' ? -S.power * 8 : Math.sin(S.time * 1.2) * 1.6;
  g.save(); g.translate(fx, fy); g.rotate(lean * 0.004);
  g.fillStyle = '#31424e';
  g.fillRect(-16, -58, 13, 58); g.fillRect(4, -58, 13, 58);
  g.fillStyle = '#1d2a33'; g.fillRect(-20, -8, 20, 9); g.fillRect(2, -8, 22, 9);
  const coat = g.createLinearGradient(0, -140, 0, -50);
  coat.addColorStop(0, '#d97b3f'); coat.addColorStop(1, '#b45a28');
  g.fillStyle = coat;
  g.beginPath();
  g.moveTo(-24, -52); g.quadraticCurveTo(-30, -118, -12, -138);
  g.lineTo(18, -138); g.quadraticCurveTo(30, -110, 24, -52); g.closePath(); g.fill();
  g.fillStyle = '#8c4520'; g.fillRect(-24, -66, 48, 9);
  g.fillStyle = '#f2c49b';
  g.beginPath(); g.arc(4, -154, 17, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5d3b22';
  g.beginPath(); g.ellipse(4, -166, 30, 7, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(4, -168, 16, Math.PI, 0); g.fill();
  g.fillStyle = '#31424e';
  g.beginPath(); g.arc(13, -152, 2.4, 0, Math.PI * 2); g.fill();
  // Arms reaching to the rod grip.
  g.strokeStyle = '#c96a33'; g.lineWidth = 13; g.lineCap = 'round';
  g.beginPath(); g.moveTo(14, -126); g.lineTo(52, -104); g.stroke();
  g.beginPath(); g.moveTo(10, -112); g.lineTo(38, -88); g.stroke();
  g.fillStyle = '#f2c49b';
  g.beginPath(); g.arc(52, -104, 7, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(38, -88, 7, 0, Math.PI * 2); g.fill();
  g.restore();
  // Rod: a bending taper from hands to tip.
  const tip = rodTip();
  g.strokeStyle = '#4a3220'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(fx + 30, fy - 82);
  g.quadraticCurveTo(fx + 74, fy - 150, tip.x, tip.y);
  g.stroke();
  g.strokeStyle = '#7d5836'; g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(fx + 52, fy - 112); g.quadraticCurveTo(fx + 82, fy - 156, tip.x, tip.y); g.stroke();
  g.fillStyle = '#c9a227';
  g.beginPath(); g.arc(fx + 44, fy - 96, 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8c6d14';
  g.beginPath(); g.arc(fx + 44, fy - 96, 3.4, 0, Math.PI * 2); g.fill();
}

function lineTarget() {
  if (S.phase === 'casting') {
    const t = S.castT;
    return {
      x: S.castFrom.x + (S.castTo.x - S.castFrom.x) * t,
      y: S.castFrom.y + (S.castTo.y - S.castFrom.y) * t - Math.sin(t * Math.PI) * 190,
    };
  }
  if (S.phase === 'hooked' && S.fish) { const p = fishPos(); return { x: p.x + 30, y: p.y - 6 }; }
  if (S.bobber) return { x: S.bobber.x, y: S.bobber.y - 8 + Math.sin(S.time * 2.4) * 3 - (S.phase === 'bite' ? 12 : 0) };
  return { x: rodTip().x + 6, y: rodTip().y + 54 + Math.sin(S.time * 1.8) * 5 };
}

function drawLineAndBobber() {
  const tip = rodTip(), end = lineTarget();
  const sag = S.phase === 'hooked' ? 6 + (1 - Math.min(1, S.tension)) * 40 : 46;
  g.strokeStyle = S.phase === 'hooked' && S.tension > 0.8 ? 'rgba(255,120,90,0.95)' : 'rgba(240,248,250,0.85)';
  g.lineWidth = S.phase === 'hooked' ? 2.2 : 1.6;
  g.beginPath();
  g.moveTo(tip.x, tip.y);
  g.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag, end.x, end.y);
  g.stroke();
  if (S.phase === 'ready' || S.phase === 'charging' || S.phase === 'casting') {
    drawBobber(end.x, end.y + 8, 0.8);
  } else if (S.bobber && S.phase !== 'hooked') {
    const dip = S.phase === 'bite' ? 12 + Math.sin(S.time * 26) * 4 : Math.sin(S.time * 2.4) * 3;
    drawBobber(S.bobber.x, S.bobber.y + dip, 1);
    if (S.phase === 'bite') {
      g.fillStyle = '#ffdf5c';
      g.strokeStyle = '#8c5a00'; g.lineWidth = 5;
      g.font = '900 64px Georgia, serif'; g.textAlign = 'center';
      const bounce = Math.abs(Math.sin(S.time * 9)) * 12;
      g.strokeText('!', S.bobber.x, S.bobber.y - 44 - bounce);
      g.fillText('!', S.bobber.x, S.bobber.y - 44 - bounce);
    }
  }
}

function drawBobber(x, y, scale) {
  g.save(); g.translate(x, y); g.scale(scale, scale);
  g.fillStyle = '#f4f1e6';
  g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d64541';
  g.beginPath(); g.arc(0, 0, 11, Math.PI, 0); g.fill();
  g.fillRect(-2, -22, 4, 13);
  g.fillStyle = '#ffd65c'; g.beginPath(); g.arc(0, -24, 4.5, 0, Math.PI * 2); g.fill();
  g.restore();
}

function drawHookedFish() {
  const p = fishPos();
  const len = 92 + Math.min(150, S.fishKg * 9);
  const angle = p.jump > 4 ? -0.55 + (1 - S.fishJump) * 0.9 : Math.sin(S.time * 4) * 0.16;
  if (p.jump <= 4) {
    g.strokeStyle = 'rgba(230,248,255,0.7)'; g.lineWidth = 2.4;
    g.beginPath(); g.ellipse(p.x, WATER_Y + 30, len * 0.55, 13, 0, 0, Math.PI * 2); g.stroke();
  }
  drawFish(g, p.x, p.y, len, angle, S.fish, { flip: true, wiggle: S.time * 11 });
  // Name tag so the fight reads at a glance.
  const label = `${S.fish.name} · ${S.fishKg.toFixed(2)} kg`;
  g.font = '700 19px Georgia, serif';
  const w = g.measureText(label).width + 26;
  panel(p.x - w / 2, p.y - len * 0.42 - 46, w, 34, 17, 'rgba(10,34,48,0.82)');
  g.fillStyle = RARITY[S.fish.rarity].color; g.textAlign = 'center';
  g.fillText(label, p.x, p.y - len * 0.42 - 23);
}

// ---------- HUD ----------
function panel(x, y, w, h, r, fill) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill; g.fill();
  g.strokeStyle = 'rgba(255,214,150,0.45)'; g.lineWidth = 1.6; g.stroke();
}
function button(x, y, w, h, label, action, active = false) {
  buttons.push({ x, y, w, h, action });
  panel(x, y, w, h, 12, active ? 'rgba(180,102,40,0.92)' : 'rgba(10,34,48,0.78)');
  g.fillStyle = '#fff4dd'; g.font = '700 17px Georgia, serif'; g.textAlign = 'center';
  g.fillText(label, x + w / 2, y + h / 2 + 6);
}

function drawHUD() {
  buttons.length = 0;
  // Top-left day ledger strip.
  panel(18, 16, 520, 64, 16, 'rgba(9,32,46,0.82)');
  g.textAlign = 'left';
  g.fillStyle = '#ffd696'; g.font = '900 25px Georgia, serif';
  g.fillText('Dawnwater Ledger', 38, 46);
  g.fillStyle = '#cfe6ef'; g.font = '16px Georgia, serif';
  g.fillText(`Day ${S.day} · ${clockText()} · ${S.hour < 8 || S.hour > 16.5 ? 'feeding frenzy!' : 'quiet water'}`, 38, 68);
  // Top-right purse and catch count.
  panel(842, 16, 420, 64, 16, 'rgba(9,32,46,0.82)');
  g.fillStyle = '#ffdf8a'; g.font = '900 27px Georgia, serif'; g.textAlign = 'right';
  g.fillText(`◉ ${S.coins} coins`, 1236, 48);
  g.fillStyle = '#cfe6ef'; g.font = '16px Georgia, serif';
  g.fillText(`caught ${S.catches.length} · ${S.totalKg.toFixed(1)} kg · best ${S.bestKg.toFixed(2)} kg`, 1236, 70);
  // Spot picker.
  SPOTS.forEach((spot, i) => {
    button(18 + i * 196, 92, 184, 52, `${i + 1} · ${spot.name}`, () => pickSpot(i), S.spot === i);
  });
  g.fillStyle = 'rgba(9,32,46,0.75)';
  panel(18, 150, 572, 30, 10, 'rgba(9,32,46,0.68)');
  g.fillStyle = '#e8f4f8'; g.font = 'italic 16px Georgia, serif'; g.textAlign = 'left';
  g.fillText(SPOTS[S.spot].note, 34, 171);
  button(1092, 92, 170, 52, '📖 Log & Shop (L)', () => { S.overlay = S.overlay ? null : 'log'; });

  drawPhasePrompt();
  if (S.bannerT > 0 && S.banner) {
    g.font = '900 30px Georgia, serif';
    const w = Math.min(1060, g.measureText(S.banner).width + 56);
    panel(W / 2 - w / 2, 196, w, 52, 26, 'rgba(120,52,20,0.88)');
    g.fillStyle = '#fff1d6'; g.textAlign = 'center';
    g.fillText(S.banner, W / 2, 231);
  }
  if (S.toastT > 0) {
    g.font = '700 19px Georgia, serif';
    const w = g.measureText(S.toast).width + 44;
    panel(W / 2 - w / 2, H - 62, w, 42, 21, 'rgba(9,32,46,0.88)');
    g.fillStyle = '#ffe9b8'; g.textAlign = 'center';
    g.fillText(S.toast, W / 2, H - 35);
  }
}

function drawPhasePrompt() {
  const cx = W / 2;
  if (S.phase === 'ready') {
    panel(cx - 330, H - 118, 660, 54, 27, 'rgba(9,32,46,0.8)');
    g.fillStyle = '#fff4dd'; g.font = '700 22px Georgia, serif'; g.textAlign = 'center';
    g.fillText('Hold SPACE or mouse to charge your cast…', cx, H - 84);
  } else if (S.phase === 'charging') {
    panel(cx - 280, H - 128, 560, 76, 18, 'rgba(9,32,46,0.85)');
    g.fillStyle = '#fff4dd'; g.font = '700 19px Georgia, serif'; g.textAlign = 'center';
    g.fillText('CAST POWER — release to throw!', cx, H - 100);
    const bx = cx - 240, bw = 480;
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.roundRect(bx, H - 88, bw, 22, 11); g.fill();
    const grad = g.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#7fd08c'); grad.addColorStop(0.65, '#ffcf5c'); grad.addColorStop(1, '#ff7a59');
    g.fillStyle = grad; g.beginPath(); g.roundRect(bx, H - 88, bw * S.power, 22, 11); g.fill();
    g.fillStyle = '#0d2c3e'; g.font = '900 15px Georgia, serif';
    g.fillText(`${Math.round(S.power * 100)}%`, cx, H - 72);
  } else if (S.phase === 'waiting') {
    panel(cx - 300, H - 112, 600, 48, 24, 'rgba(9,32,46,0.72)');
    g.fillStyle = '#dff2fa'; g.font = 'italic 700 21px Georgia, serif'; g.textAlign = 'center';
    g.fillText(S.nibbles ? 'Something is tasting the lure…' : 'Watch the bobber. Patience…', cx, H - 81);
  } else if (S.phase === 'bite') {
    panel(cx - 240, H - 122, 480, 62, 31, 'rgba(180,60,30,0.92)');
    g.fillStyle = '#fff7e0'; g.font = '900 30px Georgia, serif'; g.textAlign = 'center';
    g.fillText('BITE! TAP SPACE / CLICK!', cx, H - 82);
  } else if (S.phase === 'hooked') {
    drawFightMeter();
  } else if (S.phase === 'caught' && S.caughtCard) {
    drawCaughtCard();
  } else if (S.phase === 'escaped') {
    panel(cx - 300, H - 118, 600, 54, 27, 'rgba(9,32,46,0.85)');
    g.fillStyle = '#fff4dd'; g.font = '700 21px Georgia, serif'; g.textAlign = 'center';
    g.fillText('Press SPACE to cast again', cx, H - 84);
  }
}

function drawFightMeter() {
  const x = 340, y = H - 132, w = 600;
  panel(x - 18, y - 44, w + 36, 112, 18, 'rgba(9,32,46,0.88)');
  g.fillStyle = S.running ? '#ff9d7a' : '#bfe8c8';
  g.font = '900 21px Georgia, serif'; g.textAlign = 'center';
  g.fillText(S.running ? 'IT RUNS! Ease off — let the line breathe!' : 'HOLD to reel it in!', W / 2, y - 16);
  // Tension bar with safe zone.
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath(); g.roundRect(x, y, w, 24, 12); g.fill();
  const safeW = w * (0.78 / 1.35);
  g.fillStyle = 'rgba(127,208,140,0.5)';
  g.beginPath(); g.roundRect(x + w * (0.14 / 1.35), y, safeW, 24, 12); g.fill();
  const t = Math.min(1, S.tension / 1.35);
  g.fillStyle = S.tension > 0.85 ? '#ff5a3c' : S.tension > 0.6 ? '#ffcf5c' : '#7fd08c';
  g.beginPath(); g.roundRect(x, y, w * t, 24, 12); g.fill();
  g.fillStyle = '#0d2c3e'; g.font = '900 14px Georgia, serif';
  g.fillText('LINE TENSION', W / 2, y + 17);
  // Distance bar.
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath(); g.roundRect(x, y + 34, w, 16, 8); g.fill();
  const d = 1 - Math.min(1, S.distance / 130);
  g.fillStyle = '#6db3f2';
  g.beginPath(); g.roundRect(x, y + 34, w * d, 16, 8); g.fill();
  g.fillStyle = '#eaf6fb'; g.font = '700 14px Georgia, serif';
  g.fillText(`${S.distance.toFixed(0)} m to the pier`, W / 2, y + 47);
}

function drawCaughtCard() {
  const c = S.caughtCard;
  const x = W / 2 - 330, y = 150, w = 660, h = 330;
  panel(x, y, w, h, 22, 'rgba(250,243,222,0.97)');
  g.strokeStyle = RARITY[c.species.rarity].color; g.lineWidth = 5;
  g.beginPath(); g.roundRect(x + 8, y + 8, w - 16, h - 16, 18); g.stroke();
  g.fillStyle = '#8c5a2b'; g.font = '900 19px Georgia, serif'; g.textAlign = 'center';
  g.fillText(`✦ CATCH #${S.catches.length} OF THE DAY ✦`, W / 2, y + 44);
  drawFish(g, W / 2, y + 138, 360, -0.06, c.species, { wiggle: S.time * 6 });
  g.fillStyle = '#20313c'; g.font = '900 40px Georgia, serif';
  g.fillText(c.species.name, W / 2, y + 238);
  g.font = '700 23px Georgia, serif';
  g.fillStyle = RARITY[c.species.rarity].color === '#b8d4de' ? '#5d7d8c' : RARITY[c.species.rarity].color;
  g.fillText(`${RARITY[c.species.rarity].label} · ${c.kg.toFixed(2)} kg · ${SPOTS[c.spot].name}`, W / 2, y + 272);
  g.fillStyle = '#8c6d14'; g.font = '900 27px Georgia, serif';
  g.fillText(`+ ${c.value} coins   ·   day total ${S.totalKg.toFixed(1)} kg`, W / 2, y + 308);
  panel(W / 2 - 250, H - 112, 500, 48, 24, 'rgba(9,32,46,0.88)');
  g.fillStyle = '#fff4dd'; g.font = '700 21px Georgia, serif';
  g.fillText('SPACE / click — cast again · L — log & shop', W / 2, H - 81);
}

function drawLogShop() {
  g.fillStyle = 'rgba(6,24,36,0.72)'; g.fillRect(0, 0, W, H);
  const x = 110, y = 66, w = 1060, h = 588;
  panel(x, y, w, h, 24, 'rgba(250,243,222,0.98)');
  g.fillStyle = '#20313c'; g.textAlign = 'left';
  g.font = '900 36px Georgia, serif';
  g.fillText(`Catch Log — Day ${S.day}`, x + 42, y + 58);
  g.font = 'italic 19px Georgia, serif'; g.fillStyle = '#6b5136';
  g.fillText('What the day was worth, written in ink and salt.', x + 42, y + 88);
  g.textAlign = 'right'; g.font = '900 27px Georgia, serif'; g.fillStyle = '#8c6d14';
  g.fillText(`◉ ${S.coins} coins`, x + w - 42, y + 58);
  g.font = '700 18px Georgia, serif'; g.fillStyle = '#20313c';
  const dayValue = S.catches.reduce((a, c) => a + c.value, 0);
  g.fillText(`${S.catches.length} fish · ${S.totalKg.toFixed(1)} kg · worth ${dayValue} coins`, x + w - 42, y + 88);

  // Log rows (latest eight), each with its little painted fish.
  const rows = S.catches.slice(-8).reverse();
  if (!rows.length) {
    g.textAlign = 'left'; g.font = 'italic 21px Georgia, serif'; g.fillStyle = '#6b5136';
    g.fillText('No fish yet. The cove is generous at dawn — cast!', x + 42, y + 150);
  }
  rows.forEach((c, i) => {
    const ry = y + 122 + i * 47;
    if (i % 2 === 0) { g.fillStyle = 'rgba(140,100,50,0.10)'; g.fillRect(x + 30, ry - 28, 590, 44); }
    drawFish(g, x + 86, ry - 6, 74, 0, c.species, { wiggle: i * 1.7 });
    g.textAlign = 'left'; g.fillStyle = '#20313c'; g.font = '700 20px Georgia, serif';
    g.fillText(c.species.name, x + 140, ry - 4);
    g.font = '15px Georgia, serif'; g.fillStyle = '#6b5136';
    g.fillText(`${RARITY[c.species.rarity].label} · ${SPOTS[c.spot].name}`, x + 140, ry + 14);
    g.textAlign = 'right'; g.font = '700 20px Georgia, serif'; g.fillStyle = '#20313c';
    g.fillText(`${c.kg.toFixed(2)} kg`, x + 520, ry);
    g.fillStyle = '#8c6d14';
    g.fillText(`+${c.value} ◉`, x + 606, ry);
  });
  // Species checklist dots.
  g.textAlign = 'left'; g.fillStyle = '#20313c'; g.font = '900 18px Georgia, serif';
  g.fillText(`Species found ${new Set(S.catches.map((c) => c.species.id)).size} / ${SPECIES.length}`, x + 42, y + h - 30);
  SPECIES.forEach((sp, i) => {
    const found = S.catches.some((c) => c.species.id === sp.id);
    g.fillStyle = found ? RARITY[sp.rarity].color : 'rgba(90,80,60,0.28)';
    g.beginPath(); g.arc(x + 250 + i * 30, y + h - 36, 10, 0, Math.PI * 2); g.fill();
  });

  // Shop column.
  const sx = x + 660;
  g.strokeStyle = 'rgba(140,100,50,0.4)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(sx - 24, y + 112); g.lineTo(sx - 24, y + h - 56); g.stroke();
  g.fillStyle = '#20313c'; g.font = '900 27px Georgia, serif'; g.textAlign = 'left';
  g.fillText('Tackle Shop', sx, y + 140);
  UPGRADES.forEach((u, i) => {
    const uy = y + 162 + i * 118;
    panel(sx, uy, 356, 102, 16, 'rgba(255,252,242,0.95)');
    g.fillStyle = '#20313c'; g.font = '900 21px Georgia, serif'; g.textAlign = 'left';
    g.fillText(u.name, sx + 18, uy + 32);
    g.font = '16px Georgia, serif'; g.fillStyle = '#6b5136';
    g.fillText(u.desc, sx + 18, uy + 56);
    for (let pip = 0; pip < 3; pip++) {
      g.fillStyle = pip < S.gear[u.id] ? '#e0a83c' : 'rgba(90,80,60,0.25)';
      g.beginPath(); g.arc(sx + 26 + pip * 24, uy + 80, 8, 0, Math.PI * 2); g.fill();
    }
    const lvl = S.gear[u.id];
    const label = lvl >= 3 ? 'MAX' : `Buy · ${u.costs[lvl]} ◉`;
    buttons.push({ x: sx + 218, y: uy + 52, w: 122, h: 38, action: () => buyUpgrade(u) });
    panel(sx + 218, uy + 52, 122, 38, 19, lvl >= 3 ? 'rgba(120,120,120,0.8)' : S.coins >= u.costs[lvl] ? 'rgba(46,125,80,0.95)' : 'rgba(150,90,60,0.9)');
    g.fillStyle = '#fff'; g.font = '900 16px Georgia, serif'; g.textAlign = 'center';
    g.fillText(label, sx + 279, uy + 77);
  });
  button(x + w - 252, y + h - 62, 210, 44, S.phase === 'dayover' ? 'New dawn (Enter)' : 'Back to water (L)',
    () => { if (S.phase === 'dayover') newDay(); else S.overlay = null; });
}

function pickSpot(i) {
  if (S.phase !== 'ready' && S.phase !== 'escaped' && S.phase !== 'caught') {
    return toast('Finish this cast before moving spots.');
  }
  S.spot = i; S.phase = 'ready'; S.bobber = null; S.caughtCard = null;
  toast(`${SPOTS[i].name} — ${SPOTS[i].note}`);
  sfx.plop();
}

function render() {
  g.save();
  if (S.shake > 0) g.translate((rand() - 0.5) * S.shake, (rand() - 0.5) * S.shake);
  drawScene();
  g.restore();
  drawHUD();
  if (S.overlay === 'log') drawLogShop();
}

// ---------- input ----------
function press() {
  if (S.overlay) return;
  if (S.phase === 'ready') startCharge();
  else if (S.phase === 'bite') hookFish();
  else if (S.phase === 'caught' || S.phase === 'escaped') { backToReady(); }
  else if (S.phase === 'dayover') newDay();
}
function release() {
  if (S.phase === 'charging') releaseCast();
}
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    S.holding = true;
    if (S.overlay && S.phase === 'dayover' && k === 'enter') newDay();
    else press();
  } else if (k === 'l' || k === 'tab') { e.preventDefault(); S.overlay = S.overlay ? null : 'log'; }
  else if (k === 'm') { setMuted(!isMuted()); toast(isMuted() ? 'Sound off.' : 'Sound on.'); }
  else if (k >= '1' && k <= '3') pickSpot(Number(k) - 1);
  else if (k === 'escape') S.overlay = null;
});
addEventListener('keyup', (e) => {
  if (e.key === ' ' || e.key === 'Enter') { S.holding = false; release(); }
});
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('pointerdown', (e) => {
  const p = canvasPos(e);
  const hit = [...buttons].reverse().find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (hit) { hit.action(); return; }
  S.holding = true;
  press();
});
addEventListener('pointerup', () => { S.holding = false; release(); });

// ---------- deterministic screenshot scenes ----------
function seedCatch(id, kg, spot) {
  const species = SPECIES.find((s) => s.id === id);
  const value = fishValue(species, kg);
  S.catches.push({ species, kg, value, spot, hour: S.hour });
  S.totalKg += kg; S.bestKg = Math.max(S.bestKg, kg); S.coins += value;
  return S.catches[S.catches.length - 1];
}
function setupShot(name) {
  S.hour = 7.1; S.spot = 1; S.coins = 126;
  seedCatch('perch', 0.84, 0); seedCatch('bream', 1.62, 0); seedCatch('mackerel', 1.05, 1);
  if (name === 'cast') {
    S.phase = 'waiting'; S.bobber = { x: 880, y: WATER_Y + 74 }; S.nibbles = 2; S.biteIn = 0.4;
    say('Kelp Beds at dawn — something circles the lure…', 99);
  } else if (name === 'reel') {
    S.phase = 'hooked'; S.bobber = { x: 920, y: WATER_Y + 70 };
    S.fish = SPECIES.find((s) => s.id === 'bass'); S.fishKg = 3.42; S.fishValue = fishValue(S.fish, 3.42);
    S.distance = 46; S.tension = 0.68; S.running = true; S.fishJump = 0.72; S.holding = false;
  } else if (name === 'catch') {
    S.hour = 9.4; S.spot = 2;
    const c = seedCatch('marlin', 14.6, 2);
    seedCatch('snapper', 2.3, 1);
    S.caughtCard = c; S.phase = 'caught';
  } else if (name === 'log') {
    S.hour = 17.6; S.spot = 2; S.gear = { rod: 2, line: 1, lure: 2 }; S.coins = 342;
    seedCatch('snapper', 2.3, 1); seedCatch('bass', 3.42, 1);
    seedCatch('tuna', 7.8, 2); seedCatch('koi', 1.9, 0); seedCatch('eel', 2.6, 2);
    S.phase = 'ready'; S.overlay = 'log';
  }
  S.time = 4.2;
}
window.__dawnwater = S; // state handle for automated playtests
const shot = params.get('shot');
if (shot) setupShot(shot);
else say('First light. Hold SPACE to charge your first cast.', 4);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  else { S.time += dt * 0.25; }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
