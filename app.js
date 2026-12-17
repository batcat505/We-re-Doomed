const TARGET_MS = new Date(2026, 11, 18, 0, 0, 0).getTime();

const SAVE_BEST = "were_doomed_best";
const SAVE_BOARD = "were_doomed_board";
const SAVE_NAME = "were_doomed_name";

const DOOM_QUOTES = [
  "\"Doom does not care for your excuses.\"",
  "\"There is only Doom.\"",
  "\"Fools! Doom commands all.\"",
  "\"Doom will prevail—as Doom always does!\"",
  "\"Kneel before Doom!\"",
  "\"Doom is not a man. Doom is a force of nature.\"",
  "\"None stand against Doom and live to boast of it.\"",
  "\"You are beneath Doom's notice—until you are not.\"",
  "\"Doom sees every error before it is made.\"",
  "\"All roads end at the feet of Doom.\"",
  "\"Doom requires no audience to be absolute.\"",
  "\"Your defiance amuses Doom. Briefly.\"",
  "\"Doom does not beg. Doom takes.\"",
  "\"Even gods must answer to Doom.\"",
  "\"Doom bends fate itself to iron will.\"",
  "\"Mercy is a weakness Doom discarded long ago.\"",
  "\"Doom's plans span further than your short breath.\"",
  "\"To oppose Doom is to choose ruin.\"",
  "\"Doom leaves no loose ends.\"",
  "\"Power belongs to the one who claims it—and that is Doom.\"",
  "\"Doom is inevitability wearing iron.\"",
  "\"Speak your last words; Doom has already moved on.\"",
  "\"Doom does not share the throne.\"",
  "\"The cosmos trembles when Doom decides.\"",
  "\"Doom turns certainty into ash.\"",
  "\"No shield holds forever against Doom.\"",
  "\"Doom is the answer to every question you dare ask.\"",
  "\"Your clock ticks louder with every second—Doom's does not.\"",
  "\"Doom conquers in silence or in thunder.\"",
  "\"Bow, or be broken by Doom.\"",
  "\"Doom has outlived empires of stone and starlight.\"",
  "\"Doom is absolute.\""
];

const clockEl = document.getElementById("clock");
const quoteEl = document.getElementById("doomQuote");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const comboEl = document.getElementById("combo");
const waveEl = document.getElementById("wave");
const hullEl = document.getElementById("hull");
const shieldEl = document.getElementById("shield");
const dashEl = document.getElementById("dash");

const startScreen = document.getElementById("startScreen");
const pauseScreen = document.getElementById("pauseScreen");
const endScreen = document.getElementById("endScreen");
const endScoreEl = document.getElementById("endScore");
const playBtn = document.getElementById("playBtn");
const resumeBtn = document.getElementById("resumeBtn");
const retryBtn = document.getElementById("retryBtn");

const playerNameEl = document.getElementById("playerName");
const leaderboardEl = document.getElementById("leaderboard");

function loadImage(src) {
  const img = new Image();
  img.loaded = false;
  img.onload = () => {
    img.loaded = true;
  };
  img.src = src;
  return img;
}

const images = {
  ship: loadImage("assets/player-ship.png"),
  shard: loadImage("assets/hazard-shard.png"),
  debris: loadImage("assets/hazard-debris.png")
};

let muted = false;
let paused = false;
let audio;
const pressed = {};
let quoteIndex = Math.floor(Math.random() * DOOM_QUOTES.length);

let bestScore = Number(localStorage.getItem(SAVE_BEST) || 0);
let board = JSON.parse(localStorage.getItem(SAVE_BOARD) || "[]");
bestEl.textContent = bestScore;

playerNameEl.value = localStorage.getItem(SAVE_NAME) || "PLAYER 1";
playerNameEl.addEventListener("input", () => {
  localStorage.setItem(SAVE_NAME, playerNameEl.value.trim() || "PLAYER 1");
});

let ship, hazards, pickups, sparks, popups, shockwaves;
let score, scoreCarry, combo, comboTimer, wave, waveNotice;
let hull = 100;
let shieldTime, dashActiveTime, dashCooldown, hurtTime, shakeTime, flashTime;
let spawnGap, pickupGap, playing, dead, savedRun, prevTime, frameId;

const stars = Array.from({ length: 75 }, () => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  r: 0.9 + Math.random() * 1.8,
  speed: 28 + Math.random() * 68,
  alpha: 0.25 + Math.random() * 0.7
}));

function renderHull() {
  const safeHull = Math.max(0, Math.min(100, Number(hull) || 0));
  hull = safeHull;
  hullEl.textContent = `${safeHull}%`;
}

function showQuote() {
  if (!quoteEl) return;
  quoteEl.textContent = DOOM_QUOTES[quoteIndex];
}

function nextQuote() {
  quoteIndex = (quoteIndex + 1) % DOOM_QUOTES.length;
  showQuote();
}

function beep(freq, time, kind = "sine", vol = 0.06) {
  if (muted) return;
  try {
    if (!audio) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      audio = new AudioContextClass();
    }
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = kind;
    osc.frequency.value = freq;
    gain.gain.value = vol;
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + time);
  } catch (err) {}
}

function tickClock() {
  if (!clockEl) return;

  const target = BigInt(TARGET_MS);
  const now = BigInt(Date.now());
  const left = target > now ? target - now : 0n;

  if (left === 0n) {
    clockEl.textContent = "DOOM HAS ARRIVED";
    return;
  }

  const secs = left / 1000n;
  const d = secs / 86400n;
  const h = (secs % 86400n) / 3600n;
  const m = (secs % 3600n) / 60n;
  const s = secs % 60n;

  const pad = (n) => String(n).padStart(2, "0");
  clockEl.textContent = `${pad(d)}d ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
}

function drawBoard() {
  leaderboardEl.innerHTML = "";
  if (!board.length) {
    const item = document.createElement("li");
    item.textContent = "No scores yet.";
    leaderboardEl.appendChild(item);
    return;
  }

  for (const row of board) {
    const item = document.createElement("li");
    const who = document.createElement("span");
    who.textContent = `${row.name} (W${row.wave})`;
    const pts = document.createElement("strong");
    pts.textContent = row.score;
    item.appendChild(who);
    item.appendChild(pts);
    leaderboardEl.appendChild(item);
  }
}

function addScore(finalScore, finalWave) {
  if (savedRun || finalScore <= 0) return;
  savedRun = true;
  const name = (playerNameEl.value || "").trim().slice(0, 16) || "PLAYER 1";
  board.push({ name, score: finalScore, wave: finalWave });
  board.sort((a, b) => b.score - a.score);
  board = board.slice(0, 10);
  localStorage.setItem(SAVE_BOARD, JSON.stringify(board));
  drawBoard();
}

function bumpCombo(amount = 0.25) {
  combo = Math.min(5, Number((combo + amount).toFixed(2)));
  comboTimer = 3.2;
}

function burst(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 55 + Math.random() * 165;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35,
      maxLife: 0.35,
      color
    });
  }
}

function floatText(x, y, text, color = "#f8fafc") {
  popups.push({
    x,
    y,
    vy: -40,
    text,
    color,
    life: 0.75,
    maxLife: 0.75
  });
}

function getMoveDir() {
  let dx = 0;
  let dy = 0;
  if (pressed.w || pressed.arrowup) dy -= 1;
  if (pressed.s || pressed.arrowdown) dy += 1;
  if (pressed.a || pressed.arrowleft) dx -= 1;
  if (pressed.d || pressed.arrowright) dx += 1;

  if (dx && dy) {
    dx *= Math.SQRT1_2;
    dy *= Math.SQRT1_2;
  }
  return { dx, dy };
}

function tryDash() {
  if (!playing || paused || dead) return;
  if (dashCooldown > 0 || dashActiveTime > 0) return;

  const { dx, dy } = getMoveDir();
  ship.dashX = dx || 0;
  ship.dashY = dy || -1;
  dashActiveTime = 0.16;
  dashCooldown = 1.65;
  hurtTime = Math.max(hurtTime, 0.22);
  burst(ship.x, ship.y, "#38bdf8", 10);
  beep(840, 0.07, "triangle", 0.05);
}

function triggerEmp() {
  shockwaves.push({
    x: ship.x,
    y: ship.y,
    r: 18,
    maxR: 260,
    life: 0.35,
    maxLife: 0.35
  });

  let cleared = 0;
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    if (Math.hypot(h.x - ship.x, h.y - ship.y) <= 260) {
      burst(h.x, h.y, "#38bdf8", 8);
      hazards.splice(i, 1);
      cleared += 1;
    }
  }

  const bonus = Math.round((150 + cleared * 50) * combo);
  score += bonus;
  bumpCombo(0.5);
  shakeTime = 0.16;
  floatText(ship.x, ship.y - 16, `EMP +${bonus}`, "#38bdf8");
  beep(320, 0.18, "sawtooth", 0.07);
}

function setPaused(nextPaused) {
  if (!playing || dead) return;
  paused = nextPaused;
  pauseScreen.classList.toggle("hidden", !paused);
  if (!paused) {
    prevTime = performance.now();
  }
}

function spawnHazard() {
  const roll = Math.random();
  let type = "shard";
  if (roll > 0.72) type = "seeker";
  else if (roll > 0.42) type = "heavy";

  const speedScale = 1 + (wave - 1) * 0.08;
  hazards.push({
    type,
    x: 24 + Math.random() * (canvas.width - 48),
    y: -24,
    r: type === "heavy" ? 22 : type === "seeker" ? 14 : 13,
    vy: (type === "shard" ? 245 : type === "seeker" ? 165 : 125) * speedScale,
    dmg: type === "heavy" ? 35 : type === "seeker" ? 25 : 20,
    color: type === "heavy" ? "#ef4444" : type === "seeker" ? "#22c55e" : "#fb923c",
    grazed: false
  });
}

function spawnPickup() {
  const roll = Math.random();
  let kind = "repair";
  if (roll < 0.38) kind = "shield";
  else if (roll < 0.72) kind = "emp";

  pickups.push({
    x: 24 + Math.random() * (canvas.width - 48),
    y: -14,
    r: 11,
    vy: 135,
    kind
  });
}

function hitShip(dmg, x, y) {
  if (hurtTime > 0) return;
  hull = Math.max(0, (Number(hull) || 0) - dmg);
  renderHull();
  combo = 1;
  comboTimer = 0;
  hurtTime = 0.75;
  shakeTime = 0.2;
  flashTime = 0.14;
  burst(x, y, "#ef4444", 14);
  floatText(x, y - 8, `-${dmg} HULL`, "#f87171");
  beep(140, 0.16, "sawtooth", 0.08);

  if (hull <= 0) {
    dead = true;
    paused = false;
    pauseScreen.classList.add("hidden");
    addScore(score, wave);
    beep(95, 0.35, "sawtooth", 0.09);
    endScoreEl.textContent = `Score: ${score} • Best: ${bestScore}`;
    endScreen.classList.remove("hidden");
  }
}

function resetGame(active) {
  ship = { x: canvas.width / 2, y: canvas.height - 56, r: 22, speed: 335, dashX: 0, dashY: -1 };
  hazards = [];
  pickups = [];
  sparks = [];
  popups = [];
  shockwaves = [];
  score = 0;
  scoreCarry = 0;
  combo = 1;
  comboTimer = 0;
  wave = 1;
  waveNotice = active ? 1.3 : 0;
  hull = 100;
  shieldTime = 0;
  dashActiveTime = 0;
  dashCooldown = 0;
  hurtTime = 0;
  shakeTime = 0;
  flashTime = 0;
  spawnGap = 0.4;
  pickupGap = 6.0;
  playing = active;
  paused = false;
  dead = false;
  savedRun = false;
  prevTime = performance.now();

  waveEl.textContent = "1";
  scoreEl.textContent = "0";
  comboEl.textContent = "1x";
  renderHull();
  shieldEl.textContent = "OFF";
  dashEl.textContent = "RDY";
  pauseScreen.classList.add("hidden");
  endScreen.classList.add("hidden");
  tickClock();
}

function startGame() {
  startScreen.classList.add("hidden");
  resetGame(true);
  if (frameId) cancelAnimationFrame(frameId);
  frameId = requestAnimationFrame(loop);
}

function update(dt) {
  for (const star of stars) {
    star.y += star.speed * dt;
    if (star.y > canvas.height) {
      star.y = -2;
      star.x = Math.random() * canvas.width;
    }
  }

  if (!playing || paused || dead) return;

  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) sparks.splice(i, 1);
  }

  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) popups.splice(i, 1);
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt;
    const progress = 1 - Math.max(0, sw.life / sw.maxLife);
    sw.r = 18 + (sw.maxR - 18) * progress;
    if (sw.life <= 0) shockwaves.splice(i, 1);
  }

  waveNotice = Math.max(0, waveNotice - dt);
  shakeTime = Math.max(0, shakeTime - dt);
  flashTime = Math.max(0, flashTime - dt);
  dashActiveTime = Math.max(0, dashActiveTime - dt);
  dashCooldown = Math.max(0, dashCooldown - dt);

  if (combo > 1) {
    comboTimer -= dt;
    if (comboTimer <= 0) {
      combo = 1;
    }
  }

  scoreCarry += dt * 120 * combo;
  const gained = Math.floor(scoreCarry);
  if (gained > 0) {
    score += gained;
    scoreCarry -= gained;
  }

  const nextWave = Math.max(1, 1 + Math.floor(score / 1200));
  if (nextWave > wave) {
    wave = nextWave;
    waveNotice = 1.5;
    bumpCombo(0.25);
    waveEl.textContent = wave;
    beep(620, 0.12, "triangle", 0.06);
  }

  spawnGap -= dt;
  pickupGap -= dt;
  shieldTime = Math.max(0, shieldTime - dt);
  hurtTime = Math.max(0, hurtTime - dt);

  if (spawnGap <= 0) {
    spawnHazard();
    const rateFactor = 1 + (wave - 1) * 0.08;
    spawnGap = Math.max(0.11, 0.52 / rateFactor);
  }

  if (pickupGap <= 0) {
    spawnPickup();
    pickupGap = 6.5 + Math.random() * 3.5;
  }

  const { dx, dy } = getMoveDir();
  if (dashActiveTime > 0) {
    ship.x += ship.dashX * 860 * dt;
    ship.y += ship.dashY * 860 * dt;
  } else {
    ship.x += dx * ship.speed * dt;
    ship.y += dy * ship.speed * dt;
  }
  ship.x = Math.max(ship.r, Math.min(canvas.width - ship.r, ship.x));
  ship.y = Math.max(ship.r, Math.min(canvas.height - ship.r, ship.y));

  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.y += p.vy * dt;
    if (Math.hypot(ship.x - p.x, ship.y - p.y) < ship.r + p.r) {
      if (p.kind === "shield") {
        shieldTime = 4.5;
        const pts = Math.round(100 * combo);
        score += pts;
        bumpCombo(0.25);
        burst(p.x, p.y, "#38bdf8", 12);
        floatText(p.x, p.y - 8, `SHIELD +${pts}`, "#38bdf8");
        beep(680, 0.12, "sine", 0.07);
      } else if (p.kind === "emp") {
        triggerEmp();
      } else {
        hull = Math.min(100, (Number(hull) || 0) + 20);
        renderHull();
        const pts = Math.round(100 * combo);
        score += pts;
        bumpCombo(0.25);
        burst(p.x, p.y, "#22c55e", 12);
        floatText(p.x, p.y - 8, `+20 HULL +${pts}`, "#4ade80");
        beep(500, 0.12, "triangle", 0.07);
      }
      pickups.splice(i, 1);
      continue;
    }
    if (p.y - p.r > canvas.height) pickups.splice(i, 1);
  }

  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    if (h.type === "seeker") {
      const dir = ship.x > h.x ? 1 : -1;
      h.x += dir * (75 + (wave - 1) * 4) * dt;
      h.x = Math.max(h.r, Math.min(canvas.width - h.r, h.x));
    }
    h.y += h.vy * dt;

    const dist = Math.hypot(ship.x - h.x, ship.y - h.y);
    if (dist < ship.r + h.r) {
      hazards.splice(i, 1);
      if (shieldTime > 0) {
        const pts = Math.round(75 * combo);
        score += pts;
        bumpCombo(0.25);
        burst(h.x, h.y, "#7dd3fc", 10);
        floatText(h.x, h.y - 8, `BLOCKED +${pts}`, "#7dd3fc");
        beep(760, 0.07, "sine", 0.05);
      } else if (dashActiveTime <= 0) {
        hitShip(h.dmg, h.x, h.y);
      }
      continue;
    }

    if (!h.grazed && dist < ship.r + h.r + 22 && h.y < ship.y + h.r) {
      h.grazed = true;
      bumpCombo(0.25);
      const grazePts = Math.round(35 * combo);
      score += grazePts;
      floatText(ship.x, ship.y - 18, `CLOSE +${grazePts}`, "#fde047");
      beep(920, 0.05, "sine", 0.04);
    }

    if (h.y - h.r > canvas.height) {
      hazards.splice(i, 1);
      score += Math.round(40 * combo);
    }
  }

  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem(SAVE_BEST, bestScore);
  }

  scoreEl.textContent = score;
  bestEl.textContent = bestScore;
  comboEl.textContent = `${combo}x`;
  renderHull();
  shieldEl.textContent = shieldTime > 0 ? `${shieldTime.toFixed(1)}s` : "OFF";
  dashEl.textContent = dashActiveTime > 0 ? "ACT" : dashCooldown > 0 ? `${dashCooldown.toFixed(1)}s` : "RDY";
}

function drawHazard(h) {
  const size = h.r * 2.2;
  if (h.type === "shard" && images.shard.loaded) {
    ctx.drawImage(images.shard, h.x - size / 2, h.y - size / 2, size, size);
    return;
  }
  if (h.type === "heavy" && images.debris.loaded) {
    ctx.drawImage(images.debris, h.x - size / 2, h.y - size / 2, size, size);
    return;
  }
  ctx.fillStyle = h.color;
  ctx.beginPath();
  ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
  ctx.fill();
}

function drawShip(dx, dy) {
  const hidden = hurtTime > 0 && dashActiveTime <= 0 && Math.floor(hurtTime * 20) % 2 === 0;
  if (hidden) return;

  if (dx || dy || dashActiveTime > 0) {
    const flame = (dashActiveTime > 0 ? 16 : 8) + Math.random() * 8;
    ctx.fillStyle = dashActiveTime > 0 ? "#38bdf8" : "#22c55e";
    ctx.beginPath();
    ctx.moveTo(ship.x - 8, ship.y + ship.r - 2);
    ctx.lineTo(ship.x + 8, ship.y + ship.r - 2);
    ctx.lineTo(ship.x, ship.y + ship.r + flame);
    ctx.closePath();
    ctx.fill();
  }

  if (images.ship.loaded) {
    const size = ship.r * 2.4;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(images.ship, -size / 2, -size / 2, size, size);
    ctx.restore();
  } else {
    ctx.fillStyle = "#60a5fa";
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y - ship.r - 3);
    ctx.lineTo(ship.x + ship.r, ship.y + ship.r);
    ctx.lineTo(ship.x, ship.y + ship.r - 5);
    ctx.lineTo(ship.x - ship.r, ship.y + ship.r);
    ctx.closePath();
    ctx.fill();
  }

  if (shieldTime > 0) {
    ctx.strokeStyle = "#7dd3fc";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, ship.r + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function draw() {
  const { dx, dy } = playing && !paused && !dead ? getMoveDir() : { dx: 0, dy: 0 };

  ctx.save();
  if (shakeTime > 0) {
    ctx.translate((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
  }

  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, "#02040a");
  sky.addColorStop(0.55, "#070c1a");
  sky.addColorStop(1, "#03050c");
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);

  for (const star of stars) {
    ctx.fillStyle = `rgba(226, 232, 240, ${star.alpha})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (playing) {
    for (const sw of shockwaves) {
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const p of pickups) {
      ctx.fillStyle = p.kind === "shield" ? "#38bdf8" : p.kind === "emp" ? "#facc15" : "#22c55e";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const h of hazards) {
      drawHazard(h);
    }

    drawShip(dx, dy);

    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    ctx.font = "bold 12px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    for (const p of popups) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    if (waveNotice > 0) {
      ctx.globalAlpha = Math.min(1, waveNotice);
      ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
      ctx.fillRect(canvas.width / 2 - 125, 32, 250, 38);
      ctx.strokeStyle = "#ef4444";
      ctx.strokeRect(canvas.width / 2 - 125, 32, 250, 38);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 15px ui-monospace, Menlo, monospace";
      ctx.fillText(`WAVE ${wave} INCOMING`, canvas.width / 2, 56);
      ctx.globalAlpha = 1;
    }

    if (flashTime > 0) {
      ctx.fillStyle = "rgba(239, 68, 68, 0.22)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  ctx.restore();
}

function loop(now) {
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  update(dt);
  draw();
  frameId = requestAnimationFrame(loop);
}

playBtn.addEventListener("click", startGame);
resumeBtn.addEventListener("click", () => setPaused(false));
retryBtn.addEventListener("click", startGame);

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  const isRepeat = e.repeat;
  pressed[key] = true;

  if (!isRepeat && (key === "shift" || key === " ")) {
    if (playing && !paused && !dead) {
      e.preventDefault();
      tryDash();
    }
  } else if (!isRepeat && (key === "p" || key === "escape")) {
    setPaused(!paused);
  } else if (!isRepeat && key === "m") {
    muted = !muted;
    beep(muted ? 240 : 520, 0.08, "triangle", 0.05);
  }
});

window.addEventListener("keyup", (e) => {
  pressed[e.key.toLowerCase()] = false;
});

showQuote();
setInterval(nextQuote, 45000);

drawBoard();
resetGame(false);
tickClock();
setInterval(tickClock, 250);
frameId = requestAnimationFrame(loop);
