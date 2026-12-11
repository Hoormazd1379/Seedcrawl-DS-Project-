import { execSync } from "node:child_process";
import { HttpAgent, Actor } from "@icp-sdk/core/agent";
import { Ed25519KeyIdentity } from "@icp-sdk/core/identity";
import { idlFactory } from "../src/bindings/declarations/backend.did.js";

const games = Number(process.argv[2] ?? 3);
const mode = ["pvp", "bots"].includes(process.argv[3]) ? process.argv[3] : "coop";
const arena = mode !== "coop";
const sh = (cmd) => execSync(cmd, { encoding: "utf-8", cwd: ".." }).trim();
const network = JSON.parse(sh("icp network status --json"));
const canisterId = sh("icp canister status backend -i");
const rootKey = Uint8Array.from(network.root_key.match(/../g).map((h) => parseInt(h, 16)));

function player() {
  const identity = Ed25519KeyIdentity.generate();
  const agent = HttpAgent.createSync({ host: network.api_url, identity, rootKey });
  return { id: identity.getPrincipal().toText(), actor: Actor.createActor(idlFactory, { agent, canisterId }) };
}
const ok = (r) => {
  if ("err" in r) throw new Error(Object.keys(r.err)[0]);
  return r.ok;
};
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const kind = (variant) => Object.keys(variant)[0];

const at = (p) => [Number(p.x), Number(p.y)];

function stepTo(g, x, y, goals) {
  const w = Number(g.width);
  const start = y * w + x, wanted = new Set(goals.map(([gx, gy]) => gy * w + gx));
  const prev = new Map([[start, null]]), queue = [start];
  let goal = null;
  while (queue.length && goal === null) {
    const c = queue.shift();
    if (wanted.has(c)) goal = c;
    for (const d of [1, -1, w, -w]) if (g.tiles[c + d] && !prev.has(c + d)) (prev.set(c + d, c), queue.push(c + d));
  }
  if (goal === null || goal === start) return "up";
  let c = goal;
  while (prev.get(c) !== start) c = prev.get(c);
  return Object.keys(DIRS).find((k) => DIRS[k][0] === (c % w) - x && DIRS[k][1] === Math.floor(c / w) - y);
}

function shotLine(g, x, y, targets) {
  const w = Number(g.width);
  for (const [dir, [dx, dy]] of Object.entries(DIRS))
    for (let s = 1; s <= 6 && g.tiles[(y + dy * s) * w + x + dx * s]; s++)
      if (targets.some(([tx, ty]) => tx === x + dx * s && ty === y + dy * s)) {
        if (s > 1) return dir;
        break;
      }
}

const effects = {};
for (let n = 0; n < games; n++) {
  const [a, b] = [player(), player()];
  let g = ok(await a.actor.createGame("BotA", [], { [arena ? "pvp" : "coop"]: null }));
  const id = g.id;
  if (mode === "bots") for (let k = 0; k < 3; k++) ok(await a.actor.addBot(id));
  else ok(await b.actor.joinGame(id, "BotB"));
  g = ok(await a.actor.startGame(id));
  let actions = 0;
  while (kind(g.status) === "playing" && actions < 2000) {
    const hero = g.heroes[Number(g.turn)];
    if (hero.bot) throw new Error("a bot's turn was handed back to a client");
    const bot = hero.owner.toText() === a.id ? a : b;
    const [x, y] = at(hero.pos);
    const rivals = g.heroes.filter((h) => h.hp > 0n && h.owner.toText() !== bot.id).map((h) => at(h.pos));
    const targets = arena ? rivals : g.monsters.filter((m) => m.hp > 0n).map((m) => at(m.pos));
    const goals = arena ? rivals : [at(g.stairs[0])];
    const aim = kind(hero.weapon) === "bow" && shotLine(g, x, y, targets);
    const action = aim ? { shoot: { [aim]: null } } : { move: { [stepTo(g, x, y, goals)]: null } };
    const reply = await bot.actor.act(id, action);
    g = "ok" in reply ? reply.ok : ok(await bot.actor.act(id, { endTurn: null }));
    for (const fx of g.fx) effects[kind(fx)] = (effects[kind(fx)] ?? 0) + 1;
    actions++;
  }
  const gear = g.heroes.map((h) => `${h.name}:${kind(h.weapon)}`).join(" ");
  const where = arena ? `winner ${kind(g.status) === "won" ? g.heroes.find((h) => h.hp > 0n)?.name : "none"}` : `on floor ${g.depth}`;
  console.log(`${mode} game ${n + 1} (seed 0x${g.seed.toString(16)}): ${kind(g.status)} ${where} after ${actions} actions [${gear}]`);

  if (mode !== "bots" && kind(g.status) === "playing" && !("err" in (await b.actor.closeGame(id)))) throw new Error("non-host closed a running game");
  ok(await a.actor.closeGame(id));
  if ((await a.actor.getGame(id)).length) throw new Error(`game ${id} still exists after closing`);
}
console.log("effects seen:", effects);
