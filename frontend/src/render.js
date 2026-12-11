import { TILE, sprites, weapons, silhouette, HERO_COLORS } from "./sprites.js";

const SCALE = 3;
const LIGHT = 6;
const VIEW = { w: 16, h: 11 };
const STAGGER = 170;
const HAND = { hero: [12, 10], goblin: [13, 11] };

const same = (a, b) => a.x === b.x && a.y === b.y;

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  const shade = document.createElement("canvas");
  const sctx = shade.getContext("2d");
  let view = VIEW;
  resize();

  function resize() {
    canvas.width = shade.width = view.w * TILE * SCALE;
    canvas.height = shade.height = view.h * TILE * SCALE;
  }

  let game = null;
  let focus = 0;
  let aiming = false;
  let camera = { x: 0, y: 0 };
  let floorKey = "";
  let explored = new Set();
  const shown = new Map();
  let effects = [];
  const dying = new Map();
  let shake = { until: 0, power: 0 };

  function setGame(next, follow) {
    const prev = game;
    game = next;
    focus = follow;
    const key = `${next.id}:${next.depth}`;
    if (key !== floorKey) {
      floorKey = key;
      view = next.mode === "pvp" ? { w: next.width, h: next.height } : VIEW;
      resize();
      explored = new Set();
      shown.clear();
      dying.clear();
      effects = [];
      camera = cameraTarget(game.heroes[focus].pos);
      return;
    }
    if (!prev || next.moves <= prev.moves) return;

    const now = performance.now();
    next.fx.forEach((fx, i) => {
      const start = now + i * STAGGER;
      effects.push({ ...fx, start });
      if (fx.type === "blast") shake = { until: start + 350, power: 4 };
      if (fx.type === "damage" && same(fx.at, next.heroes[focus].pos) && fx.amount > 0)
        shake = { until: start + 250, power: 3 };
      if (fx.type === "damage")
        next.monsters.forEach((m, j) => {
          if (m.hp === 0 && prev.monsters[j]?.hp > 0 && same(m.pos, fx.at)) dying.set(j, start);
        });
    });
  }

  function cameraTarget(p) {
    const clamp = (v, max) => Math.max(0, Math.min(max, v));
    return { x: clamp(p.x + 0.5 - view.w / 2, game.width - view.w), y: clamp(p.y + 0.5 - view.h / 2, game.height - view.h) };
  }

  const lit = (x, y) =>
    game.mode === "pvp" ||
    game.heroes.some((h) => h.hp > 0 && Math.hypot(h.pos.x - x, h.pos.y - y) <= LIGHT);
  const walkable = (x, y) => x >= 0 && y >= 0 && x < game.width && y < game.height && game.tiles[y * game.width + x];

  function ease(key, pos, dt) {
    const cur = shown.get(key) ?? { ...pos };
    const k = Math.min(1, dt * 14);
    cur.x += (pos.x - cur.x) * k;
    cur.y += (pos.y - cur.y) * k;
    shown.set(key, cur);
    return cur;
  }

  function draw(sprite, x, y, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x * TILE, y * TILE);
    ctx.globalAlpha = 1;
  }

  function active(time, type, duration, match) {
    return effects
      .filter((e) => e.type === type && match(e) && time >= e.start && time < e.start + duration)
      .map((e) => ({ e, k: (time - e.start) / duration }));
  }

  function drawCreature(sprite, real, p, y, time, weapon, hand) {
    let dx = 0, dy = 0, swing = 0;
    for (const { e, k } of active(time, "lunge", 220, (e) => same(e.from, real))) {
      const push = Math.sin(Math.PI * k) * 0.45;
      dx += (e.to.x - e.from.x) * push;
      dy += (e.to.y - e.from.y) * push;
      swing = Math.sin(Math.PI * k) * 1.4;
    }
    const hits = active(time, "damage", 260, (e) => same(e.at, real));
    if (hits.length) dx += Math.sin(time / 18) * 0.06;
    const x = p.x + dx, yy = y + dy;
    draw(sprite, x, yy);
    if (weapon) drawWeapon(weapon, x, yy, hand, swing);
    for (const { k } of hits) draw(silhouette(sprite), x, yy, 1 - k);
  }

  function drawWeapon(name, x, y, hand, swing) {
    const { sprite, grip } = weapons[name];
    ctx.save();
    ctx.translate(x * TILE + hand[0], y * TILE + hand[1]);
    if (name !== "bow") ctx.rotate(swing - 0.15);
    ctx.drawImage(sprite, -grip[0], -grip[1]);
    ctx.restore();
  }

  function frame(time, dt) {
    if (!game) return;
    const { width: w, height: h, tiles } = game;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) if (lit(x, y)) explored.add(y * w + x);
    effects = effects.filter((e) => time < e.start + 1000);

    const heroPos = ease(`h${focus}`, game.heroes[focus].pos, 0);
    const target = cameraTarget(heroPos);
    camera.x += (target.x - camera.x) * Math.min(1, dt * 8);
    camera.y += (target.y - camera.y) * Math.min(1, dt * 8);
    const jolt = time < shake.until ? shake.power : 0;
    const px = Math.round(camera.x * TILE * SCALE + (Math.random() - 0.5) * jolt * 2);
    const py = Math.round(camera.y * TILE * SCALE + (Math.random() - 0.5) * jolt * 2);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#07050b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(SCALE, 0, 0, SCALE, -px, -py);
    ctx.imageSmoothingEnabled = false;

    const look = sprites.themes[game.mode];
    for (const i of explored) {
      const x = i % w, y = (i / w) | 0;
      if (tiles[i]) {
        const v = (x * 7 + y * 13 + x * y) % 11;
        draw(look.floors[v === 0 ? 3 : v % 3], x, y);
      } else if (tiles[i + w]) {
        draw(game.mode === "pvp" && x % 4 === 1 ? look.banner : look.wallFace, x, y);
      } else {
        draw(look.wallTop, x, y);
      }
    }
    const { stairs } = game;
    if (stairs && explored.has(stairs.y * w + stairs.x)) draw(sprites.stairs, stairs.x, stairs.y);

    const me = game.heroes[focus];
    if (aiming && me.weapon === "bow") drawAimLanes(me.pos, time);

    const bob = (phase) => Math.round(Math.sin(time / 260 + phase) * 0.6) / TILE;

    for (const item of game.items) {
      if (!lit(item.pos.x, item.pos.y)) continue;
      const sprite = sprites[item.kind] ?? weapons[item.kind].sprite;
      draw(sprite, item.pos.x, item.pos.y + bob(item.pos.x));
    }

    game.monsters.forEach((m, i) => {
      const p = ease(`m${i}`, m.pos, dt);
      if (!lit(m.pos.x, m.pos.y)) return;
      if (m.hp === 0) {
        const at = dying.get(i);
        if (at === undefined || time > at + 500) return;
        const k = Math.max(0, (time - at) / 500);
        draw(sprites[m.kind], p.x, p.y, 1 - k);
        if (time >= at) draw(silhouette(sprites[m.kind]), p.x, p.y, 1 - k);
        return;
      }
      const weapon = m.kind === "goblin" ? "bow" : null;
      drawCreature(sprites[m.kind], m.pos, p, p.y + bob(i * 2), time, weapon, HAND.goblin);
    });

    const heroes = game.heroes.map((hero, i) => ({ hero, i, p: ease(`h${i}`, hero.pos, dt) }));
    for (const { hero, i, p } of heroes) if (hero.hp === 0) draw(sprites.heroes[i], p.x, p.y, 0.35);
    for (const { hero, i, p } of heroes)
      if (hero.hp > 0) drawCreature(sprites.heroes[i], hero.pos, p, p.y + bob(i), time, hero.weapon, HAND.hero);

    if (game.status === "playing") {
      const p = shown.get(`h${game.turn}`);
      const lift = Math.abs(Math.sin(time / 200)) * 2;
      ctx.fillStyle = HERO_COLORS[game.turn].P;
      const cx = p.x * TILE + 8, cy = p.y * TILE - 3 - lift;
      ctx.beginPath();
      ctx.moveTo(cx - 3, cy - 3);
      ctx.lineTo(cx + 3, cy - 3);
      ctx.lineTo(cx, cy + 1);
      ctx.fill();
    }

    drawLight(time, px, py);
    ctx.setTransform(SCALE, 0, 0, SCALE, -px, -py);
    drawEffects(time);
  }

  function drawAimLanes(from, time) {
    ctx.fillStyle = `rgba(255,179,77,${0.18 + Math.sin(time / 150) * 0.06})`;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let k = 1; k <= 6 && walkable(from.x + dx * k, from.y + dy * k); k++)
        ctx.fillRect((from.x + dx * k) * TILE + 5, (from.y + dy * k) * TILE + 5, 6, 6);
    }
  }

  function drawEffects(time) {
    for (const { e, k } of active(time, "arrow", 160, () => true)) {
      const x = (e.from.x + (e.to.x - e.from.x) * k + 0.5) * TILE;
      const y = (e.from.y + (e.to.y - e.from.y) * k + 0.5) * TILE;
      const ang = Math.atan2(e.to.y - e.from.y, e.to.x - e.from.x);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = "#d8d0c0";
      ctx.fillRect(-6, -0.5, 9, 1);
      ctx.fillStyle = "#eef3fa";
      ctx.fillRect(3, -1.5, 2, 3);
      ctx.fillStyle = "#c8323c";
      ctx.fillRect(-7, -1.5, 2, 3);
      ctx.restore();
    }

    for (const { e, k } of active(time, "blast", 500, () => true)) {
      const cx = (e.at.x + 0.5) * TILE, cy = (e.at.y + 0.5) * TILE;
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 2.6 * TILE * (0.3 + k));
      g.addColorStop(0, `rgba(255,240,160,${1 - k})`);
      g.addColorStop(0.5, `rgba(255,122,61,${0.8 * (1 - k)})`);
      g.addColorStop(1, "rgba(255,80,40,0)");
      ctx.fillStyle = g;
      ctx.fillRect(cx - 3 * TILE * 1.3, cy - 3 * TILE * 1.3, 6 * TILE * 1.3, 6 * TILE * 1.3);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = `rgba(255,200,90,${1 - k})`;
      for (let s = 0; s < 14; s++) {
        const a = (s / 14) * Math.PI * 2, r = (0.3 + k * 2.3) * TILE * (0.8 + (s % 3) * 0.15);
        ctx.fillRect(cx + Math.cos(a) * r - 1, cy + Math.sin(a) * r - 1, 2, 2);
      }
    }

    for (const { e, k } of active(time, "heal", 900, () => true)) {
      ctx.fillStyle = `rgba(120,255,150,${1 - k})`;
      for (let s = 0; s < 5; s++)
        ctx.fillRect((e.at.x + 0.2 + s * 0.15) * TILE, (e.at.y + 0.9 - k * (0.6 + (s % 2) * 0.4)) * TILE, 1, 2);
    }

    ctx.font = '6px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#140f1d";
    const label = (text, color, at, k) => {
      const x = (at.x + 0.5) * TILE, y = (at.y - 0.1 - k * 0.7) * TILE;
      ctx.globalAlpha = Math.min(1, 2 - k * 2);
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      ctx.globalAlpha = 1;
    };
    for (const { e, k } of active(time, "damage", 900, () => true)) {
      if (e.amount > 0) label(`-${e.amount}`, "#ff5a6a", e.at, k);
      else if (e.blocked > 0) label("block", "#7cc7ff", e.at, k);
    }
    for (const { e, k } of active(time, "heal", 900, () => true)) label(`+${e.amount}`, "#6be38a", e.at, k);
  }

  function drawArenaLight() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const cx = canvas.width / 2, cy = canvas.height / 2;
    const g = ctx.createRadialGradient(cx, cy, canvas.height * 0.35, cx, cy, canvas.width * 0.62);
    g.addColorStop(0, "rgba(10,6,4,0)");
    g.addColorStop(1, "rgba(10,6,4,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function drawLight(time, px, py) {
    if (game.mode === "pvp") return drawArenaLight();
    const { width: w } = game;
    const t = TILE * SCALE;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = "source-over";
    sctx.fillStyle = "#07050b";
    sctx.fillRect(0, 0, shade.width, shade.height);
    sctx.setTransform(1, 0, 0, 1, -px, -py);
    sctx.globalCompositeOperation = "destination-out";
    sctx.fillStyle = "rgba(0,0,0,0.5)";
    for (const i of explored) sctx.fillRect((i % w) * t, ((i / w) | 0) * t, t, t);

    const torches = game.heroes
      .map((hero, i) => ({ hero, p: shown.get(`h${i}`), i }))
      .filter(({ hero, p }) => hero.hp > 0 && p);
    for (const { p, i } of torches) {
      const flicker = 1 + Math.sin(time / 90 + i * 3) * 0.03 + Math.sin(time / 37 + i) * 0.02;
      const cx = (p.x + 0.5) * t, cy = (p.y + 0.5) * t, r = LIGHT * t * flicker;
      const g = sctx.createRadialGradient(cx, cy, t * 0.5, cx, cy, r);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(0.6, "rgba(0,0,0,0.75)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      sctx.fillStyle = g;
      sctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(shade, 0, 0);
    ctx.setTransform(1, 0, 0, 1, -px, -py);

    ctx.globalCompositeOperation = "lighter";
    for (const { p } of torches) {
      const cx = (p.x + 0.5) * t, cy = (p.y + 0.5) * t, r = LIGHT * t * 0.8;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, "rgba(255,150,60,0.16)");
      g.addColorStop(1, "rgba(255,150,60,0)");
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  let last = performance.now();
  requestAnimationFrame(function loop(time) {
    frame(time, (time - last) / 1000);
    last = time;
    requestAnimationFrame(loop);
  });

  return {
    setGame,
    setAiming: (on) => (aiming = on),
  };
}
