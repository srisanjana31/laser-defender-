"use strict";

/**
 * LASER DEFENDER (G0104)
 * Core game architecture, responsive logical arena, and layered rendering pipeline.
 */

const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 600;
const MAX_PARTICLES = 140;

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playLaser() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(780, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playHit() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.07);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playExplosion(heavy = false) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = heavy ? 0.28 : 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(heavy ? 150 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + duration);
    gain.gain.setValueAtTime(heavy ? 0.14 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playDamage() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(75, now + 0.25);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playLevelComplete() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const start = ctx.currentTime + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }
}

const LEVELS = Object.freeze({
  1: {
    level: 1,
    label: "LEVEL 1",
    spawnInterval: 2.0,
    maxEnemies: 6,
    speedScale: 0.72,
    targetKills: 10,
  },
  2: {
    level: 2,
    label: "LEVEL 2",
    spawnInterval: 1.15,
    maxEnemies: 12,
    speedScale: 1.0,
    targetKills: 18,
    timeLimit: 45,
  },
});

const GameState = Object.freeze({
  INIT: "INIT",
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
  VICTORY: "VICTORY",
});

class InputHandler {
  constructor(canvas, logicalWidth, logicalHeight) {
    this.canvas = canvas;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;
    this.keys = new Set();
    this.pointerX = logicalWidth / 2;
    this.pointerY = logicalHeight / 4;
    this.hasPointer = false;
    this.isFiring = false;
    this._bindEvents();
  }

  _updatePointer(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    this.pointerX = ((clientX - rect.left) / rect.width) * this.logicalWidth;
    this.pointerY = ((clientY - rect.top) / rect.height) * this.logicalHeight;
    this.hasPointer = true;
  }

  _bindEvents() {
    window.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener("mousemove", (e) => {
      this._updatePointer(e.clientX, e.clientY);
    });

    this.canvas.addEventListener("mousedown", (e) => {
      if (e.button === 0) {
        this._updatePointer(e.clientX, e.clientY);
        this.isFiring = true;
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) {
        this.isFiring = false;
      }
    });

    this.canvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length > 0) {
          this._updatePointer(e.touches[0].clientX, e.touches[0].clientY);
          this.isFiring = true;
        }
      },
      { passive: true }
    );

    this.canvas.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length > 0) {
          this._updatePointer(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: true }
    );

    const stopTouchFire = () => {
      this.isFiring = false;
    };
    this.canvas.addEventListener("touchend", stopTouchFire, { passive: true });
    this.canvas.addEventListener("touchcancel", stopTouchFire, { passive: true });
  }

  isPressed(code) {
    return this.keys.has(code);
  }
}

class ArenaRenderer {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.gridOffset = 0;
    this.pulseTime = 0;
    this.stars = Array.from({ length: 90 }, () => this._createStar(true));
  }

  _createStar(randomY = false) {
    const layer = Math.random();
    return {
      x: Math.random() * this.width,
      y: randomY ? Math.random() * this.height : -4,
      radius: layer < 0.6 ? 1 : layer < 0.9 ? 1.6 : 2.2,
      speed: 18 + layer * 75,
      alpha: 0.3 + layer * 0.6,
      hue: Math.random() > 0.85 ? "#ff2a85" : "#00f0ff",
    };
  }

  update(dt) {
    this.gridOffset = (this.gridOffset + 32 * dt) % 40;
    this.pulseTime += dt;

    for (const star of this.stars) {
      star.y += star.speed * dt;
      if (star.y > this.height + 4) {
        Object.assign(star, this._createStar(false));
      }
    }
  }

  renderBackground(ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, "#050814");
    bgGrad.addColorStop(1, "#0a1128");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Parallax neon stars
    for (const star of this.stars) {
      ctx.save();
      ctx.globalAlpha = star.alpha;
      ctx.fillStyle = star.hue;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderArenaGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = "rgba(0, 240, 255, 0.06)";
    ctx.lineWidth = 1;

    for (let x = 0; x <= this.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }

    for (let y = this.gridOffset; y <= this.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderBoundaries(ctx) {
    const glowAlpha = 0.45 + Math.sin(this.pulseTime * 2.5) * 0.15;
    const pad = 10;

    ctx.save();
    ctx.strokeStyle = `rgba(0, 240, 255, ${glowAlpha})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 12;
    ctx.strokeRect(pad, pad, this.width - pad * 2, this.height - pad * 2);

    // Defense zone baseline
    ctx.strokeStyle = "rgba(255, 42, 133, 0.35)";
    ctx.shadowColor = "#ff2a85";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(pad, this.height - 64);
    ctx.lineTo(this.width - pad, this.height - 64);
    ctx.stroke();
    ctx.restore();
  }
}

class ShiftingBarrier {
  constructor({ centerX, centerY, orbitRadius, angle, angularSpeed, length, thickness = 10, phase = 0 }) {
    this.centerX = centerX;
    this.centerY = centerY;
    this.baseOrbitRadius = orbitRadius;
    this.orbitRadius = orbitRadius;
    this.angle = angle;
    this.angularSpeed = angularSpeed;
    this.length = length;
    this.thickness = thickness;
    this.phase = phase;
    this.time = 0;

    this.x = centerX + Math.cos(angle) * orbitRadius;
    this.y = centerY + Math.sin(angle) * orbitRadius;
  }

  update(dt) {
    this.time += dt;
    this.angle += this.angularSpeed * dt;
    // Periodically shift radial distance smoothly for dynamic stage geometry
    this.orbitRadius = this.baseOrbitRadius + Math.sin(this.time * 1.4 + this.phase) * 22;
    this.x = this.centerX + Math.cos(this.angle) * this.orbitRadius;
    this.y = this.centerY + Math.sin(this.angle) * this.orbitRadius;
  }

  getEndpoints() {
    const tangent = this.angle + Math.PI / 2;
    const half = this.length / 2;
    const dx = Math.cos(tangent) * half;
    const dy = Math.sin(tangent) * half;
    return {
      x1: this.x - dx,
      y1: this.y - dy,
      x2: this.x + dx,
      y2: this.y + dy,
    };
  }

  render(ctx) {
    const tangent = this.angle + Math.PI / 2;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(tangent);

    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-this.length / 2, -this.thickness / 2, this.length, this.thickness, 4);
    ctx.fill();
    ctx.stroke();

    // Inner energy core line
    ctx.fillStyle = "#e0f2fe";
    ctx.fillRect(-this.length / 2 + 6, -1.5, this.length - 12, 3);

    ctx.restore();
  }
}

class Particle {
  constructor(x, y, color, speed, radius, life) {
    const angle = Math.random() * Math.PI * 2;
    this.x = x;
    this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.color = color;
    this.radius = radius;
    this.life = life;
    this.maxLife = life;
    this.active = true;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= Math.pow(0.15, dt);
    this.vy *= Math.pow(0.15, dt);
    this.life -= dt;
    if (this.life <= 0) {
      this.active = false;
    }
  }

  render(ctx) {
    const alpha = Math.max(0, this.life / this.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius * alpha + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) ** 2 + (py - projY) ** 2;
}

class LaserBeam {
  constructor(x, y, angle) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 760;
    this.length = 28;
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
    this.active = true;
  }

  update(dt, boundsWidth, boundsHeight) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const margin = 40;
    if (
      this.x < -margin ||
      this.x > boundsWidth + margin ||
      this.y < -margin ||
      this.y > boundsHeight + margin
    ) {
      this.active = false;
    }
  }

  render(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // Outer neon glow
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 14;
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-this.length, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();

    // High-energy white-cyan core
    ctx.shadowBlur = 4;
    ctx.strokeStyle = "#e6ffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-this.length + 3, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();

    ctx.restore();
  }
}

class Enemy {
  constructor({ x, y, targetX, targetY, radius, speed, health, color, sides, points = 100, enemyType = "normal" }) {
    this.x = x;
    this.y = y;
    this.targetX = targetX;
    this.targetY = targetY;
    this.radius = radius;
    this.enemyType = enemyType;
    this.baseSpeed = speed * (0.9 + Math.random() * 0.2);
    this.waveFreq = enemyType === "fast" ? 3.2 : enemyType === "armoured" ? 1.0 : 1.8;
    this.waveAmp = enemyType === "fast" ? 0.22 : enemyType === "armoured" ? 0.06 : 0.12;
    this.age = Math.random() * Math.PI * 2;
    this.health = health;
    this.maxHealth = health;
    this.color = color;
    this.sides = sides;
    this.points = points;
    this.rotation = Math.random() * Math.PI * 2;
    this.rotationSpeed =
      enemyType === "fast"
        ? (Math.random() > 0.5 ? 1 : -1) * 3.2
        : enemyType === "armoured"
        ? (Math.random() > 0.5 ? 1 : -1) * 0.8
        : (Math.random() > 0.5 ? 1 : -1) * 1.6;
    this.active = true;
  }

  update(dt) {
    this.age += dt;
    this.rotation += this.rotationSpeed * dt;

    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 1) {
      const currentSpeed = this.baseSpeed * (1 + Math.sin(this.age * this.waveFreq) * this.waveAmp);
      const step = Math.min(currentSpeed * dt, dist);
      this.x += (dx / dist) * step;
      this.y += (dy / dist) * step;
    }
  }

  render(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);

    // Outer neon glow & polygon hull
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#0b132b";
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    for (let i = 0; i < this.sides; i++) {
      const a = (i / this.sides) * Math.PI * 2;
      const px = Math.cos(a) * this.radius;
      const py = Math.sin(a) * this.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner glowing core
    ctx.shadowBlur = 6;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius * 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Extra armoured plating ring for heavy targets
    if (this.enemyType === "armoured") {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.65, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Health indicator ring when damaged
    if (this.health < this.maxHealth) {
      const ratio = Math.max(0, this.health / this.maxHealth);
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
      ctx.restore();
    }
  }
}

class EnemySpawner {
  constructor(width, height, levelConfig = LEVELS[1]) {
    this.width = width;
    this.height = height;
    this.setLevel(levelConfig);
  }

  setLevel(levelConfig) {
    this.levelConfig = levelConfig;
    this.spawnInterval = levelConfig.spawnInterval;
    this.maxEnemies = levelConfig.maxEnemies;
    this.speedScale = levelConfig.speedScale;
    this.timer = 0.8;
  }

  update(dt, enemies) {
    this.timer -= dt;
    if (this.timer <= 0 && enemies.length < this.maxEnemies) {
      enemies.push(this._spawnEnemy());

      // Level 2+: occasional paired flanker for demanding multi-angle defense
      if (this.levelConfig.level >= 2 && enemies.length < this.maxEnemies && Math.random() < 0.3) {
        enemies.push(this._spawnEnemy(true));
      }

      this.timer = this.spawnInterval;
    }
  }

  _spawnEnemy(forceScout = false) {
    const margin = 28;
    const edge = Math.floor(Math.random() * 4); // 0: top, 1: right, 2: bottom, 3: left
    let x = 0;
    let y = 0;

    if (edge === 0) {
      x = Math.random() * this.width;
      y = -margin;
    } else if (edge === 1) {
      x = this.width + margin;
      y = Math.random() * this.height;
    } else if (edge === 2) {
      x = Math.random() * this.width;
      y = this.height + margin;
    } else {
      x = -margin;
      y = Math.random() * this.height;
    }

    const roll = Math.random();
    let archetype;

    if (forceScout) {
      archetype = { enemyType: "fast", radius: 13, speed: 135 * this.speedScale, health: 1, color: "#ff2a85", sides: 3, points: 175 };
    } else if (this.levelConfig.level >= 2) {
      archetype =
        roll < 0.35
          ? { enemyType: "normal", radius: 16, speed: 85 * this.speedScale, health: 1, color: "#00f0ff", sides: 6, points: 100 }
          : roll < 0.72
          ? { enemyType: "fast", radius: 13, speed: 135 * this.speedScale, health: 1, color: "#ff2a85", sides: 3, points: 175 }
          : { enemyType: "armoured", radius: 23, speed: 55 * this.speedScale, health: 3, color: "#a855f7", sides: 8, points: 400 };
    } else {
      archetype =
        roll < 0.65
          ? { enemyType: "normal", radius: 16, speed: 85 * this.speedScale, health: 1, color: "#00f0ff", sides: 6, points: 100 }
          : roll < 0.9
          ? { enemyType: "fast", radius: 13, speed: 135 * this.speedScale, health: 1, color: "#ff2a85", sides: 3, points: 175 }
          : { enemyType: "armoured", radius: 23, speed: 55 * this.speedScale, health: 3, color: "#a855f7", sides: 8, points: 400 };
    }

    return new Enemy({
      x,
      y,
      targetX: this.width / 2,
      targetY: this.height / 2,
      ...archetype,
    });
  }
}

class DefenseCannon {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.angle = -Math.PI / 2; // Pointing upward by default
    this.targetAngle = this.angle;
    this.rotationSpeed = 16; // Smooth angular tracking speed (rad/s factor)
    this.baseRadius = 26;
    this.barrelLength = 42;
    this.pulseTime = 0;

    // Firing & animation state
    this.fireCooldown = 0.22;
    this.cooldownTimer = 0;
    this.recoilOffset = 0;
    this.muzzleFlashTimer = 0;
  }

  setAngle(angle) {
    this.angle = angle;
    this.targetAngle = angle;
  }

  aimAt(targetX, targetY) {
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    if (dx === 0 && dy === 0) return;
    this.targetAngle = Math.atan2(dy, dx);
  }

  canFire() {
    return this.cooldownTimer <= 0;
  }

  fire() {
    this.cooldownTimer = this.fireCooldown;
    this.recoilOffset = 6;
    this.muzzleFlashTimer = 0.08;
    const muzzle = this.getMuzzlePosition();
    return new LaserBeam(muzzle.x, muzzle.y, this.angle);
  }

  getMuzzlePosition() {
    return {
      x: this.x + Math.cos(this.angle) * this.barrelLength,
      y: this.y + Math.sin(this.angle) * this.barrelLength,
    };
  }

  update(dt) {
    this.pulseTime += dt;
    if (this.cooldownTimer > 0) this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    if (this.recoilOffset > 0) this.recoilOffset = Math.max(0, this.recoilOffset - 36 * dt);

    // Shortest-path angular interpolation to prevent 360-degree wrap glitches
    const diff = Math.atan2(
      Math.sin(this.targetAngle - this.angle),
      Math.cos(this.targetAngle - this.angle)
    );
    const step = 1 - Math.exp(-this.rotationSpeed * dt);
    this.angle += diff * step;
  }

  render(ctx) {
    this.renderBody(ctx);
    this.renderBarrel(ctx);
  }

  renderBody(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    // Outer neon aura
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 14;

    // Metallic octagonal/circular base plate
    const baseGrad = ctx.createRadialGradient(-6, -6, 4, 0, 0, this.baseRadius);
    baseGrad.addColorStop(0, "#3b4c6b");
    baseGrad.addColorStop(0.55, "#1b2438");
    baseGrad.addColorStop(1, "#0d1322");

    ctx.fillStyle = baseGrad;
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, this.baseRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner armored ring
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, this.baseRadius - 7, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing energy core
    const corePulse = 0.7 + Math.sin(this.pulseTime * 4) * 0.25;
    ctx.fillStyle = `rgba(0, 240, 255, ${corePulse})`;
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  renderBarrel(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.translate(-this.recoilOffset, 0);

    // Metallic barrel housing
    const barrelGrad = ctx.createLinearGradient(0, -10, 0, 10);
    barrelGrad.addColorStop(0, "#1e293b");
    barrelGrad.addColorStop(0.5, "#475569");
    barrelGrad.addColorStop(1, "#0f172a");

    ctx.fillStyle = barrelGrad;
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(6, -8, this.barrelLength - 10, 16, 3);
    ctx.fill();
    ctx.stroke();

    // Neon energy conduit along barrel
    ctx.fillStyle = "#00f0ff";
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 8;
    ctx.fillRect(10, -2, this.barrelLength - 18, 4);

    // Muzzle emitter tip
    ctx.fillStyle = "#ff2a85";
    ctx.shadowColor = "#ff2a85";
    ctx.shadowBlur = 10;
    ctx.fillRect(this.barrelLength - 6, -5, 6, 10);

    // Muzzle flash animation
    if (this.muzzleFlashTimer > 0) {
      const flashAlpha = this.muzzleFlashTimer / 0.08;
      ctx.fillStyle = `rgba(230, 255, 255, ${flashAlpha})`;
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(this.barrelLength + 2, 0, 7 * flashAlpha + 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

class Game {
  constructor(canvas, ui = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = LOGICAL_WIDTH;
    this.height = LOGICAL_HEIGHT;

    this.state = GameState.INIT;
    this.score = 0;
    this.maxLives = 3;
    this.lives = this.maxLives;
    this.currentLevel = 1;
    this.levelKills = 0;
    this.levelTarget = LEVELS[1].targetKills;
    this.levelBannerTimer = 0;
    this.hasTimer = false;
    this.timeRemaining = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.sound = new SoundManager();
    this.input = new InputHandler(this.canvas, this.width, this.height);
    this.arena = new ArenaRenderer(this.width, this.height);
    this.spawner = new EnemySpawner(this.width, this.height, LEVELS[1]);
    this.ui = ui;

    // Entity collections prepared for upcoming mechanics
    this.entities = {
      cannon: new DefenseCannon(this.width / 2, this.height / 2),
      lasers: [],
      enemies: [],
      obstacles: [],
      particles: [],
    };

    this.lastTimestamp = 0;
    this.rafId = null;

    this._loop = this._loop.bind(this);
    this._handleResize = this._handleResize.bind(this);
    this._bindUI();
  }

  _bindUI() {
    if (this.ui.startBtn) {
      this.ui.startBtn.addEventListener("click", () => this.start());
    }
    if (this.ui.restartBtn) {
      this.ui.restartBtn.addEventListener("click", () => this.restart());
    }
    if (this.ui.continueBtn) {
      this.ui.continueBtn.addEventListener("click", () => this.nextLevel());
    }
    if (this.ui.pauseBtn) {
      this.ui.pauseBtn.addEventListener("click", () => this.togglePause());
    }
    if (this.ui.resumeBtn) {
      this.ui.resumeBtn.addEventListener("click", () => this.resume());
    }
    if (this.ui.pauseRestartBtn) {
      this.ui.pauseRestartBtn.addEventListener("click", () => this.restart());
    }
    if (this.ui.victoryRestartBtn) {
      this.ui.victoryRestartBtn.addEventListener("click", () => this.restart());
    }
    window.addEventListener("keydown", (e) => {
      if (e.code === "Escape" || e.code === "KeyP") {
        this.togglePause();
      }
    });
    if (this.ui.muteBtn) {
      this.ui.muteBtn.addEventListener("click", () => {
        const muted = this.sound.toggleMute();
        this.ui.muteBtn.textContent = muted ? "SFX: OFF" : "SFX: ON";
        this.ui.muteBtn.classList.toggle("muted", muted);
      });
    }
    window.addEventListener("resize", this._handleResize);
  }

  _handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  init() {
    this._handleResize();
    this.setState(GameState.MENU);
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this._loop);
  }

  setState(newState) {
    this.state = newState;
    if (this.ui.menuOverlay) {
      const showMenu = newState === GameState.MENU || newState === GameState.GAME_OVER;
      this.ui.menuOverlay.classList.toggle("hidden", !showMenu);
    }
    if (this.ui.levelCompleteOverlay) {
      this.ui.levelCompleteOverlay.classList.toggle("hidden", newState !== GameState.LEVEL_COMPLETE);
    }
    if (this.ui.pauseOverlay) {
      this.ui.pauseOverlay.classList.toggle("hidden", newState !== GameState.PAUSED);
    }
    if (this.ui.victoryOverlay) {
      this.ui.victoryOverlay.classList.toggle("hidden", newState !== GameState.VICTORY);
    }
    if (this.ui.gameHud) {
      const showHud = newState === GameState.PLAYING || newState === GameState.PAUSED;
      this.ui.gameHud.classList.toggle("hidden", !showHud);
    }
    if (this.ui.statusIndicator) {
      if (newState === GameState.GAME_OVER) {
        this.ui.statusIndicator.textContent = `GAME OVER • FINAL SCORE: ${String(this.score).padStart(6, "0")}`;
      } else if (newState === GameState.PLAYING) {
        this.ui.statusIndicator.textContent = "ACTIVE • DEFENSE SYSTEM ENGAGED";
      } else {
        this.ui.statusIndicator.textContent = "STANDBY • READY FOR DEPLOYMENT";
      }
    }
  }

  _updateScoreHUD() {
    if (this.ui.scoreValue) {
      this.ui.scoreValue.textContent = String(this.score).padStart(6, "0");
    }
  }

  _updateLivesHUD() {
    if (this.ui.livesValue) {
      this.ui.livesValue.textContent = `${this.lives} / ${this.maxLives}`;
    }
  }

  _updateLevelHUD() {
    if (this.ui.levelValue) {
      this.ui.levelValue.textContent = `LEVEL ${this.currentLevel}`;
    }
    if (this.ui.objectiveValue) {
      this.ui.objectiveValue.textContent =
        this.levelKills >= this.levelTarget
          ? "SECTOR CLEAR • NEXT LEVEL UNLOCKED"
          : `${this.levelKills} / ${this.levelTarget} TARGETS`;
    }
  }

  _updateTimerHUD() {
    const el = this.ui.timerValue;
    if (!el) return;

    if (!this.hasTimer) {
      el.classList.add("hidden");
      el.classList.remove("warning", "critical");
      return;
    }

    el.classList.remove("hidden");
    el.textContent = `${Math.max(0, this.timeRemaining).toFixed(1)}s`;
    el.classList.toggle("critical", this.timeRemaining <= 5);
    el.classList.toggle("warning", this.timeRemaining > 5 && this.timeRemaining <= 10);
  }

  addScore(points) {
    this.score += points;
    this._updateScoreHUD();
  }

  loseLife() {
    if (this.state !== GameState.PLAYING || this.lives <= 0) return;
    this.lives = Math.max(0, this.lives - 1);
    this._updateLivesHUD();
    if (this.lives <= 0) {
      this.triggerGameOver();
    }
  }

  triggerGameOver(reason = null) {
    this.hasTimer = false;
    this._updateTimerHUD();
    this.entities.lasers = [];
    this.entities.enemies = [];
    this.entities.obstacles = [];
    this.input.isFiring = false;
    this.setState(GameState.GAME_OVER);
    if (reason && this.ui.statusIndicator) {
      this.ui.statusIndicator.textContent = `${reason} • FINAL SCORE: ${String(this.score).padStart(6, "0")}`;
    }
  }

  pause() {
    if (this.state !== GameState.PLAYING) return;
    this.input.isFiring = false;
    this.setState(GameState.PAUSED);
  }

  resume() {
    if (this.state !== GameState.PAUSED) return;
    this.lastTimestamp = performance.now();
    this.setState(GameState.PLAYING);
  }

  togglePause() {
    if (this.state === GameState.PLAYING) {
      this.pause();
    } else if (this.state === GameState.PAUSED) {
      this.resume();
    }
  }

  triggerVictory() {
    this.hasTimer = false;
    this._updateTimerHUD();
    this.sound.playLevelComplete();
    this.entities.lasers = [];
    this.entities.enemies = [];
    this.entities.obstacles = [];
    this.input.isFiring = false;
    if (this.ui.vicScoreValue) {
      this.ui.vicScoreValue.textContent = String(this.score).padStart(6, "0");
    }
    if (this.ui.vicLivesValue) {
      this.ui.vicLivesValue.textContent = `${this.lives} / ${this.maxLives}`;
    }
    this.setState(GameState.VICTORY);
  }

  triggerLevelComplete() {
    if (this.currentLevel >= 2) {
      this.triggerVictory();
      return;
    }
    this.hasTimer = false;
    this._updateTimerHUD();
    this.sound.playLevelComplete();
    this.entities.lasers = [];
    this.entities.enemies = [];
    this.entities.obstacles = [];
    this.input.isFiring = false;
    if (this.ui.lcScoreValue) {
      this.ui.lcScoreValue.textContent = String(this.score).padStart(6, "0");
    }
    if (this.ui.lcLivesValue) {
      this.ui.lcLivesValue.textContent = `${this.lives} / ${this.maxLives}`;
    }
    this.setState(GameState.LEVEL_COMPLETE);
  }

  nextLevel() {
    const nextNum = this.currentLevel + 1;
    const config = LEVELS[nextNum] || LEVELS[2];
    this.currentLevel = config.level;
    this.levelKills = 0;
    this.levelTarget = config.targetKills;
    this.levelBannerTimer = 2.4;
    this.hasTimer = Boolean(config.timeLimit);
    this.timeRemaining = config.timeLimit || 0;
    this.entities.lasers = [];
    this.entities.enemies = [];
    this.entities.obstacles = [];
    this.entities.particles = [];

    if (this.currentLevel === 2) {
      const cx = this.width / 2;
      const cy = this.height / 2;
      this.entities.obstacles = [
        new ShiftingBarrier({ centerX: cx, centerY: cy, orbitRadius: 145, angle: 0, angularSpeed: 0.45, length: 68, phase: 0 }),
        new ShiftingBarrier({ centerX: cx, centerY: cy, orbitRadius: 145, angle: (Math.PI * 2) / 3, angularSpeed: 0.45, length: 68, phase: 2.1 }),
        new ShiftingBarrier({ centerX: cx, centerY: cy, orbitRadius: 145, angle: (Math.PI * 4) / 3, angularSpeed: 0.45, length: 68, phase: 4.2 }),
      ];
    }

    this.spawner.setLevel(config);
    this._updateScoreHUD();
    this._updateLivesHUD();
    this._updateLevelHUD();
    this._updateTimerHUD();
    this.setState(GameState.PLAYING);
  }

  start() {
    this.score = 0;
    this.lives = this.maxLives;
    this.currentLevel = 1;
    this.levelKills = 0;
    this.levelTarget = LEVELS[1].targetKills;
    this.levelBannerTimer = 0;
    this.hasTimer = false;
    this.timeRemaining = 0;
    this.entities.lasers = [];
    this.entities.enemies = [];
    this.entities.particles = [];
    this.spawner = new EnemySpawner(this.width, this.height, LEVELS[1]);
    this._updateScoreHUD();
    this._updateLivesHUD();
    this._updateLevelHUD();
    this._updateTimerHUD();
    this.setState(GameState.PLAYING);
  }

  restart() {
    this.score = 0;
    this.lives = this.maxLives;
    this.currentLevel = 1;
    this.levelKills = 0;
    this.levelTarget = LEVELS[1].targetKills;
    this.levelBannerTimer = 0;
    this.hasTimer = false;
    this.timeRemaining = 0;
    this._updateScoreHUD();
    this._updateLivesHUD();
    this._updateLevelHUD();
    this.arena = new ArenaRenderer(this.width, this.height);
    this.spawner = new EnemySpawner(this.width, this.height, LEVELS[1]);
    this.entities = {
      cannon: new DefenseCannon(this.width / 2, this.height / 2),
      lasers: [],
      enemies: [],
      obstacles: [],
      particles: [],
    };
    this.setState(GameState.MENU);
  }

  _loop(timestamp) {
    const deltaTime = Math.min((timestamp - this.lastTimestamp) / 1000, 0.1);
    this.lastTimestamp = timestamp;

    this.update(deltaTime);
    this.render(this.ctx);

    this.rafId = requestAnimationFrame(this._loop);
  }

  update(dt) {
    if (this.state === GameState.MENU) {
      this.arena.update(dt);
      this.entities.cannon?.update(dt);
      return;
    }

    if (this.state !== GameState.PLAYING) {
      return;
    }

    this.arena.update(dt);

    if (this.levelBannerTimer > 0) {
      this.levelBannerTimer = Math.max(0, this.levelBannerTimer - dt);
    }
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    if (this.hasTimer) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      this._updateTimerHUD();
      if (this.timeRemaining <= 0) {
        this.triggerGameOver("TIME EXPIRED • SECTOR 02 LOST");
        return;
      }
    }

    if (this.input.hasPointer) {
      this.entities.cannon?.aimAt(this.input.pointerX, this.input.pointerY);
    }

    if (this.input.isFiring && this.entities.cannon?.canFire()) {
      this.entities.lasers.push(this.entities.cannon.fire());
      this.sound.playLaser();
    }

    for (const obstacle of this.entities.obstacles) {
      obstacle.update(dt);
    }

    this.spawner.update(dt, this.entities.enemies);

    for (const enemy of this.entities.enemies) {
      enemy.update(dt);
    }

    this._handleLaserObstacleCollisions();
    this._handleLaserEnemyCollisions();
    this._handleEnemyDefenseZoneCollisions();

    this.entities.enemies = this.entities.enemies.filter((enemy) => enemy.active);

    this.entities.cannon?.update(dt);

    for (const laser of this.entities.lasers) {
      laser.update(dt, this.width, this.height);
    }
    this.entities.lasers = this.entities.lasers.filter((laser) => laser.active);

    for (const particle of this.entities.particles) {
      particle.update(dt);
    }
    this.entities.particles = this.entities.particles.filter((p) => p.active);
  }

  _triggerShake(intensity = 4, duration = 0.12) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  _spawnExplosion(x, y, color, count = 16) {
    const available = MAX_PARTICLES - this.entities.particles.length;
    const spawnCount = Math.min(count, Math.max(0, available));
    for (let i = 0; i < spawnCount; i++) {
      const speed = 60 + Math.random() * 190;
      const radius = 1.5 + Math.random() * 2.5;
      const life = 0.25 + Math.random() * 0.35;
      this.entities.particles.push(new Particle(x, y, color, speed, radius, life));
    }
  }

  _handleLaserObstacleCollisions() {
    if (this.entities.obstacles.length === 0) return;

    for (const laser of this.entities.lasers) {
      if (!laser.active) continue;

      for (const obstacle of this.entities.obstacles) {
        const { x1, y1, x2, y2 } = obstacle.getEndpoints();
        const hitRadius = obstacle.thickness / 2 + 3;
        const distSq = pointToSegmentDistSq(laser.x, laser.y, x1, y1, x2, y2);

        if (distSq <= hitRadius * hitRadius) {
          laser.active = false;
          this.sound.playHit();
          this._spawnExplosion(laser.x, laser.y, "#38bdf8", 6);
          break;
        }
      }
    }
  }

  _handleEnemyDefenseZoneCollisions() {
    const cannon = this.entities.cannon;
    if (!cannon) return;

    for (const enemy of this.entities.enemies) {
      if (!enemy.active) continue;

      const dx = enemy.x - cannon.x;
      const dy = enemy.y - cannon.y;
      const hitDist = cannon.baseRadius + enemy.radius;

      if (dx * dx + dy * dy <= hitDist * hitDist) {
        enemy.active = false;
        this.sound.playDamage();
        this._triggerShake(7, 0.2);
        this._spawnExplosion(enemy.x, enemy.y, "#ff2a85", 14);
        this.loseLife();
        if (this.state !== GameState.PLAYING) break;
      }
    }
  }

  _handleLaserEnemyCollisions() {
    for (const laser of this.entities.lasers) {
      if (!laser.active) continue;

      const tailX = laser.x - Math.cos(laser.angle) * laser.length;
      const tailY = laser.y - Math.sin(laser.angle) * laser.length;

      for (const enemy of this.entities.enemies) {
        if (!enemy.active) continue;

        const hitRadius = enemy.radius + 3;
        const distSq = pointToSegmentDistSq(enemy.x, enemy.y, tailX, tailY, laser.x, laser.y);

        if (distSq <= hitRadius * hitRadius) {
          laser.active = false;
          enemy.health -= 1;

          if (enemy.health <= 0) {
            enemy.active = false;
            this.addScore(enemy.points);
            this.levelKills += 1;
            this._updateLevelHUD();
            this.sound.playExplosion(enemy.enemyType === "armoured");
            this._triggerShake(enemy.enemyType === "armoured" ? 5 : 2.5, 0.1);
            this._spawnExplosion(enemy.x, enemy.y, enemy.color, 18);

            if (this.levelKills >= this.levelTarget) {
              this.triggerLevelComplete();
              return;
            }
          } else {
            this.sound.playHit();
            this._spawnExplosion(laser.x, laser.y, "#00f0ff", 6);
          }
          break;
        }
      }
    }
  }

  render(ctx) {
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    if (this.shakeTime > 0) {
      const mag = this.shakeIntensity * (this.shakeTime / 0.2);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Arena background, grid, and glowing boundaries
    this.arena.renderBackground(ctx);
    this.arena.renderArenaGrid(ctx);
    this.arena.renderBoundaries(ctx);

    // 2. Upcoming entity layers (obstacles -> enemies -> lasers -> cannon)
    for (const obstacle of this.entities.obstacles) {
      obstacle.render?.(ctx);
    }
    for (const enemy of this.entities.enemies) {
      enemy.render?.(ctx);
    }
    for (const laser of this.entities.lasers) {
      laser.render?.(ctx);
    }
    for (const particle of this.entities.particles) {
      particle.render?.(ctx);
    }
    this.entities.cannon?.render?.(ctx);

    if (this.levelBannerTimer > 0 && this.state === GameState.PLAYING) {
      const alpha = Math.min(1, this.levelBannerTimer / 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "bold 24px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#00f0ff";
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 14;
      ctx.fillText(`LEVEL ${this.currentLevel} // HOSTILE SURGE`, this.width / 2, 92);
      ctx.restore();
    }

    ctx.restore();
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    console.error("Failed to initialize: #game-canvas element not found.");
    return;
  }

  const game = new Game(canvas, {
    menuOverlay: document.getElementById("menu-overlay"),
    levelCompleteOverlay: document.getElementById("level-complete-overlay"),
    pauseOverlay: document.getElementById("pause-overlay"),
    victoryOverlay: document.getElementById("victory-overlay"),
    gameHud: document.getElementById("game-hud"),
    scoreValue: document.getElementById("score-value"),
    livesValue: document.getElementById("lives-value"),
    levelValue: document.getElementById("level-value"),
    objectiveValue: document.getElementById("objective-value"),
    timerValue: document.getElementById("timer-value"),
    lcScoreValue: document.getElementById("lc-score-value"),
    lcLivesValue: document.getElementById("lc-lives-value"),
    vicScoreValue: document.getElementById("vic-score-value"),
    vicLivesValue: document.getElementById("vic-lives-value"),
    startBtn: document.getElementById("btn-start"),
    restartBtn: document.getElementById("btn-restart"),
    continueBtn: document.getElementById("btn-continue"),
    pauseBtn: document.getElementById("btn-pause"),
    resumeBtn: document.getElementById("btn-resume"),
    pauseRestartBtn: document.getElementById("btn-pause-restart"),
    victoryRestartBtn: document.getElementById("btn-victory-restart"),
    muteBtn: document.getElementById("btn-mute"),
    statusIndicator: document.getElementById("status-indicator"),
  });

  game.init();
});
