import { execSync } from "node:child_process";
import { HttpAgent, Actor } from "@icp-sdk/core/agent";
import { Ed25519KeyIdentity } from "@icp-sdk/core/identity";
import { idlFactory } from "../src/bindings/declarations/backend.did.js";

const games = Number(process.argv[2] ?? 3);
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

function stepToStairs(g, x, y) {
  const w = Number(g.width);
  const start = y * w + x, goal = Number(g.stairs.y) * w + Number(g.stairs.x);
  const prev = new Map([[start, null]]), queue = [start];
  while (queue.length) {
    const c = queue.shift();
    if (c === goal) break;
    for (const d of [1, -1, w, -w]) if (g.tiles[c + d] && !prev.has(c + d)) (prev.set(c + d, c), queue.push(c + d));
  }
  let c = goal;
  while (prev.get(c) !== start) c = prev.get(c);
  return Object.keys(DIRS).find((k) => DIRS[k][0] === (c % w) - x && DIRS[k][1] === Math.floor(c / w) - y);
}

function shotLine(g, x, y) {
  const w = Number(g.width);
  const live = g.monsters.filter((m) => m.hp > 0n);
  for (const [dir, [dx, dy]] of Object.entries(DIRS))
    for (let s = 1; s <= 6 && g.tiles[(y + dy * s) * w + x + dx * s]; s++)
      if (live.some((m) => Number(m.pos.x) === x + dx * s && Number(m.pos.y) === y + dy * s)) {
        if (s > 1) return dir;
        break;
      }
}

const effects = {};
for (let n = 0; n < games; n++) {
  const [a, b] = [player(), player()];
  let g = ok(await a.actor.createGame("BotA", []));
  const id = g.id;
  ok(await b.actor.joinGame(id, "BotB"));
  g = ok(await a.actor.startGame(id));
  let actions = 0;
  while (kind(g.status) === "playing" && actions < 2000) {
    const hero = g.heroes[Number(g.turn)];
    const bot = hero.owner.toText() === a.id ? a : b;
    const [x, y] = [Number(hero.pos.x), Number(hero.pos.y)];
    const aim = kind(hero.weapon) === "bow" && shotLine(g, x, y);
    const action = aim ? { shoot: { [aim]: null } } : { move: { [stepToStairs(g, x, y)]: null } };
    const reply = await bot.actor.act(id, action);
    g = "ok" in reply ? reply.ok : ok(await bot.actor.act(id, { endTurn: null }));
    for (const fx of g.fx) effects[kind(fx)] = (effects[kind(fx)] ?? 0) + 1;
    actions++;
  }
  const gear = g.heroes.map((h) => `${h.name}:${kind(h.weapon)}`).join(" ");
  console.log(`game ${n + 1} (seed 0x${g.seed.toString(16)}): ${kind(g.status)} on floor ${g.depth} after ${actions} actions [${gear}]`);

  if (kind(g.status) === "playing" && !("err" in (await b.actor.closeGame(id)))) throw new Error("non-host closed a running game");
  ok(await a.actor.closeGame(id));
  if ((await a.actor.getGame(id)).length) throw new Error(`game ${id} still exists after closing`);
}
console.log("effects seen:", effects);
