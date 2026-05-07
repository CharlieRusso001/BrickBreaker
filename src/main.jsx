import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const STAGE = { width: 960, height: 620 };
const COOKIE_NAME = "brick_breaker_high_score";
const POWER_TYPES = ["wide", "multi", "slow", "laser", "life"];
const POWER_UP_STYLE = {
  wide: { fill: "#00d4ff", symbol: "#001216" },
  multi: { fill: "#ff2da8", symbol: "#ffffff" },
  slow: { fill: "#8cff2e", symbol: "#071000" },
  laser: { fill: "#ffd000", symbol: "#150f00" },
  life: { fill: "#ff3d3d", symbol: "#ffffff" },
};
const LEVEL_PATTERNS = [
  [
    "22222222222",
    "22222222222",
    "11111111111",
    "11111111111",
    "11111111111",
    "11111111111",
  ],
  [
    "..22...22..",
    ".2222.2222.",
    "22222222222",
    ".222222222.",
    "..2222222..",
    "...22222...",
    "....222....",
    ".....2.....",
  ],
  [
    ".222222222.",
    "2.........2",
    "2..2...2..2",
    "2..2...2..2",
    "2.........2",
    "2.2.....2.2",
    "2..22222..2",
    ".222222222.",
  ],
];

function getCookie(name) {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? Number.parseInt(match.split("=")[1], 10) || 0 : 0;
}

function setCookie(name, value) {
  const oneYear = 60 * 60 * 24 * 365;
  document.cookie = `${name}=${value}; max-age=${oneYear}; path=/; SameSite=Lax`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function createBricks(level) {
  const pattern = LEVEL_PATTERNS[level - 1] || LEVEL_PATTERNS[0];
  const cols = Math.max(...pattern.map((row) => row.length));
  const padding = 10;
  const width = 58;
  const height = 28;
  const left = (STAGE.width - cols * width - (cols - 1) * padding) / 2;
  const top = level === 1 ? 78 : 66;

  return pattern.flatMap((rowPattern, row) =>
    [...rowPattern].flatMap((cell, col) => {
      if (cell === ".") {
        return [];
      }

      const durability = Number.parseInt(cell, 10);
      const hp = Number.isNaN(durability) ? 1 : durability;
      return {
        x: left + col * (width + padding),
        y: top + row * (height + padding),
        width,
        height,
        hp,
        maxHp: hp,
      };
    }),
  );
}

function makeBall(x = STAGE.width / 2, y = STAGE.height - 92, speed = 430) {
  const angle = -Math.PI / 4 - Math.random() * Math.PI / 2;
  return {
    x,
    y,
    radius: 8,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    stuck: false,
  };
}

function initialGame() {
  return {
    status: "ready",
    score: 0,
    level: 1,
    lives: 3,
    paddle: {
      x: STAGE.width / 2 - 58,
      y: STAGE.height - 48,
      width: 116,
      height: 14,
      targetX: STAGE.width / 2 - 58,
    },
    balls: [makeBall()],
    bricks: createBricks(1),
    powerUps: [],
    lasers: [],
    effects: {
      wideUntil: 0,
      slowUntil: 0,
      laserUntil: 0,
    },
    message: "Press Space or tap to launch",
    lastShot: 0,
  };
}

function circleRectHit(ball, rect) {
  const nearestX = clamp(ball.x, rect.x, rect.x + rect.width);
  const nearestY = clamp(ball.y, rect.y, rect.y + rect.height);
  const dx = ball.x - nearestX;
  const dy = ball.y - nearestY;
  return dx * dx + dy * dy <= ball.radius * ball.radius;
}

function App() {
  const canvasRef = useRef(null);
  const gameRef = useRef(initialGame());
  const keysRef = useRef({ left: false, right: false });
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);
  const [snapshot, setSnapshot] = useState(gameRef.current);
  const [highScore, setHighScore] = useState(0);

  useEffect(() => {
    setHighScore(getCookie(COOKIE_NAME));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    function resizeCanvas() {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = STAGE.width * ratio;
      canvas.height = STAGE.height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
        keysRef.current.left = true;
      }
      if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
        keysRef.current.right = true;
      }
      if (event.code === "Space") {
        event.preventDefault();
        launchOrRestart();
      }
    };

    const onKeyUp = (event) => {
      if (event.code === "Space") {
        event.preventDefault();
      }
      if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
        keysRef.current.left = false;
      }
      if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
        keysRef.current.right = false;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    const frame = (time) => {
      const last = lastTimeRef.current || time;
      const dt = Math.min((time - last) / 1000, 0.033);
      lastTimeRef.current = time;
      updateGame(dt, time);
      drawGame();
      rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
    const interval = window.setInterval(() => {
      setSnapshot({ ...gameRef.current });
    }, 120);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.clearInterval(interval);
    };
  }, []);

  function updateHighScore(score) {
    setHighScore((current) => {
      if (score <= current) {
        return current;
      }
      setCookie(COOKIE_NAME, score);
      return score;
    });
  }

  function restartGame({ launch = false } = {}) {
    const freshGame = initialGame();
    if (launch) {
      freshGame.status = "playing";
      freshGame.message = "";
    }
    gameRef.current = freshGame;
    setSnapshot({ ...freshGame });
  }

  function launchOrRestart() {
    const game = gameRef.current;
    if (game.status === "gameover" || game.status === "won") {
      restartGame({ launch: true });
      return;
    }
    if (game.status === "ready" || game.status === "paused") {
      game.status = "playing";
      game.message = "";
      game.balls = game.balls.map((ball) => ({ ...ball, stuck: false }));
    }
  }

  function setPointerPaddle(clientX) {
    const canvas = canvasRef.current;
    const bounds = canvas.getBoundingClientRect();
    const scale = STAGE.width / bounds.width;
    const nextX = (clientX - bounds.left) * scale;
    const paddle = gameRef.current.paddle;
    paddle.targetX = clamp(nextX - paddle.width / 2, 12, STAGE.width - paddle.width - 12);
  }

  function resetAfterLifeLoss(game) {
    game.status = "ready";
    game.paddle.width = 116;
    game.paddle.x = STAGE.width / 2 - game.paddle.width / 2;
    game.paddle.targetX = game.paddle.x;
    game.balls = [makeBall()];
    game.powerUps = [];
    game.lasers = [];
    game.effects = { wideUntil: 0, slowUntil: 0, laserUntil: 0 };
    game.message = "Ball lost. Press Space or tap";
  }

  function nextLevel(game) {
    game.level += 1;
    game.status = "ready";
    game.bricks = createBricks(game.level);
    game.balls = [makeBall()];
    game.powerUps = [];
    game.lasers = [];
    game.effects = { wideUntil: 0, slowUntil: 0, laserUntil: 0 };
    game.message = `Level ${game.level}. Press Space or tap`;
  }

  function spawnPowerUp(game, brick) {
    if (Math.random() > 0.24) {
      return;
    }
    const type = POWER_TYPES[Math.floor(Math.random() * POWER_TYPES.length)];
    game.powerUps.push({
      type,
      x: brick.x + brick.width / 2 - 12,
      y: brick.y + brick.height / 2 - 12,
      width: 24,
      height: 24,
      vy: 126,
    });
  }

  function applyPowerUp(game, type, now) {
    if (type === "wide") {
      game.effects.wideUntil = now + 11000;
      game.paddle.width = 172;
    }
    if (type === "slow") {
      game.effects.slowUntil = now + 9000;
    }
    if (type === "laser") {
      game.effects.laserUntil = now + 10000;
    }
    if (type === "life") {
      game.lives = Math.min(game.lives + 1, 6);
    }
    if (type === "multi") {
      const extras = game.balls.slice(0, 2).flatMap((ball) => [
        { ...ball, vx: -Math.abs(ball.vx || 320), vy: -Math.abs(ball.vy || 360) },
        { ...ball, vx: Math.abs(ball.vx || 320), vy: -Math.abs(ball.vy || 360) },
      ]);
      game.balls = [...game.balls, ...extras].slice(0, 6);
    }
    game.score += 75;
    updateHighScore(game.score);
  }

  function updateGame(dt, now) {
    const game = gameRef.current;
    const paddle = game.paddle;
    const active = game.status === "playing";
    const targetWidth = game.effects.wideUntil > now ? 172 : 116;
    paddle.width += (targetWidth - paddle.width) * Math.min(1, dt * 12);

    if (keysRef.current.left) {
      paddle.targetX -= 620 * dt;
    }
    if (keysRef.current.right) {
      paddle.targetX += 620 * dt;
    }

    paddle.targetX = clamp(paddle.targetX, 12, STAGE.width - paddle.width - 12);
    paddle.x += (paddle.targetX - paddle.x) * Math.min(1, dt * 16);

    if (!active) {
      game.balls.forEach((ball) => {
        ball.x = paddle.x + paddle.width / 2;
        ball.y = paddle.y - 12;
      });
      return;
    }

    if (game.effects.laserUntil > now && now - game.lastShot > 420) {
      game.lastShot = now;
      game.lasers.push(
        { x: paddle.x + 16, y: paddle.y - 12, width: 4, height: 18, vy: -640 },
        { x: paddle.x + paddle.width - 20, y: paddle.y - 12, width: 4, height: 18, vy: -640 },
      );
    }

    const slowFactor = game.effects.slowUntil > now ? 0.72 : 1;

    game.balls = game.balls
      .map((ball) => {
        const next = { ...ball };
        next.x += next.vx * dt * slowFactor;
        next.y += next.vy * dt * slowFactor;

        if (next.x - next.radius < 0) {
          next.x = next.radius;
          next.vx = Math.abs(next.vx);
        }
        if (next.x + next.radius > STAGE.width) {
          next.x = STAGE.width - next.radius;
          next.vx = -Math.abs(next.vx);
        }
        if (next.y - next.radius < 0) {
          next.y = next.radius;
          next.vy = Math.abs(next.vy);
        }

        if (circleRectHit(next, paddle) && next.vy > 0) {
          const impact = (next.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2);
          const speed = Math.min(680, Math.hypot(next.vx, next.vy) + 10);
          next.vx = impact * speed * 0.85;
          next.vy = -Math.sqrt(Math.max(120000, speed * speed - next.vx * next.vx));
          next.y = paddle.y - next.radius - 1;
        }

        for (const brick of game.bricks) {
          if (brick.hp > 0 && circleRectHit(next, brick)) {
            brick.hp -= 1;
            game.score += 25 + brick.maxHp * 10;
            updateHighScore(game.score);
            const centerX = brick.x + brick.width / 2;
            const centerY = brick.y + brick.height / 2;
            if (Math.abs(next.x - centerX) > brick.width / 2) {
              next.vx *= -1;
            } else {
              next.vy *= -1;
            }
            if (brick.hp <= 0) {
              spawnPowerUp(game, brick);
            }
            break;
          }
        }

        return next;
      })
      .filter((ball) => ball.y - ball.radius < STAGE.height + 20);

    game.lasers.forEach((laser) => {
      laser.y += laser.vy * dt;
      for (const brick of game.bricks) {
        const hit =
          brick.hp > 0 &&
          laser.x < brick.x + brick.width &&
          laser.x + laser.width > brick.x &&
          laser.y < brick.y + brick.height &&
          laser.y + laser.height > brick.y;
        if (hit) {
          brick.hp -= 1;
          laser.hit = true;
          game.score += 35;
          updateHighScore(game.score);
          if (brick.hp <= 0) {
            spawnPowerUp(game, brick);
          }
          break;
        }
      }
    });
    game.lasers = game.lasers.filter((laser) => !laser.hit && laser.y + laser.height > 0);

    game.powerUps.forEach((powerUp) => {
      powerUp.y += powerUp.vy * dt;
      const caught =
        powerUp.x < paddle.x + paddle.width &&
        powerUp.x + powerUp.width > paddle.x &&
        powerUp.y < paddle.y + paddle.height &&
        powerUp.y + powerUp.height > paddle.y;
      if (caught) {
        powerUp.caught = true;
        applyPowerUp(game, powerUp.type, now);
      }
    });
    game.powerUps = game.powerUps.filter(
      (powerUp) => !powerUp.caught && powerUp.y < STAGE.height + 40,
    );

    if (game.balls.length === 0) {
      game.lives -= 1;
      if (game.lives <= 0) {
        game.status = "gameover";
        game.message = "Game over. Press Space or tap";
        updateHighScore(game.score);
      } else {
        resetAfterLifeLoss(game);
      }
    }

    if (game.bricks.every((brick) => brick.hp <= 0)) {
      if (game.level >= LEVEL_PATTERNS.length) {
        game.status = "won";
        game.message = "You cleared the board. Press Space or tap";
        updateHighScore(game.score);
      } else {
        nextLevel(game);
      }
    }
  }

  function drawGame() {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const game = gameRef.current;

    ctx.clearRect(0, 0, STAGE.width, STAGE.height);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);

    ctx.strokeStyle = "rgba(255,255,255,0.065)";
    ctx.lineWidth = 1;
    for (let x = 0; x < STAGE.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(
        x + 26,
        STAGE.height * 0.22,
        x - 24,
        STAGE.height * 0.66,
        x + 18,
        STAGE.height,
      );
      ctx.stroke();
    }
    for (let y = 34; y < STAGE.height; y += 46) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        STAGE.width * 0.24,
        y - 22,
        STAGE.width * 0.68,
        y + 22,
        STAGE.width,
        y - 8,
      );
      ctx.stroke();
    }

    game.bricks.forEach((brick) => {
      if (brick.hp <= 0) {
        return;
      }
      const durable = brick.maxHp > 1;
      ctx.strokeStyle = durable ? "#ff3030" : "rgba(255,255,255,0.88)";
      ctx.lineWidth = durable ? 2.5 : 1.5;
      ctx.strokeRect(brick.x + 0.5, brick.y + 0.5, brick.width - 1, brick.height - 1);
      if (brick.hp < brick.maxHp) {
        ctx.strokeStyle = durable ? "rgba(255,48,48,0.45)" : "rgba(255,255,255,0.35)";
        ctx.lineWidth = 1;
        ctx.strokeRect(brick.x + 6.5, brick.y + 6.5, brick.width - 13, brick.height - 13);
      }
    });

    ctx.shadowColor = "rgba(255,255,255,0.6)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#ffffff";
    game.balls.forEach((ball) => {
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(game.paddle.x, game.paddle.y, game.paddle.width, game.paddle.height);

    game.lasers.forEach((laser) => {
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 8;
      ctx.fillRect(laser.x, laser.y, laser.width, laser.height);
      ctx.shadowBlur = 0;
    });

    game.powerUps.forEach((powerUp) => {
      const style = POWER_UP_STYLE[powerUp.type];
      ctx.fillStyle = style.fill;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.shadowColor = style.fill;
      ctx.shadowBlur = 12;
      ctx.fillRect(powerUp.x, powerUp.y, powerUp.width, powerUp.height);
      ctx.strokeRect(powerUp.x + 0.5, powerUp.y + 0.5, powerUp.width - 1, powerUp.height - 1);
      ctx.shadowBlur = 0;
      drawPowerUpSymbol(ctx, powerUp);
    });

    if (game.message) {
      ctx.fillStyle = "rgba(0,0,0,0.72)";
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
      ctx.fillStyle = "#ffffff";
      ctx.font = "200 34px Outfit, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(game.message, STAGE.width / 2, STAGE.height / 2);
    }
  }

  const activeEffects = [
    snapshot.effects?.wideUntil > performance.now() && "Wide paddle",
    snapshot.effects?.slowUntil > performance.now() && "Slow ball",
    snapshot.effects?.laserUntil > performance.now() && "Laser",
  ].filter(Boolean);

  return (
    <main className="app-shell">
      <section className="game-layout" aria-label="Brick Breaker game">
        <div className="top-bar">
          <div>
            <h1>Brick Breaker</h1>
          </div>
          <div className="stats" aria-label="Game stats">
            <span>Score {snapshot.score}</span>
            <span>High {highScore}</span>
            <span>Lives {snapshot.lives}</span>
            <span>Level {snapshot.level}</span>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          className="game-canvas"
          width={STAGE.width}
          height={STAGE.height}
          onMouseMove={(event) => setPointerPaddle(event.clientX)}
          onPointerMove={(event) => {
            if (event.pointerType !== "mouse" || event.buttons === 1) {
              setPointerPaddle(event.clientX);
            }
          }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId);
            setPointerPaddle(event.clientX);
            launchOrRestart();
          }}
          onPointerUp={(event) => {
            event.currentTarget.releasePointerCapture?.(event.pointerId);
          }}
          aria-label="Brick Breaker play field"
          role="img"
        />

        <div className="control-row">
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.blur();
              launchOrRestart();
            }}
          >
            {snapshot.status === "playing" ? "Playing" : "Start"}
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.blur();
              restartGame();
            }}
          >
            Reset
          </button>
          <p>{activeEffects.length ? activeEffects.join(" / ") : "Arrow keys, A/D, mouse, or touch"}</p>
        </div>
      </section>
    </main>
  );
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawPowerUpSymbol(ctx, powerUp) {
  const style = POWER_UP_STYLE[powerUp.type];
  const x = powerUp.x;
  const y = powerUp.y;
  const w = powerUp.width;
  const h = powerUp.height;
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.save();
  ctx.strokeStyle = style.symbol;
  ctx.fillStyle = style.symbol;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "square";
  ctx.lineJoin = "miter";

  if (powerUp.type === "wide") {
    ctx.beginPath();
    ctx.moveTo(x + 5, cy);
    ctx.lineTo(x + w - 5, cy);
    ctx.moveTo(x + 5, cy);
    ctx.lineTo(x + 9, cy - 4);
    ctx.moveTo(x + 5, cy);
    ctx.lineTo(x + 9, cy + 4);
    ctx.moveTo(x + w - 5, cy);
    ctx.lineTo(x + w - 9, cy - 4);
    ctx.moveTo(x + w - 5, cy);
    ctx.lineTo(x + w - 9, cy + 4);
    ctx.stroke();
  }

  if (powerUp.type === "multi") {
    ctx.beginPath();
    ctx.arc(cx - 3.5, cy - 3.5, 3, 0, Math.PI * 2);
    ctx.arc(cx + 4.5, cy + 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy + 5.5);
    ctx.lineTo(cx + 7, cy - 6);
    ctx.stroke();
  }

  if (powerUp.type === "slow") {
    ctx.beginPath();
    ctx.arc(cx, cy, 7, -Math.PI / 2, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - 5.5);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 5.5, cy);
    ctx.stroke();
  }

  if (powerUp.type === "laser") {
    const bolt = new Path2D(
      `M ${x + 14} ${y + 3} L ${x + 7} ${y + 13} L ${x + 12} ${y + 13} L ${x + 9} ${y + 21} L ${x + 18} ${y + 10} L ${x + 13} ${y + 10} Z`,
    );
    ctx.fill(bolt);
  }

  if (powerUp.type === "life") {
    const heart = new Path2D();
    heart.moveTo(cx, y + 19);
    heart.bezierCurveTo(x + 4, y + 12, x + 5, y + 5, cx - 1.5, y + 7);
    heart.bezierCurveTo(cx - 0.5, y + 4, x + 19, y + 5, cx, y + 19);
    ctx.fill(heart);
  }

  ctx.restore();
}

createRoot(document.getElementById("root")).render(<App />);
