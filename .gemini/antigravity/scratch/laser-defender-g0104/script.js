"use strict";

/**
 * LASER DEFENDER (G0104)
 * Core game architecture, animated arcade background, and main menu controls.
 */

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

class StarfieldBackground {
  constructor(width, height, starCount = 90) {
    this.width = width;
    this.height = height;
    this.gridOffset = 0;
    this.stars = Array.from({ length: starCount }, () => this._createStar(true));
  }

  _createStar(randomY = false) {
    const layer = Math.random();
    return {
      x: Math.random() * this.width,
      y: randomY ? Math.random() * this.height : -4,
      radius: layer < 0.6 ? 1 : layer < 0.9 ? 1.6 : 2.2,
      speed: 20 + layer * 85,
      alpha: 0.35 + layer * 0.65,
      hue: Math.random() > 0.85 ? "#ff2a85" : "#00f0ff",
    };
  }

  update(dt) {
    this.gridOffset = (this.gridOffset + 35 * dt) % 40;

    for (const star of this.stars) {
      star.y += star.speed * dt;
      if (star.y > this.height + 4) {
        Object.assign(star, this._createStar(false));
      }
    }
  }

  render(ctx) {
    // Deep space gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, "#050814");
    bgGrad.addColorStop(1, "#0a1128");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle animated cyber grid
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
}

class Game {
  constructor(canvas, ui = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = canvas.width;
    this.height = canvas.height;

    this.state = GameState.INIT;
    this.input = new InputHandler();
    this.background = new StarfieldBackground(this.width, this.height);
    this.ui = ui;

    this.lastTimestamp = 0;
    this.rafId = null;

    this._loop = this._loop.bind(this);
    this._bindUI();
  }

  _bindUI() {
    if (this.ui.startBtn) {
      this.ui.startBtn.addEventListener("click", () => this.start());
    }
    if (this.ui.restartBtn) {
      this.ui.restartBtn.addEventListener("click", () => this.restart());
    }
  }

  init() {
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
    this.background = new StarfieldBackground(this.width, this.height);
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
    this.background.update(dt);
  }

  render(ctx) {
    ctx.clearRect(0, 0, this.width, this.height);
    this.background.render(ctx);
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
