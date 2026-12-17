const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const doomCountdownEl = document.getElementById("doomCountdown");
const doomQuoteEl = document.getElementById("doomQuote");

const hudScoreEl = document.getElementById("hudScore");
const hudBestEl = document.getElementById("hudBest");
const hudComboEl = document.getElementById("hudCombo");
const hudWaveEl = document.getElementById("hudWave");
const hudHullEl = document.getElementById("hudHull");
const hudShieldEl = document.getElementById("hudShield");
const hudDashEl = document.getElementById("hudDash");

const overlayEl = document.getElementById("overlay");
const overlayTitleEl = document.getElementById("overlayTitle");
const overlayDescEl = document.getElementById("overlayDesc");
const playBtn = document.getElementById("playBtn");

const playerNameInput = document.getElementById("playerNameInput");
const leaderboardListEl = document.getElementById("leaderboardList");

const STORAGE_BEST_KEY = "were_doomed_best_v1";
const STORAGE_BOARD_KEY = "were_doomed_board_v1";
const STORAGE_DOOM_TARGET_KEY = "were_doomed_target_v1";

const DOOM_QUOTES = [
  '"Doom\'s plans span further than your short breath."',
  '"You struggle within the maze while Doom already owns the exits."',
  '"Every dodge merely delays an inevitable reckoning."',
  '"Metal yields, shields fail, and Doom endures."'
];

const stars = Array.from({ length: 85 }, () => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  r: Math.random() * 1.6 + 0.5,
  speed: Math.random() * 28 + 12
}));

const keys = new Set();
let audioCtx = null;
let muted = false;

let doomTargetMs = loadDoomTarget();
let quoteIndex = 0;

let gameState = "menu"; // "menu" | "playing" | "gameover"
let score = 0;
let bestScore = Number(localStorage.getItem(STORAGE_BEST_KEY) || 0);
let combo = 1;
let comboTimer = 0;
let wave = 1;
let waveTimer = 0;
let spawnTimer = 0;
let shieldTimer = 0;
let dashCooldown = 0;
let dashActiveTimer = 0;
let invulnTimer = 0;

const player = {
  x: canvas.width / 2,
  y: canvas.height * 0.72,
  radius: 14,
  speed: 270,
  hull: 100
};

let hazards = [];
let pickups = [];
let particles = [];
let lastTime = performance.now();

function loadDoomTarget() {
  const saved = Number(localStorage.getItem(STORAGE_DOOM_TARGET_KEY) || 0);
  if (saved > Date.now() + 5000) {
    return saved;
  }
  const nextTarget = Date.now() + 24 * 60 * 60 * 1000;
  localStorage.setItem(STORAGE_DOOM_TARGET_KEY, String(nextTarget));
  return nextTarget;
}

function updateDoomCountdown() {
  const remaining = Math.max(0, doomTargetMs - Date.now());
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  doomCountdownEl.textContent =
    `${String(days).padStart(2, "0")}d ` +
    `${String(hours).padStart(2, "0")}h ` +
    `${String(minutes).padStart(2, "0")}m ` +
    `${String(seconds).padStart(2, "0")}s`;
}

function playBeep(freq = 440, duration = 0.08, type = "sine", gainVal = 0.06) {
  if (muted) return;
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = gainVal;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (_) {
    // Ignore audio errors when blocked by browser autoplay rules
  }
}

function loadLeaderboard() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_BOARD_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function renderLeaderboard() {
  const entries = loadLeaderboard();
  leaderboardListEl.innerHTML = "";

  if (entries.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "No scores yet.";
    leaderboardListEl.appendChild(empty);
    return;
  }

  entries.slice(0, 10).forEach((entry) => {
    const li = document.createElement("li");
    li.textContent = `${entry.name} — ${entry.score.toLocaleString()} (Wave ${entry.wave})`;
    leaderboardListEl.appendChild(li);
  });
}

function recordScore(finalScore, finalWave) {
  const cleanName = (playerNameInput.value || "PLAYER 1").trim().slice(0, 16) || "PLAYER 1";
  playerNameInput.value = cleanName;

  if (finalScore > bestScore) {
    bestScore = finalScore;
    localStorage.setItem(STORAGE_BEST_KEY, String(bestScore));
  }

  if (finalScore > 0) {
    const entries = loadLeaderboard();
    entries.push({ name: cleanName, score: finalScore, wave: finalWave });
    entries.sort((a, b) => b.score - a.score);
    localStorage.setItem(STORAGE_BOARD_KEY, JSON.stringify(entries.slice(0, 10)));
    renderLeaderboard();
  }
}

function spawnParticles(x, y, color, count = 12) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 160 + 40;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: Math.random() * 0.35 + 0.2,
      maxLife: 0.55,
      color
    });
  }
}

function resetGame() {
  score = 0;
  combo = 1;
  comboTimer = 0;
  wave = 1;
  waveTimer = 0;
  spawnTimer = 0.4;
  shieldTimer = 0;
  dashCooldown = 0;
  dashActiveTimer = 0;
  invulnTimer = 0.6;

  player.x = canvas.width / 2;
  player.y = canvas.height * 0.72;
  player.hull = 100;

  hazards = [];
  pickups = [];
  particles = [];

  quoteIndex = (quoteIndex + 1) % DOOM_QUOTES.length;
  doomQuoteEl.textContent = DOOM_QUOTES[quoteIndex];
}

function startGame() {
  resetGame();
  gameState = "playing";
  overlayEl.classList.remove("visible");
  playBeep(520, 0.09, "triangle", 0.07);
}

function endGame() {
  gameState = "gameover";
  recordScore(Math.floor(score), wave);
  updateHud();
  overlayTitleEl.textContent = "Doom Claimed You";
  overlayDescEl.textContent = `Final Score: ${Math.floor(score).toLocaleString()} • Wave ${wave}`;
  playBtn.textContent = "PLAY AGAIN";
  overlayEl.classList.add("visible");
  playBeep(170, 0.22, "sawtooth", 0.08);
}

function triggerDash() {
  if (gameState !== "playing" || dashCooldown > 0 || dashActiveTimer > 0) return;

  let dx = 0;
  let dy = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;

  if (dx === 0 && dy === 0) {
    dy = -1;
  } else {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
  }

  dashActiveTimer = 0.16;
  dashCooldown = 1.1;
  invulnTimer = Math.max(invulnTimer, 0.22);
  player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x + dx * 85));
  player.y = Math.max(player.radius, Math.min(canvas.height - player.radius, player.y + dy * 85));
  spawnParticles(player.x, player.y, "#38bdf8", 10);
  playBeep(740, 0.06, "sine", 0.05);
}

function spawnHazard() {
  const roll = Math.random();
  const baseSpeed = 135 + wave * 18;

  if (roll < 0.52) {
    // Shard
    hazards.push({
      kind: "shard",
      x: Math.random() * (canvas.width - 40) + 20,
      y: -20,
      vx: (Math.random() - 0.5) * 70,
      vy: baseSpeed * (Math.random() * 0.35 + 0.9),
      radius: 12,
      nearMissAwarded: false
    });
  } else if (roll < 0.8) {
    // Heavy debris
    hazards.push({
      kind: "heavy",
      x: Math.random() * (canvas.width - 70) + 35,
      y: -30,
      vx: (Math.random() - 0.5) * 40,
      vy: baseSpeed * 0.72,
      radius: 22,
      nearMissAwarded: false
    });
  } else {
    // Seeker
    hazards.push({
      kind: "seeker",
      x: Math.random() * (canvas.width - 40) + 20,
      y: -20,
      vx: 0,
      vy: baseSpeed * 0.82,
      radius: 13,
      nearMissAwarded: false
    });
  }

  if (Math.random() < 0.16) {
    pickups.push({
      kind: Math.random() < 0.55 ? "shield" : "repair",
      x: Math.random() * (canvas.width - 50) + 25,
      y: -18,
      vy: 120,
      radius: 11
    });
  }
}

function updateHud() {
  hudScoreEl.textContent = Math.floor(score).toLocaleString();
  hudBestEl.textContent = Math.max(bestScore, Math.floor(score)).toLocaleString();
  hudComboEl.textContent = `${combo}x`;
  hudWaveEl.textContent = String(wave);
  hudHullEl.textContent = `${Math.max(0, Math.ceil(player.hull))}%`;
  hudShieldEl.textContent = shieldTimer > 0 ? `${shieldTimer.toFixed(1)}s` : "OFF";
  hudDashEl.textContent = dashCooldown > 0 ? `${dashCooldown.toFixed(1)}s` : "RDY";
}

function update(dt) {
  updateDoomCountdown();

  for (const s of stars) {
    s.y += s.speed * dt;
    if (s.y > canvas.height) {
      s.y = -2;
      s.x = Math.random() * canvas.width;
    }
  }

  if (gameState !== "playing") {
    updateHud();
    return;
  }

  waveTimer += dt;
  if (waveTimer >= 12) {
    waveTimer = 0;
    wave += 1;
    playBeep(620, 0.1, "triangle", 0.06);
  }

  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) {
      combo = 1;
    }
  }

  if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - dt);
  if (dashCooldown > 0) dashCooldown = Math.max(0, dashCooldown - dt);
  if (dashActiveTimer > 0) dashActiveTimer = Math.max(0, dashActiveTimer - dt);
  if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);

  let moveX = 0;
  let moveY = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) moveX -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) moveX += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) moveY -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) moveY += 1;

  if (moveX !== 0 && moveY !== 0) {
    const inv = Math.SQRT1_2;
    moveX *= inv;
    moveY *= inv;
  }

  player.x += moveX * player.speed * dt;
  player.y += moveY * player.speed * dt;
  player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x));
  player.y = Math.max(player.radius, Math.min(canvas.height - player.radius, player.y));

  score += dt * 45 * combo;

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnHazard();
    spawnTimer = Math.max(0.24, 0.82 - wave * 0.045);
  }

  for (let i = hazards.length - 1; i >= 0; i -= 1) {
    const h = hazards[i];
    if (h.kind === "seeker") {
      const dx = player.x - h.x;
      const dy = player.y - h.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      h.vx += (dx / dist) * 180 * dt;
      h.vx = Math.max(-160, Math.min(160, h.vx));
    }

    h.x += h.vx * dt;
    h.y += h.vy * dt;

    const distToPlayer = Math.hypot(h.x - player.x, h.y - player.y);
    const hitDist = h.radius + player.radius;

    if (distToPlayer < hitDist) {
      hazards.splice(i, 1);
      if (invulnTimer > 0) continue;

      if (shieldTimer > 0) {
        shieldTimer = 0;
        invulnTimer = 0.45;
        spawnParticles(player.x, player.y, "#38bdf8", 14);
        playBeep(360, 0.12, "square", 0.06);
      } else {
        const dmg = h.kind === "heavy" ? 34 : 22;
        player.hull -= dmg;
        combo = 1;
        comboTimer = 0;
        invulnTimer = 0.65;
        spawnParticles(player.x, player.y, "#fb7185", 16);
        playBeep(190, 0.15, "sawtooth", 0.08);
        if (player.hull <= 0) {
          endGame();
          return;
        }
      }
      continue;
    }

    if (!h.nearMissAwarded && distToPlayer < hitDist + 24 && h.y > player.y) {
      h.nearMissAwarded = true;
      combo = Math.min(8, combo + 1);
      comboTimer = 3.2;
      score += 100 * combo;
      playBeep(880, 0.05, "sine", 0.04);
    }

    if (h.y > canvas.height + 50 || h.x < -60 || h.x > canvas.width + 60) {
      hazards.splice(i, 1);
    }
  }

  for (let i = pickups.length - 1; i >= 0; i -= 1) {
    const p = pickups[i];
    p.y += p.vy * dt;

    if (Math.hypot(p.x - player.x, p.y - player.y) < p.radius + player.radius + 4) {
      if (p.kind === "shield") {
        shieldTimer = 7;
        spawnParticles(p.x, p.y, "#38bdf8", 10);
      } else {
        player.hull = Math.min(100, player.hull + 25);
        spawnParticles(p.x, p.y, "#34d399", 10);
      }
      playBeep(660, 0.08, "triangle", 0.06);
      pickups.splice(i, 1);
      continue;
    }

    if (p.y > canvas.height + 30) {
      pickups.splice(i, 1);
    }
  }

  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) {
      particles.splice(i, 1);
    }
  }

  updateHud();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#e2e8f0";
  for (const s of stars) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const p of pickups) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = p.kind === "shield" ? "#38bdf8" : "#34d399";
    ctx.fill();
  }

  for (const h of hazards) {
    ctx.beginPath();
    if (h.kind === "heavy") {
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fillStyle = "#94a3b8";
    } else if (h.kind === "seeker") {
      ctx.moveTo(h.x, h.y + h.radius);
      ctx.lineTo(h.x - h.radius, h.y - h.radius);
      ctx.lineTo(h.x + h.radius, h.y - h.radius);
      ctx.closePath();
      ctx.fillStyle = "#f97316";
    } else {
      ctx.moveTo(h.x, h.y - h.radius);
      ctx.lineTo(h.x + h.radius, h.y + h.radius);
      ctx.lineTo(h.x - h.radius, h.y + h.radius);
      ctx.closePath();
      ctx.fillStyle = "#fb7185";
    }
    ctx.fill();
  }

  if (gameState !== "gameover") {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.beginPath();
    ctx.moveTo(0, -player.radius);
    ctx.lineTo(player.radius * 0.85, player.radius);
    ctx.lineTo(0, player.radius * 0.55);
    ctx.lineTo(-player.radius * 0.85, player.radius);
    ctx.closePath();
    ctx.fillStyle = invulnTimer > 0 ? "#fde047" : "#f8fafc";
    ctx.fill();

    if (shieldTimer > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 7, 0, Math.PI * 2);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
  }
  ctx.globalAlpha = 1;
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (e) => {
  if (document.activeElement === playerNameInput) return;

  if (
    ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)
  ) {
    e.preventDefault();
  }

  keys.add(e.code);

  if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "Space") {
    triggerDash();
  } else if (e.code === "KeyM") {
    muted = !muted;
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

playBtn.addEventListener("click", () => {
  startGame();
});

updateDoomCountdown();
renderLeaderboard();
updateHud();
requestAnimationFrame(loop);
