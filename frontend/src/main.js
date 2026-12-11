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
let mode = "coop";

const ERRORS = {
  notYourTurn: "Not your turn yet.",
  blocked: "Something is in the way.",
  full: "That party is full (4 heroes max).",
  notFound: "No dungeon with that room number.",
  notInLobby: "That party already set off.",
  alreadyJoined: "You're already in this party.",
  badName: "Pick a name (1-16 characters).",
  noBow: "You need a bow to shoot. Find one in the dungeon!",
  needOpponent: "The arena needs at least 2 fighters. Add a bot!",
  arenaOnly: "Bots can only join the PvP arena.",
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

function pickMode(next) {
  mode = next;
  for (const b of document.querySelectorAll(".modes button")) b.classList.toggle("on", b.dataset.mode === mode);
  $("create").textContent = mode === "pvp" ? "Open arena" : "Forge dungeon";
}
for (const b of document.querySelectorAll(".modes button")) b.onclick = () => pickMode(b.dataset.mode);

$("create").onclick = () => enter((name) => api.create(name, parseSeed($("seed").value), mode));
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
  const arena = game.mode === "pvp";
  $("depth-label").textContent = arena ? "Mode" : "Floor";
  $("depth").textContent = arena ? "Arena" : `${game.depth}/${FLOORS}`;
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
      if (h.bot) who.insertAdjacentHTML("beforeend", ` <span class="you">(bot)</span>`);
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

  const seed = `seed 0x${game.seed.toString(16)}`;
  if (game.status === "lobby") {
    const count = `${game.heroes.length}/4`;
    status.textContent = arena ? `Waiting for fighters (${count})` : `Waiting for heroes (${count})`;
    const begin = () => send(() => api.start(game.id));
    const isHost = game.heroes[0].owner === me;
    const actions = [[arena ? "Fight!" : "Descend", begin]];
    if (arena && isHost && game.heroes.length < 4) actions.push(["Add bot", () => send(() => api.addBot(game.id))]);
    if (arena) setOverlay("The arena awaits", `Share room #${game.id}, or add bots. 2–4 fighters, last one standing wins.`, actions);
    else setOverlay("The gate is open", `Share room #${game.id} so friends can join, then descend together.`, actions);
  } else if (game.status === "playing") {
    const moves = `${game.actionsLeft} move${game.actionsLeft === 1 ? "" : "s"} left`;
    status.textContent = mine ? `Your turn! ${moves}` : `${game.heroes[game.turn].name}'s turn (${moves})`;
  } else {
    if (arena) {
      const winner = game.status === "won" ? game.heroes.find((h) => h.hp > 0) : null;
      const champion = winner && !winner.bot && winner.owner === me;
      status.textContent = !winner ? "Draw" : champion ? "Victory!" : "Defeat";
      const title = !winner ? "It's a draw" : champion ? "You are the champion!" : `${winner.name} wins the arena`;
      setOverlay(title, `${game.heroes.length} fighters · ${seed}`, [["Close room", closeRoom]]);
    } else {
      const won = game.status === "won";
      const gold = game.heroes.reduce((sum, h) => sum + h.gold, 0);
      status.textContent = won ? "Victory!" : "Defeat";
      setOverlay(won ? "You escaped!" : "The party has fallen", `Floor ${game.depth} · ${gold} gold collected · ${seed}`, [["Close room", closeRoom]]);
    }
  }
}

function setOverlay(title, text, actions) {
  const overlay = $("overlay");
  const key = [title, text, ...actions.map(([label]) => label)].join("\n");
  if (overlay.dataset.key === key) return;
  overlay.dataset.key = key;
  const heading = document.createElement("h2");
  heading.textContent = title;
  const line = document.createElement("p");
  line.textContent = text;
  const buttons = document.createElement("div");
  buttons.className = "actions";
  for (const [label, onClick] of actions) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = onClick;
    buttons.append(button);
  }
  overlay.replaceChildren(heading, line, buttons);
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
