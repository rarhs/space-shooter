(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas?.getContext("2d");
  const statusEl = document.getElementById("status");
  const startBtn = document.getElementById("start-btn");

  if (!canvas || !ctx || !statusEl || !startBtn) {
    return;
  }

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const PLAYER_BASE_Y = HEIGHT - 80;
  const PLAYER_SIZE = { w: 52, h: 44 };
  const BULLET_SIZE = { w: 10, h: 20 };
  const PICKUP_SIZE = { w: 20, h: 20 };
  const LEVEL_CLEAR_DELAY_MS = 2000;
  const POWERUP_DURATIONS_MS = {
    rapid_fire: 8000,
    pierce: 7000,
  };
  const SHOP_CATALOG = [
    { id: "rapid_fire", label: "Rapid Fire", cost: 18, details: "Faster shots for 8s." },
    { id: "shield", label: "Shield", cost: 22, details: "Absorb one hit." },
    { id: "pierce", label: "Pierce Shots", cost: 26, details: "Bullets pierce for 7s." },
    { id: "extra_life", label: "Extra Life", cost: 34, details: "+1 life (up to 6)." },
  ];

  const CAMPAIGN_LEVELS = [
    {
      targetKills: 8,
      spawnIntervalMs: 900,
      enemyWeights: { basic: 0.88, fast: 0.12, tank: 0 },
      enemySpeedMul: 0.9,
      enemyPattern: "classic",
      boss: { hp: 16, w: 128, h: 74, speed: 84, shotIntervalMs: 1200, bulletSpeed: 210, points: 900 },
    },
    {
      targetKills: 12,
      spawnIntervalMs: 820,
      enemyWeights: { basic: 0.74, fast: 0.22, tank: 0.04 },
      enemySpeedMul: 1.0,
      enemyPattern: "zigzag",
      boss: { hp: 22, w: 136, h: 78, speed: 92, shotIntervalMs: 1080, bulletSpeed: 228, points: 1200 },
    },
    {
      targetKills: 16,
      spawnIntervalMs: 730,
      enemyWeights: { basic: 0.62, fast: 0.28, tank: 0.1 },
      enemySpeedMul: 1.08,
      enemyPattern: "dive",
      boss: { hp: 28, w: 144, h: 82, speed: 102, shotIntervalMs: 980, bulletSpeed: 245, points: 1600 },
    },
    {
      targetKills: 20,
      spawnIntervalMs: 640,
      enemyWeights: { basic: 0.52, fast: 0.32, tank: 0.16 },
      enemySpeedMul: 1.16,
      enemyPattern: "flank",
      boss: { hp: 35, w: 154, h: 86, speed: 114, shotIntervalMs: 900, bulletSpeed: 265, points: 2100 },
    },
    {
      targetKills: 24,
      spawnIntervalMs: 560,
      enemyWeights: { basic: 0.42, fast: 0.36, tank: 0.22 },
      enemySpeedMul: 1.24,
      enemyPattern: "weave",
      boss: { hp: 44, w: 168, h: 94, speed: 128, shotIntervalMs: 820, bulletSpeed: 290, points: 2800 },
    },
  ];

  const ASSETS = {
    images: {
      background: "assets/images/background.svg",
      player: "assets/images/player.svg",
      bullet: "assets/images/bullet.svg",
      enemyBasic: "assets/images/enemy-basic.svg",
      enemyFast: "assets/images/enemy-fast.svg",
      enemyTank: "assets/images/enemy-tank.svg",
    },
    audio: {
      shoot: "assets/audio/shoot.wav",
      explosion: "assets/audio/explosion.wav",
      hit: "assets/audio/hit.wav",
      bgm: "assets/audio/bgm.wav",
    },
  };

  const assetStore = {
    images: {},
    audio: {},
    sfxPools: {},
    sfxCursor: {},
  };

  const state = {
    mode: "loading",
    phase: "normal",
    muted: false,
    score: 0,
    lives: 3,
    coins: 0,
    elapsedMs: 0,
    runStartMs: performance.now(),
    levelIndex: 0,
    killsThisLevel: 0,
    spawnCountdownMs: 600,
    levelClearAtMs: 0,
    shopOpen: false,
    shopOptions: [],
    powerUps: {
      rapidFireMs: 0,
      pierceMs: 0,
    },
    input: {
      left: false,
      right: false,
      up: false,
      down: false,
      shoot: false,
      turbo: false,
    },
    player: {
      x: WIDTH / 2 - PLAYER_SIZE.w / 2,
      y: PLAYER_BASE_Y,
      w: PLAYER_SIZE.w,
      h: PLAYER_SIZE.h,
      speed: 280,
      baseShotCooldownMs: 150,
      shotCooldownMs: 150,
      shotTimerMs: 0,
      invulnMs: 0,
      shotMode: "normal",
      shieldHits: 0,
    },
    bullets: [],
    enemies: [],
    boss: null,
    pickups: [],
    enemyBullets: [],
    particles: [],
    stars: Array.from({ length: 70 }, () => ({
      x: Math.random() * WIDTH,
      y: Math.random() * HEIGHT,
      r: Math.random() * 1.8 + 0.4,
      speed: Math.random() * 18 + 10,
      alpha: Math.random() * 0.6 + 0.2,
    })),
  };

  function currentLevelConfig() {
    return CAMPAIGN_LEVELS[state.levelIndex];
  }

  function currentLevelNumber() {
    return state.levelIndex + 1;
  }

  function setStatus(message) {
    statusEl.textContent = message;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function randomRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function shuffleInPlace(items) {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function aabbOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function drawTextStroke(text, x, y, font = "20px Trebuchet MS") {
    ctx.font = font;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(1, 8, 20, 0.85)";
    ctx.fillStyle = "#f4f8ff";
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }

  function buildSfxPool(audio, poolSize = 8) {
    const pool = [];
    for (let i = 0; i < poolSize; i += 1) {
      const clone = audio.cloneNode();
      clone.preload = "auto";
      pool.push(clone);
    }
    return pool;
  }

  function loadImage(name, src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ name, ok: true, value: img });
      img.onerror = () => resolve({ name, ok: false, value: null });
      img.src = src;
    });
  }

  function loadAudio(name, src) {
    return new Promise((resolve) => {
      const audio = new Audio();
      let settled = false;

      const finish = (ok, value) => {
        if (settled) return;
        settled = true;
        audio.removeEventListener("canplaythrough", onReady);
        audio.removeEventListener("error", onError);
        resolve({ name, ok, value });
      };

      const onReady = () => finish(true, audio);
      const onError = () => finish(false, null);

      audio.addEventListener("canplaythrough", onReady, { once: true });
      audio.addEventListener("error", onError, { once: true });
      audio.preload = "auto";
      audio.src = src;
      audio.load();

      setTimeout(() => {
        if (!settled) {
          finish(false, null);
        }
      }, 2000);
    });
  }

  async function loadAssets() {
    const imageEntries = Object.entries(ASSETS.images);
    const audioEntries = Object.entries(ASSETS.audio);

    const imageResults = await Promise.all(imageEntries.map(([name, src]) => loadImage(name, src)));
    for (const result of imageResults) {
      assetStore.images[result.name] = result.value;
    }

    const audioResults = await Promise.all(audioEntries.map(([name, src]) => loadAudio(name, src)));
    for (const result of audioResults) {
      assetStore.audio[result.name] = result.value;
      if (result.ok && result.name !== "bgm") {
        assetStore.sfxPools[result.name] = buildSfxPool(result.value);
        assetStore.sfxCursor[result.name] = 0;
      }
    }

    const bgm = assetStore.audio.bgm;
    if (bgm) {
      bgm.loop = true;
      bgm.volume = 0.3;
    }
  }

  function playSound(name) {
    if (state.muted) return;
    const pool = assetStore.sfxPools[name];
    if (!pool || pool.length === 0) return;

    const cursor = assetStore.sfxCursor[name] ?? 0;
    const audio = pool[cursor % pool.length];
    assetStore.sfxCursor[name] = (cursor + 1) % pool.length;

    if (name === "shoot") audio.volume = 0.35;
    if (name === "explosion") audio.volume = 0.45;
    if (name === "hit") audio.volume = 0.5;

    audio.currentTime = 0;
    audio.play().catch(() => {});
  }

  function playBgm() {
    const bgm = assetStore.audio.bgm;
    if (!bgm) return;
    bgm.muted = state.muted;
    if (state.mode === "playing" && !state.muted) {
      bgm.play().catch(() => {});
    }
  }

  function stopBgm() {
    const bgm = assetStore.audio.bgm;
    if (!bgm) return;
    bgm.pause();
    bgm.currentTime = 0;
  }

  function addParticles(x, y, color, count, speedMin, speedMax) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = randomRange(speedMin, speedMax);
      const life = randomRange(0.2, 0.6);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: randomRange(2, 5),
        color,
      });
    }
  }

  function weightedEnemyType(weights) {
    const r = Math.random();
    let acc = 0;
    for (const type of ["basic", "fast", "tank"]) {
      acc += weights[type] ?? 0;
      if (r <= acc) return type;
    }
    return "basic";
  }

  function syncPlayerShotConfig() {
    const rapidActive = state.powerUps.rapidFireMs > 0;
    const pierceActive = state.powerUps.pierceMs > 0;
    state.player.shotCooldownMs = rapidActive ? 95 : state.player.baseShotCooldownMs;
    state.player.shotMode = pierceActive ? "pierce" : (rapidActive ? "rapid" : "normal");
  }

  function addCoins(amount) {
    if (amount <= 0) return;
    state.coins += Math.round(amount);
  }

  function activateTimedPowerUp(type, durationMs) {
    if (type === "rapid_fire") {
      state.powerUps.rapidFireMs = Math.min(20000, state.powerUps.rapidFireMs + durationMs);
    } else if (type === "pierce") {
      state.powerUps.pierceMs = Math.min(18000, state.powerUps.pierceMs + durationMs);
    }
    syncPlayerShotConfig();
  }

  function spawnPickup(type, x, y, value = 1) {
    state.pickups.push({
      type,
      x: x - PICKUP_SIZE.w / 2,
      y: y - PICKUP_SIZE.h / 2,
      w: PICKUP_SIZE.w,
      h: PICKUP_SIZE.h,
      vy: randomRange(42, 76),
      lifeMs: 9000,
      value,
    });
  }

  function maybeSpawnPickup(enemy) {
    const cx = enemy.x + enemy.w / 2;
    const cy = enemy.y + enemy.h / 2;
    const roll = Math.random();

    if (enemy.type === "basic") {
      if (roll < 0.35) spawnPickup("coin", cx, cy, 2);
      return;
    }

    if (enemy.type === "fast") {
      if (roll < 0.45) {
        spawnPickup("coin", cx, cy, 3);
      } else if (roll < 0.58) {
        spawnPickup("rapid_fire", cx, cy);
      }
      return;
    }

    if (roll < 0.65) {
      spawnPickup("coin", cx, cy, 4);
    } else if (roll < 0.78) {
      spawnPickup("shield", cx, cy);
    } else if (roll < 0.9) {
      spawnPickup("pierce", cx, cy);
    }
  }

  function applyPickup(type, value = 1) {
    if (type === "coin") {
      addCoins(value);
      state.score += value * 25;
      setStatus(`Picked up ${value} coins.`);
      return;
    }

    if (type === "rapid_fire") {
      activateTimedPowerUp("rapid_fire", POWERUP_DURATIONS_MS.rapid_fire);
      setStatus("Rapid fire active.");
      return;
    }

    if (type === "shield") {
      state.player.shieldHits = Math.min(2, state.player.shieldHits + 1);
      setStatus("Shield charge gained.");
      return;
    }

    if (type === "pierce") {
      activateTimedPowerUp("pierce", POWERUP_DURATIONS_MS.pierce);
      setStatus("Pierce shots active.");
    }
  }

  function buildShopOptions() {
    const pool = shuffleInPlace([...SHOP_CATALOG]);
    return pool.slice(0, 3).map((option) => ({
      id: option.id,
      label: option.label,
      cost: option.cost,
      details: option.details,
      purchased: false,
    }));
  }

  function applyShopOption(optionId) {
    if (optionId === "rapid_fire") {
      activateTimedPowerUp("rapid_fire", POWERUP_DURATIONS_MS.rapid_fire);
      return;
    }
    if (optionId === "shield") {
      state.player.shieldHits = Math.min(3, state.player.shieldHits + 1);
      return;
    }
    if (optionId === "pierce") {
      activateTimedPowerUp("pierce", POWERUP_DURATIONS_MS.pierce);
      return;
    }
    if (optionId === "extra_life") {
      state.lives = Math.min(6, state.lives + 1);
    }
  }

  function openShop() {
    state.shopOpen = true;
    state.shopOptions = buildShopOptions();
    setStatus("Shop open: press 1/2/3 to buy, Enter to continue.");
  }

  function buyShopOption(slotIndex) {
    if (!state.shopOpen) return;
    const option = state.shopOptions[slotIndex];
    if (!option) return;

    if (option.purchased) {
      setStatus(`${option.label} already purchased.`);
      return;
    }

    if (state.coins < option.cost) {
      setStatus(`Not enough coins for ${option.label}.`);
      return;
    }

    state.coins -= option.cost;
    option.purchased = true;
    applyShopOption(option.id);
    setStatus(`Bought ${option.label}. Press Enter to continue.`);
  }

  function continueFromShop() {
    if (!state.shopOpen) return;
    state.shopOpen = false;
    state.shopOptions = [];
    startLevel(state.levelIndex + 1);
  }

  function updateEnemyMovementPattern(enemy, dtMs) {
    enemy.ageMs += dtMs;

    if (enemy.pattern === "zigzag") {
      const sway = enemy.type === "fast" ? 200 : 145;
      enemy.vx = Math.sin(enemy.ageMs * 0.01 + enemy.swayPhase) * sway;
    } else if (enemy.pattern === "dive") {
      if (enemy.y > HEIGHT * 0.24) {
        enemy.vy = Math.min(enemy.vy + dtMs * 0.03, 240);
      }
      enemy.vx *= 0.994;
    } else if (enemy.pattern === "flank") {
      const centerX = enemy.x + enemy.w / 2;
      enemy.vx += (WIDTH / 2 - centerX) * 0.0015 * dtMs;
      enemy.vx = clamp(enemy.vx, -220, 220);
    } else if (enemy.pattern === "weave") {
      const sway = enemy.type === "fast" ? 220 : 170;
      enemy.vx = Math.sin(enemy.ageMs * 0.011 + enemy.swayPhase) * sway;
      enemy.vy = clamp(enemy.vy + Math.sin(enemy.ageMs * 0.004 + enemy.swayPhase) * 0.8, 40, 230);
    }
  }

  function spawnEnemy(startY = 0) {
    const cfg = currentLevelConfig();
    const speedMul = cfg.enemySpeedMul;
    const pattern = cfg.enemyPattern ?? "classic";
    const type = weightedEnemyType(cfg.enemyWeights);

    let enemy;
    if (type === "tank") {
      enemy = {
        kind: "normal",
        type,
        x: randomRange(18, WIDTH - 74),
        y: -70 - startY,
        w: 56,
        h: 40,
        vx: (Math.random() < 0.5 ? -1 : 1) * randomRange(50, 88) * speedMul,
        vy: randomRange(26, 40) * speedMul,
        hp: 2,
        points: 230,
        coinReward: 4,
      };
    } else if (type === "fast") {
      enemy = {
        kind: "normal",
        type,
        x: randomRange(18, WIDTH - 52),
        y: -60 - startY,
        w: 34,
        h: 26,
        vx: (Math.random() < 0.5 ? -1 : 1) * randomRange(118, 176) * speedMul,
        vy: randomRange(65, 95) * speedMul,
        hp: 1,
        points: 150,
        coinReward: 3,
      };
    } else {
      enemy = {
        kind: "normal",
        type,
        x: randomRange(18, WIDTH - 68),
        y: -60 - startY,
        w: 46,
        h: 34,
        vx: (Math.random() < 0.5 ? -1 : 1) * randomRange(56, 112) * speedMul,
        vy: randomRange(34, 62) * speedMul,
        hp: 1,
        points: 110,
        coinReward: 2,
      };
    }

    if (pattern === "flank") {
      const spawnFromLeft = Math.random() < 0.5;
      enemy.x = spawnFromLeft ? randomRange(8, WIDTH * 0.2) : randomRange(WIDTH * 0.78, WIDTH - enemy.w - 8);
      const towardCenter = WIDTH / 2 - (enemy.x + enemy.w / 2);
      enemy.vx = towardCenter * 0.9;
    }

    enemy.pattern = pattern;
    enemy.ageMs = Math.random() * 300;
    enemy.swayPhase = Math.random() * Math.PI * 2;
    state.enemies.push(enemy);
  }

  function spawnOpeningFormation(count = 4) {
    for (let i = 0; i < count; i += 1) {
      spawnEnemy(i * 44);
    }
  }

  function createBoss() {
    const bossCfg = currentLevelConfig().boss;
    return {
      kind: "boss",
      x: WIDTH / 2 - bossCfg.w / 2,
      y: 46,
      w: bossCfg.w,
      h: bossCfg.h,
      vx: bossCfg.speed,
      hp: bossCfg.hp,
      maxHp: bossCfg.hp,
      shotTimerMs: bossCfg.shotIntervalMs * 0.7,
      shotIntervalMs: bossCfg.shotIntervalMs,
      bulletSpeed: bossCfg.bulletSpeed,
      points: bossCfg.points,
    };
  }

  function enterBossPhase() {
    if (state.phase !== "normal" || state.boss) return;
    state.phase = "boss";
    state.enemies.length = 0;
    state.spawnCountdownMs = 0;
    state.boss = createBoss();
    state.enemyBullets.length = 0;
    setStatus(`Boss fight! Level ${currentLevelNumber()}`);
  }

  function startLevel(index) {
    state.levelIndex = index;
    state.phase = "normal";
    state.killsThisLevel = 0;
    state.levelClearAtMs = 0;
    state.shopOpen = false;
    state.shopOptions = [];
    state.spawnCountdownMs = Math.max(240, currentLevelConfig().spawnIntervalMs * 0.55);

    state.player.x = WIDTH / 2 - state.player.w / 2;
    state.player.y = PLAYER_BASE_Y;
    state.player.shotTimerMs = 0;
    state.player.invulnMs = 650;

    state.bullets.length = 0;
    state.enemies.length = 0;
    state.boss = null;
    state.pickups.length = 0;
    state.enemyBullets.length = 0;

    spawnOpeningFormation(3 + Math.min(2, index));
    setStatus(
      `Level ${currentLevelNumber()}: ${currentLevelConfig().enemyPattern} pattern. Destroy ${currentLevelConfig().targetKills} enemies.`
    );
  }

  function resetRun() {
    state.score = 0;
    state.lives = 3;
    state.coins = 0;
    state.elapsedMs = 0;
    state.runStartMs = performance.now();
    state.shopOpen = false;
    state.shopOptions = [];
    state.powerUps.rapidFireMs = 0;
    state.powerUps.pierceMs = 0;

    state.player.shotTimerMs = 0;
    state.player.invulnMs = 0;
    state.player.shieldHits = 0;
    syncPlayerShotConfig();

    state.particles.length = 0;
    state.pickups.length = 0;
    startLevel(0);
  }

  function setMode(nextMode) {
    state.mode = nextMode;

    if (nextMode === "start") {
      startBtn.disabled = false;
      startBtn.textContent = "Start Mission";
      setStatus("Press Start Mission (or Enter) to play.");
      stopBgm();
    } else if (nextMode === "playing") {
      startBtn.disabled = true;
      if (state.phase !== "transition") {
        setStatus(`Level ${currentLevelNumber()}: destroy ${currentLevelConfig().targetKills} enemies.`);
      }
      playBgm();
    } else if (nextMode === "paused") {
      startBtn.disabled = true;
      setStatus("Paused. Press P/B to continue.");
    } else if (nextMode === "gameover") {
      startBtn.disabled = false;
      startBtn.textContent = "Restart Mission";
      setStatus("Game over. Press R or Restart Mission.");
      stopBgm();
    } else if (nextMode === "completed") {
      startBtn.disabled = false;
      startBtn.textContent = "Restart Campaign";
      setStatus("Mission complete. Press R or Restart Campaign.");
      stopBgm();
    }
  }

  function startMission() {
    resetRun();
    setMode("playing");
  }

  function togglePause() {
    if (state.mode === "playing") {
      setMode("paused");
      return;
    }
    if (state.mode === "paused") {
      setMode("playing");
    }
  }

  function toggleMute() {
    state.muted = !state.muted;
    const bgm = assetStore.audio.bgm;
    if (bgm) {
      bgm.muted = state.muted;
      if (!state.muted && state.mode === "playing") {
        bgm.play().catch(() => {});
      }
    }
    if (state.mode === "playing" || state.mode === "paused") {
      setStatus(state.muted ? "Audio muted. Press M to unmute." : "Audio active. Press M to mute.");
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    canvas.requestFullscreen?.().catch(() => {});
  }

  function loseLife(reason = "collision") {
    if (state.mode !== "playing" || state.player.invulnMs > 0) return;

    if (state.player.shieldHits > 0) {
      state.player.shieldHits -= 1;
      state.player.invulnMs = 350;
      addParticles(
        state.player.x + state.player.w / 2,
        state.player.y + state.player.h / 2,
        "#84e5ff",
        12,
        20,
        120
      );
      playSound("hit");
      setStatus("Shield absorbed the hit.");
      return;
    }

    state.lives -= 1;
    state.player.invulnMs = 1000;
    playSound("hit");

    if (state.lives <= 0) {
      setMode("gameover");
      return;
    }

    if (reason === "boss_bullet") {
      setStatus("Boss projectile hit! -1 life.");
    } else if (reason === "boss_contact") {
      setStatus("Boss collision! -1 life.");
    } else {
      setStatus("Your ship was hit. -1 life.");
    }
  }

  function firePlayerBullet() {
    state.bullets.push({
      x: state.player.x + state.player.w / 2 - BULLET_SIZE.w / 2,
      y: state.player.y - 8,
      w: BULLET_SIZE.w,
      h: BULLET_SIZE.h,
      vy: -560,
      pierceLeft: state.powerUps.pierceMs > 0 ? 1 : 0,
    });
    playSound("shoot");
  }

  function fireBossBullets() {
    const boss = state.boss;
    if (!boss) return;

    const spread = currentLevelNumber() >= 4 ? 3 : 2;
    const origins = spread === 3
      ? [boss.x + boss.w * 0.22, boss.x + boss.w * 0.5, boss.x + boss.w * 0.78]
      : [boss.x + boss.w * 0.3, boss.x + boss.w * 0.7];

    for (const originX of origins) {
      state.enemyBullets.push({
        x: originX - 4,
        y: boss.y + boss.h - 3,
        w: 8,
        h: 16,
        vx: (originX - (state.player.x + state.player.w / 2)) * 0.08,
        vy: boss.bulletSpeed + randomRange(-20, 20),
      });
    }
  }

  function finishBossPhase() {
    const boss = state.boss;
    if (!boss) return;

    state.score += boss.points;
    addCoins(20);
    addParticles(boss.x + boss.w / 2, boss.y + boss.h / 2, "#ff9d62", 26, 80, 230);
    playSound("explosion");

    state.boss = null;
    state.enemyBullets.length = 0;
    state.pickups.length = 0;
    state.phase = "transition";
    state.shopOpen = false;
    state.shopOptions = [];
    state.levelClearAtMs = state.elapsedMs;
    state.lives += 1;
    setStatus(`Level ${currentLevelNumber()} clear! +1 life, +20 coins.`);
  }

  function updateGameplay(dt) {
    if (state.mode !== "playing") return;

    const dtMs = dt * 1000;
    state.elapsedMs += dtMs;

    if (state.phase === "transition") {
      const transitionElapsedMs = state.elapsedMs - state.levelClearAtMs;
      if (state.levelIndex >= CAMPAIGN_LEVELS.length - 1) {
        if (transitionElapsedMs >= LEVEL_CLEAR_DELAY_MS) {
          state.phase = "completed";
          setMode("completed");
        }
      } else if (!state.shopOpen && transitionElapsedMs >= LEVEL_CLEAR_DELAY_MS) {
        openShop();
      }
      return;
    }

    state.powerUps.rapidFireMs = Math.max(0, state.powerUps.rapidFireMs - dtMs);
    state.powerUps.pierceMs = Math.max(0, state.powerUps.pierceMs - dtMs);
    syncPlayerShotConfig();

    state.player.invulnMs = Math.max(0, state.player.invulnMs - dtMs);

    const moveX = (state.input.left ? -1 : 0) + (state.input.right ? 1 : 0);
    const moveY = (state.input.up ? -1 : 0) + (state.input.down ? 1 : 0);
    const speed = state.input.turbo ? state.player.speed * 1.6 : state.player.speed;
    state.player.x += moveX * speed * dt;
    state.player.y += moveY * speed * dt;
    state.player.x = clamp(state.player.x, 0, WIDTH - state.player.w);
    state.player.y = clamp(state.player.y, 0, HEIGHT - state.player.h);

    state.player.shotTimerMs -= dtMs;
    if (state.input.shoot && state.player.shotTimerMs <= 0) {
      firePlayerBullet();
      state.player.shotTimerMs = state.player.shotCooldownMs;
    }

    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = state.bullets[i];
      bullet.y += bullet.vy * dt;
      if (bullet.y + bullet.h < -8) {
        state.bullets.splice(i, 1);
      }
    }

    if (state.phase === "normal") {
      const cfg = currentLevelConfig();
      state.spawnCountdownMs -= dtMs;
      while (state.spawnCountdownMs <= 0) {
        spawnEnemy();
        state.spawnCountdownMs += cfg.spawnIntervalMs;
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = state.enemies[i];
      updateEnemyMovementPattern(enemy, dtMs);
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;

      if (enemy.x <= 0) {
        enemy.x = 0;
        enemy.vx = Math.abs(enemy.vx);
      }
      if (enemy.x + enemy.w >= WIDTH) {
        enemy.x = WIDTH - enemy.w;
        enemy.vx = -Math.abs(enemy.vx);
      }

      if (enemy.y > HEIGHT + enemy.h) {
        state.enemies.splice(i, 1);
        addParticles(enemy.x + enemy.w / 2, HEIGHT - 12, "#ff7f4d", 8, 20, 80);
      }
    }

    if (state.phase === "boss" && state.boss) {
      const boss = state.boss;
      boss.x += boss.vx * dt;

      if (boss.x <= 0) {
        boss.x = 0;
        boss.vx = Math.abs(boss.vx);
      }
      if (boss.x + boss.w >= WIDTH) {
        boss.x = WIDTH - boss.w;
        boss.vx = -Math.abs(boss.vx);
      }

      boss.shotTimerMs -= dtMs;
      while (boss.shotTimerMs <= 0) {
        fireBossBullets();
        boss.shotTimerMs += boss.shotIntervalMs;
      }
    }

    for (let i = state.enemyBullets.length - 1; i >= 0; i -= 1) {
      const bullet = state.enemyBullets[i];
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.y > HEIGHT + 30 || bullet.x < -30 || bullet.x > WIDTH + 30) {
        state.enemyBullets.splice(i, 1);
      }
    }

    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pickup = state.pickups[i];
      pickup.lifeMs -= dtMs;
      pickup.y += pickup.vy * dt;
      pickup.vy += dt * 18;

      if (pickup.lifeMs <= 0 || pickup.y > HEIGHT + pickup.h) {
        state.pickups.splice(i, 1);
        continue;
      }

      if (aabbOverlap(state.player, pickup)) {
        applyPickup(pickup.type, pickup.value);
        addParticles(pickup.x + pickup.w / 2, pickup.y + pickup.h / 2, "#7be8ff", 8, 20, 120);
        state.pickups.splice(i, 1);
      }
    }

    for (let b = state.bullets.length - 1; b >= 0; b -= 1) {
      const bullet = state.bullets[b];
      let bulletConsumed = false;

      for (let e = state.enemies.length - 1; e >= 0; e -= 1) {
        const enemy = state.enemies[e];
        if (!aabbOverlap(bullet, enemy)) continue;

        bulletConsumed = true;
        enemy.hp -= 1;
        addParticles(
          bullet.x + bullet.w / 2,
          bullet.y + bullet.h / 2,
          enemy.type === "tank" ? "#8dd0ff" : "#ffd46c",
          6,
          20,
          120
        );

        if (enemy.hp <= 0) {
          state.score += enemy.points;
          addCoins(enemy.coinReward);
          state.killsThisLevel += 1;
          addParticles(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, "#ff9d62", 14, 50, 190);
          playSound("explosion");
          maybeSpawnPickup(enemy);
          state.enemies.splice(e, 1);
        }

        if (bullet.pierceLeft > 0) {
          bullet.pierceLeft -= 1;
          bulletConsumed = false;
        } else {
          bulletConsumed = true;
        }
        break;
      }

      if (!bulletConsumed && state.boss && aabbOverlap(bullet, state.boss)) {
        state.boss.hp -= 1;
        addParticles(bullet.x + bullet.w / 2, bullet.y + bullet.h / 2, "#ffda7b", 8, 30, 140);
        if (state.boss.hp <= 0) {
          finishBossPhase();
          bulletConsumed = true;
        } else if (bullet.pierceLeft > 0) {
          bullet.pierceLeft -= 1;
          bulletConsumed = false;
        } else {
          bulletConsumed = true;
        }
      }

      if (bulletConsumed) {
        state.bullets.splice(b, 1);
      }
    }

    if (state.phase === "normal" && state.killsThisLevel >= currentLevelConfig().targetKills) {
      enterBossPhase();
    }

    for (let e = state.enemies.length - 1; e >= 0; e -= 1) {
      const enemy = state.enemies[e];
      if (aabbOverlap(state.player, enemy)) {
        state.enemies.splice(e, 1);
        addParticles(state.player.x + state.player.w / 2, state.player.y + state.player.h / 2, "#ff7373", 16, 30, 180);
        loseLife("collision");
      }
    }

    if (state.boss && aabbOverlap(state.player, state.boss)) {
      addParticles(state.player.x + state.player.w / 2, state.player.y + state.player.h / 2, "#ff7373", 16, 30, 180);
      loseLife("boss_contact");
    }

    for (let i = state.enemyBullets.length - 1; i >= 0; i -= 1) {
      const bullet = state.enemyBullets[i];
      if (aabbOverlap(state.player, bullet)) {
        state.enemyBullets.splice(i, 1);
        addParticles(state.player.x + state.player.w / 2, state.player.y + state.player.h / 2, "#ff7373", 12, 20, 140);
        loseLife("boss_bullet");
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }
  }

  function drawBackground() {
    const bg = assetStore.images.background;
    if (bg) {
      ctx.drawImage(bg, 0, 0, WIDTH, HEIGHT);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      grad.addColorStop(0, "#081125");
      grad.addColorStop(1, "#12264a");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    ctx.fillStyle = "#d8ebff";
    for (const star of state.stars) {
      const y = (star.y + (state.elapsedMs * 0.02 * star.speed) / 16) % HEIGHT;
      ctx.globalAlpha = star.alpha;
      ctx.beginPath();
      ctx.arc(star.x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSprite(image, entity, fallbackColor) {
    if (image) {
      ctx.drawImage(image, entity.x, entity.y, entity.w, entity.h);
      return;
    }
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(entity.x, entity.y, entity.w, entity.h);
  }

  function drawHud() {
    const cfg = currentLevelConfig();
    drawTextStroke(`Score ${state.score}`, 18, 30);
    drawTextStroke(`Lives ${state.lives}`, 18, 56);
    drawTextStroke(`Level ${currentLevelNumber()}/${CAMPAIGN_LEVELS.length}`, 18, 82);

    if (state.phase === "normal") {
      const remaining = Math.max(0, cfg.targetKills - state.killsThisLevel);
      drawTextStroke(`Targets Left ${remaining}`, 18, 108);
    } else if (state.phase === "boss" && state.boss) {
      drawTextStroke(`Boss HP ${state.boss.hp}/${state.boss.maxHp}`, 18, 108);
    } else if (state.phase === "transition") {
      drawTextStroke(state.shopOpen ? "Shop: press 1/2/3, Enter to continue" : "Preparing shop...", 18, 108);
    }

    const activeEffects = [];
    if (state.powerUps.rapidFireMs > 0) {
      activeEffects.push(`Rapid ${(state.powerUps.rapidFireMs / 1000).toFixed(1)}s`);
    }
    if (state.powerUps.pierceMs > 0) {
      activeEffects.push(`Pierce ${(state.powerUps.pierceMs / 1000).toFixed(1)}s`);
    }
    if (state.player.shieldHits > 0) {
      activeEffects.push(`Shield ${state.player.shieldHits}`);
    }
    if (activeEffects.length > 0) {
      drawTextStroke(activeEffects.join(" | "), 18, 134, "17px Trebuchet MS");
    }

    const runSeconds = (state.elapsedMs / 1000).toFixed(1);
    drawTextStroke(`Time ${runSeconds}s`, WIDTH - 145, 30);
    drawTextStroke(`Coins ${state.coins}`, WIDTH - 145, 56);

    if (state.muted) {
      drawTextStroke("Muted", WIDTH - 114, 82);
    }

    if (state.phase === "boss" && state.boss) {
      const barW = 300;
      const barH = 16;
      const x = WIDTH / 2 - barW / 2;
      const y = 20;
      const ratio = clamp(state.boss.hp / state.boss.maxHp, 0, 1);

      ctx.fillStyle = "rgba(11, 24, 46, 0.8)";
      ctx.fillRect(x, y, barW, barH);
      ctx.fillStyle = "#ff7f4d";
      ctx.fillRect(x + 2, y + 2, (barW - 4) * ratio, barH - 4);
      ctx.strokeStyle = "#dce8ff";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, barW, barH);
    }
  }

  function drawOverlay(title, subtitle, subtitle2 = "") {
    ctx.fillStyle = "rgba(2, 7, 18, 0.58)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.textAlign = "center";
    ctx.fillStyle = "#f8fbff";
    ctx.font = "bold 46px Trebuchet MS";
    ctx.fillText(title, WIDTH / 2, HEIGHT / 2 - 20);

    ctx.font = "24px Trebuchet MS";
    ctx.fillText(subtitle, WIDTH / 2, HEIGHT / 2 + 24);

    if (subtitle2) {
      ctx.font = "19px Trebuchet MS";
      ctx.fillStyle = "#d9e8ff";
      ctx.fillText(subtitle2, WIDTH / 2, HEIGHT / 2 + 56);
    }

    ctx.textAlign = "left";
  }

  function render() {
    drawBackground();

    for (const bullet of state.bullets) {
      drawSprite(assetStore.images.bullet, bullet, "#ffd86a");
    }

    for (const pickup of state.pickups) {
      if (pickup.type === "coin") {
        ctx.fillStyle = "#ffd86a";
        ctx.beginPath();
        ctx.arc(pickup.x + pickup.w / 2, pickup.y + pickup.h / 2, pickup.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff2b5";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        const color = pickup.type === "shield" ? "#76e6ff" : (pickup.type === "pierce" ? "#ff9bd6" : "#ffe07f");
        ctx.fillStyle = color;
        ctx.fillRect(pickup.x, pickup.y, pickup.w, pickup.h);
        ctx.strokeStyle = "#f7fbff";
        ctx.lineWidth = 2;
        ctx.strokeRect(pickup.x, pickup.y, pickup.w, pickup.h);
      }
    }

    for (const enemy of state.enemies) {
      if (enemy.type === "fast") {
        drawSprite(assetStore.images.enemyFast, enemy, "#8f6dff");
      } else if (enemy.type === "tank") {
        drawSprite(assetStore.images.enemyTank, enemy, "#53a8d6");
      } else {
        drawSprite(assetStore.images.enemyBasic, enemy, "#ff6f8a");
      }
    }

    if (state.boss) {
      drawSprite(assetStore.images.enemyTank, state.boss, "#53a8d6");
    }

    for (const bullet of state.enemyBullets) {
      ctx.fillStyle = "#ff9564";
      ctx.fillRect(bullet.x, bullet.y, bullet.w, bullet.h);
      ctx.fillStyle = "#ffe7af";
      ctx.fillRect(bullet.x + 2, bullet.y + 2, bullet.w - 4, Math.max(4, bullet.h - 6));
    }

    if (state.player.invulnMs <= 0 || Math.floor(state.player.invulnMs / 80) % 2 === 0) {
      drawSprite(assetStore.images.player, state.player, "#56d3ff");
    }
    if (state.player.shieldHits > 0) {
      ctx.strokeStyle = "rgba(122, 228, 255, 0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        state.player.x + state.player.w / 2,
        state.player.y + state.player.h / 2,
        Math.max(state.player.w, state.player.h) * 0.58,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    for (const p of state.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    drawHud();

    if (state.mode === "start") {
      drawOverlay("Space Shooter 101", "5-level campaign", "Defeat targets, then bosses. Press Enter or Start.");
    } else if (state.mode === "paused") {
      drawOverlay("Paused", "Press P or B to resume");
    } else if (state.mode === "gameover") {
      drawOverlay("Mission Failed", `Final score: ${state.score}`, "Press R or Restart Mission");
    } else if (state.mode === "completed") {
      const totalTime = (state.elapsedMs / 1000).toFixed(1);
      drawOverlay("Mission Complete", `Score ${state.score} | Time ${totalTime}s`, "Press R or Restart Campaign");
    } else if (state.mode === "loading") {
      drawOverlay("Loading", "Preparing assets...");
    } else if (state.phase === "transition") {
      if (state.shopOpen) {
        drawOverlay(`Level ${currentLevelNumber()} Clear`, `Coins ${state.coins} | Pick upgrades`, "Press Enter to launch next level");

        const panelW = 760;
        const cardW = 220;
        const cardH = 120;
        const gap = 20;
        const baseX = WIDTH / 2 - panelW / 2;
        const y = HEIGHT / 2 + 86;

        ctx.fillStyle = "rgba(7, 18, 36, 0.72)";
        ctx.fillRect(baseX - 20, y - 24, panelW + 40, cardH + 48);

        for (let i = 0; i < state.shopOptions.length; i += 1) {
          const option = state.shopOptions[i];
          const x = baseX + i * (cardW + gap);
          const canAfford = state.coins >= option.cost;

          ctx.fillStyle = option.purchased
            ? "rgba(69, 116, 72, 0.85)"
            : (canAfford ? "rgba(20, 56, 99, 0.92)" : "rgba(56, 35, 45, 0.92)");
          ctx.fillRect(x, y, cardW, cardH);
          ctx.strokeStyle = "#d7e8ff";
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, cardW, cardH);

          ctx.textAlign = "left";
          ctx.fillStyle = "#f4f8ff";
          ctx.font = "bold 18px Trebuchet MS";
          ctx.fillText(`${i + 1}. ${option.label}`, x + 12, y + 28);
          ctx.font = "16px Trebuchet MS";
          ctx.fillText(`Cost ${option.cost}`, x + 12, y + 54);
          ctx.font = "13px Trebuchet MS";
          ctx.fillStyle = "#d8e5ff";
          ctx.fillText(option.details, x + 12, y + 78);
          if (option.purchased) {
            ctx.fillStyle = "#c8ffda";
            ctx.fillText("Purchased", x + 12, y + 102);
          } else if (!canAfford) {
            ctx.fillStyle = "#ffb3bb";
            ctx.fillText("Not enough coins", x + 12, y + 102);
          }
        }
        ctx.textAlign = "left";
      } else {
        drawOverlay(`Level ${currentLevelNumber()} Clear`, "Boss defeated", "+1 life, opening shop...");
      }
    }
  }

  function serializeState() {
    const cfg = currentLevelConfig();
    return JSON.stringify({
      coordinate_system: "origin top-left, +x right, +y down",
      mode: state.mode,
      phase: state.phase,
      muted: state.muted,
      score: state.score,
      lives: state.lives,
      coins: state.coins,
      levelIndex: state.levelIndex,
      level: currentLevelNumber(),
      enemyPattern: cfg.enemyPattern,
      targetKills: cfg.targetKills,
      killsThisLevel: state.killsThisLevel,
      elapsedMs: Number(state.elapsedMs.toFixed(1)),
      shopOpen: state.shopOpen,
      shopOptions: state.shopOptions.map((option, i) => ({
        slot: i + 1,
        id: option.id,
        label: option.label,
        cost: option.cost,
        purchased: option.purchased,
      })),
      activePowerUps: {
        rapidFireMs: Number(state.powerUps.rapidFireMs.toFixed(1)),
        pierceMs: Number(state.powerUps.pierceMs.toFixed(1)),
        shieldHits: state.player.shieldHits,
      },
      player: {
        x: Number(state.player.x.toFixed(1)),
        y: Number(state.player.y.toFixed(1)),
        w: state.player.w,
        h: state.player.h,
        shotMode: state.player.shotMode,
        shieldHits: state.player.shieldHits,
        shotTimerMs: Number(state.player.shotTimerMs.toFixed(1)),
        invulnMs: Number(state.player.invulnMs.toFixed(1)),
      },
      boss: state.boss
        ? {
            x: Number(state.boss.x.toFixed(1)),
            y: Number(state.boss.y.toFixed(1)),
            w: state.boss.w,
            h: state.boss.h,
            hp: state.boss.hp,
            maxHp: state.boss.maxHp,
            shotTimerMs: Number(state.boss.shotTimerMs.toFixed(1)),
          }
        : null,
      bullets: state.bullets.map((b) => ({
        x: Number(b.x.toFixed(1)),
        y: Number(b.y.toFixed(1)),
        w: b.w,
        h: b.h,
        pierceLeft: b.pierceLeft ?? 0,
      })),
      pickups: state.pickups.map((p) => ({
        type: p.type,
        x: Number(p.x.toFixed(1)),
        y: Number(p.y.toFixed(1)),
        w: p.w,
        h: p.h,
        value: p.value,
        lifeMs: Number(p.lifeMs.toFixed(1)),
      })),
      enemyBullets: state.enemyBullets.map((b) => ({
        x: Number(b.x.toFixed(1)),
        y: Number(b.y.toFixed(1)),
        w: b.w,
        h: b.h,
        vx: Number(b.vx.toFixed(1)),
        vy: Number(b.vy.toFixed(1)),
      })),
      enemies: state.enemies.map((e) => ({
        type: e.type,
        x: Number(e.x.toFixed(1)),
        y: Number(e.y.toFixed(1)),
        w: e.w,
        h: e.h,
        hp: e.hp,
        pattern: e.pattern,
        vx: Number(e.vx.toFixed(1)),
        vy: Number(e.vy.toFixed(1)),
      })),
      statusText: statusEl.textContent,
    });
  }

  window.render_game_to_text = serializeState;

  window.advanceTime = (ms) => {
    const stepMs = 1000 / 60;
    const steps = Math.max(1, Math.round(ms / stepMs));
    for (let i = 0; i < steps; i += 1) {
      updateGameplay(1 / 60);
    }
    render();
  };

  let lastTs = performance.now();
  let accumulator = 0;
  const fixedDt = 1 / 60;

  function frame(ts) {
    const delta = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    accumulator += delta;

    while (accumulator >= fixedDt) {
      updateGameplay(fixedDt);
      accumulator -= fixedDt;
    }

    render();
    requestAnimationFrame(frame);
  }

  const keyDownHandlers = {
    ArrowLeft: () => {
      state.input.left = true;
    },
    KeyA: () => {
      state.input.left = true;
    },
    ArrowRight: () => {
      state.input.right = true;
    },
    KeyD: () => {
      state.input.right = true;
    },
    ArrowUp: () => {
      state.input.up = true;
    },
    KeyW: () => {
      state.input.up = true;
    },
    ArrowDown: () => {
      state.input.down = true;
    },
    KeyS: () => {
      state.input.down = true;
    },
    Space: () => {
      state.input.shoot = true;
    },
    ShiftLeft: () => {
      state.input.turbo = true;
    },
    KeyP: () => {
      togglePause();
    },
    KeyB: () => {
      togglePause();
    },
    KeyM: () => {
      toggleMute();
    },
    Digit1: () => {
      if (state.mode === "playing" && state.phase === "transition") {
        buyShopOption(0);
      }
    },
    Digit2: () => {
      if (state.mode === "playing" && state.phase === "transition") {
        buyShopOption(1);
      }
    },
    Digit3: () => {
      if (state.mode === "playing" && state.phase === "transition") {
        buyShopOption(2);
      }
    },
    Enter: () => {
      if (state.mode === "playing" && state.phase === "transition" && state.shopOpen) {
        continueFromShop();
        return;
      }
      if (state.mode === "start" || state.mode === "gameover" || state.mode === "completed") {
        startMission();
      }
    },
    KeyR: () => {
      if (state.mode === "start" || state.mode === "gameover" || state.mode === "completed") {
        startMission();
      }
    },
    KeyF: () => {
      toggleFullscreen();
    },
  };

  const keyUpHandlers = {
    ArrowLeft: () => {
      state.input.left = false;
    },
    KeyA: () => {
      state.input.left = false;
    },
    ArrowRight: () => {
      state.input.right = false;
    },
    KeyD: () => {
      state.input.right = false;
    },
    ArrowUp: () => {
      state.input.up = false;
    },
    KeyW: () => {
      state.input.up = false;
    },
    ArrowDown: () => {
      state.input.down = false;
    },
    KeyS: () => {
      state.input.down = false;
    },
    Space: () => {
      state.input.shoot = false;
    },
    ShiftLeft: () => {
      state.input.turbo = false;
    },
  };

  document.addEventListener("keydown", (event) => {
    if (!(event.code in keyDownHandlers)) return;
    event.preventDefault();
    keyDownHandlers[event.code]();
  });

  document.addEventListener("keyup", (event) => {
    if (!(event.code in keyUpHandlers)) return;
    event.preventDefault();
    keyUpHandlers[event.code]();
  });

  startBtn.addEventListener("click", () => {
    if (state.mode === "start" || state.mode === "gameover" || state.mode === "completed") {
      startMission();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.mode === "playing") {
      setMode("paused");
    }
  });

  async function init() {
    setStatus("Loading assets...");
    await loadAssets();
    setMode("start");
    render();
    requestAnimationFrame(frame);
  }

  init().catch((error) => {
    console.error(error);
    setStatus("Failed to initialize game.");
    setMode("start");
    render();
  });
})();
