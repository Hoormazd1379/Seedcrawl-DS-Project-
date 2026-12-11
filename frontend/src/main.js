import { api, me } from "./api.js";
import { createRenderer } from "./render.js";
import { sprites, weapons, HERO_COLORS } from "./sprites.js";

const $ = (id) => document.getElementById(id);
const renderer = createRenderer($("board"));
const FLOORS = 5;

let game = null;
let busy = false;
let pollTimer = null;
let aiming = false;

const ERRORS = {
  notYourTurn: "Not your turn yet.",
  blocked: "Something is in the way.",
  full: "That party is full (4 heroes max).",
  notFound: "No dungeon with that room number.",
  notInLobby: "That party already set off.",
  alreadyJoined: "You're already in this party.",
  badName: "Pick a name (1-16 characters).",
  noBow: "You need a bow to shoot. Find one in the dungeon!",
  notHost: "Only the host can close the room while the game is on.",
};
const message = (err) => ERRORS[err.message] ?? err.message;

const portrait = (sprite) => {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  c.getContext("2d").drawImage(sprite, 0, 0);
  return c;
};
[...sprites.heroes, sprites.slime, sprites.skeleton].forEach((s) => $("cast").append(portrait(s)));

$("name").value = localStorage.getItem("seedcrawl-name") ?? "";
$("room").value = location.hash.slice(1);

function parseSeed(text) {
  if (!text.trim()) return null;
  const n = Number(text.trim());
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) throw new Error("Seed must be a number between 0 and 4294967295.");
  return n;
}

async function enter(action) {
  const name = $("name").value.trim();
  localStorage.setItem("seedcrawl-name", name);
  $("title-error").textContent = "";
  for (const b of document.querySelectorAll("#lobby-form button")) b.disabled = true;
  try {
    show(await action(name));
    $("title").classList.add("hidden");
    $("play").classList.remove("hidden");
    clearInterval(pollTimer);
    pollTimer = setInterval(poll, 1000);
  } catch (err) {
    $("title-error").textContent = message(err);
  } finally {
    for (const b of document.querySelectorAll("#lobby-form button")) b.disabled = false;
  }
}

$("create").onclick = () => enter((name) => api.create(name, parseSeed($("seed").value)));
$("join").onclick = () => enter((name) => api.join($("room").value, name));

if (location.hash.length > 1) {
  api.get(location.hash.slice(1)).then((g) => {
    if (g?.heroes.some((h) => h.owner === me)) enter(async () => g);
  });
}

function leave(note = "") {
  clearInterval(pollTimer);
  game = null;
  setAiming(false);
  history.replaceState(null, "", location.pathname + location.search);
  $("play").classList.add("hidden");
  $("title").classList.remove("hidden");
  $("title-error").textContent = note;
}

const canClose = (g) =>
  g.heroes[0].owner === me || ((g.status === "won" || g.status === "lost") && g.heroes.some((h) => h.owner === me));

async function closeRoom() {
  if (!confirm("Close this room for everyone in it?")) return;
  try {
    await api.close(game.id);
    leave("Room closed.");
  } catch (err) {
    toast(message(err));
  }
}

function show(next) {
  if (game && next.id === game.id && next.moves < game.moves) return;
  game = next;
  location.hash = game.id;
  renderer.setGame(game, Math.max(0, game.heroes.findIndex((h) => h.owner === me)));

  $("room-id").textContent = `#${game.id}`;
  $("depth").textContent = `${game.depth}/${FLOORS}`;
  $("seed-view").textContent = "0x" + game.seed.toString(16).padStart(8, "0");
  const closable = canClose(game);
  $("room-exit").textContent = closable ? "Close room" : "Leave room";
  $("room-exit").onclick = closable ? closeRoom : () => leave();

  $("party").replaceChildren(
    ...game.heroes.map((h, i) => {
      const li = document.createElement("li");
      li.style.setProperty("--hero", HERO_COLORS[i].P);
      li.classList.toggle("active", game.status === "playing" && game.turn === i);
      li.classList.toggle("dead", h.hp === 0);
      const who = document.createElement("div");
      who.className = "who";
      who.textContent = h.name;
      if (h.owner === me) who.insertAdjacentHTML("beforeend", ` <span class="you">(you)</span>`);
      const hp = document.createElement("div");
      hp.className = "hp";
      for (let k = 0; k < 10; k++) hp.insertAdjacentHTML("beforeend", `<i class="${k < h.hp ? "" : "empty"}"></i>`);
      for (let k = 0; k < h.armor; k++) hp.insertAdjacentHTML("beforeend", `<i class="armor"></i>`);
      who.append(hp);
      const gear = document.createElement("div");
      gear.className = "gear";
      gear.title = h.weapon;
      const gold = document.createElement("span");
      gold.className = "gold";
      gold.textContent = `◆ ${h.gold}`;
      gear.append(portrait(weapons[h.weapon].sprite), gold);
      li.append(portrait(sprites.heroes[i]), who, gear);
      return li;
    }),
  );

  $("log").replaceChildren(
    ...game.log.map((line) => {
      const li = document.createElement("li");
      li.textContent = line;
      return li;
    }),
  );

  const mine = isMyTurn();
  const status = $("status");
  status.classList.toggle("mine", mine);
  status.replaceChildren();
  const overlay = $("overlay");
  overlay.classList.toggle("hidden", game.status === "playing");

  if (game.status === "lobby") {
    status.textContent = `Waiting for heroes (${game.heroes.length}/4)`;
    overlay.innerHTML = `<h2>The gate is open</h2><p>Share room <b>#${game.id}</b> so friends can join, then descend together.</p>`;
    const start = document.createElement("button");
    start.textContent = "Descend";
    start.onclick = () => send(() => api.start(game.id));
    overlay.append(start);
  } else if (game.status === "playing") {
    const moves = `${game.actionsLeft} move${game.actionsLeft === 1 ? "" : "s"} left`;
    status.textContent = mine ? `Your turn! ${moves}` : `${game.heroes[game.turn].name}'s turn (${moves})`;
  } else {
    const won = game.status === "won";
    const gold = game.heroes.reduce((sum, h) => sum + h.gold, 0);
    status.textContent = won ? "Victory!" : "Defeat";
    overlay.innerHTML = `<h2>${won ? "You escaped!" : "The party has fallen"}</h2><p>Floor ${game.depth} · ${gold} gold collected · seed 0x${game.seed.toString(16)}</p>`;
    const done = document.createElement("button");
    done.textContent = "Close room";
    done.onclick = closeRoom;
    overlay.append(done);
  }
}

const isMyTurn = () => game?.status === "playing" && game.heroes[game.turn].owner === me;

async function send(action) {
  if (busy) return;
  busy = true;
  try {
    show(await action());
  } catch (err) {
    toast(message(err));
  } finally {
    busy = false;
  }
}

async function poll() {
  if (busy || !game) return;
  const next = await api.get(game.id);
  if (busy || !game) return;
  if (!next) return leave("That room was closed.");
  show(next);
}

function act(dir, shoot = aiming) {
  if (!isMyTurn()) return toast(ERRORS.notYourTurn);
  setAiming(false);
  if (!dir) return send(() => api.endTurn(game.id));
  send(() => (shoot ? api.shoot(game.id, dir) : api.move(game.id, dir)));
}

function setAiming(on) {
  aiming = on;
  renderer.setAiming(on);
  $("aim").classList.toggle("on", on);
}

const KEYS = {
  ArrowUp: "up", w: "up", ArrowDown: "down", s: "down",
  ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", " ": null,
};
addEventListener("keydown", (e) => {
  if (!game || e.target.tagName === "INPUT") return;
  if (e.key === "f") return setAiming(!aiming);
  if (e.key === "Escape") return setAiming(false);
  if (!(e.key in KEYS)) return;
  e.preventDefault();
  act(KEYS[e.key], aiming || e.shiftKey);
});
for (const b of document.querySelectorAll(".pad [data-dir], .pad [data-end]")) b.onclick = () => act(b.dataset.dir ?? null);
$("aim").onclick = () => setAiming(!aiming);

$("invite").onclick = async () => {
  await navigator.clipboard.writeText(location.href);
  toast("Invite link copied!");
};

let toastTimer;
function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}
