"use strict";

/**
 * LASER DEFENDER (G0104)
 * Core game architecture, responsive logical arena, and layered rendering pipeline.
 */

const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 600;

const GameState = Object.freeze({
  INIT: "INIT",
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  GAME_OVER: "GAME_OVER",
});

class InputHandler {
  constructor() {
    this.keys = new Set();
    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });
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

class Game {
  constructor(canvas, ui = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = LOGICAL_WIDTH;
    this.height = LOGICAL_HEIGHT;

    this.state = GameState.INIT;
    this.input = new InputHandler();
    this.arena = new ArenaRenderer(this.width, this.height);
    this.ui = ui;

    // Entity collections prepared for upcoming mechanics
    this.entities = {
      cannon: null,
      lasers: [],
      enemies: [],
      obstacles: [],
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
    if (this.ui.statusIndicator) {
      this.ui.statusIndicator.textContent =
        newState === GameState.PLAYING
          ? "ACTIVE • DEFENSE SYSTEM ENGAGED"
          : "STANDBY • READY FOR DEPLOYMENT";
    }
  }

  start() {
    this.setState(GameState.PLAYING);
  }

  restart() {
    this.arena = new ArenaRenderer(this.width, this.height);
    this.entities = { cannon: null, lasers: [], enemies: [], obstacles: [] };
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
    this.arena.update(dt);
  }

  render(ctx) {
    ctx.clearRect(0, 0, this.width, this.height);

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
    this.entities.cannon?.render?.(ctx);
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
    startBtn: document.getElementById("btn-start"),
    restartBtn: document.getElementById("btn-restart"),
    statusIndicator: document.getElementById("status-indicator"),
  });

  game.init();
});
