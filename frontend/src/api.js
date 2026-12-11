import { getCanisterEnv } from "@icp-sdk/core/agent/canister-env";
import { Ed25519KeyIdentity } from "@icp-sdk/core/identity";
import { createActor } from "./bindings/backend";

function tabIdentity() {
  const saved = sessionStorage.getItem("seedcrawl-key");
  if (saved) return Ed25519KeyIdentity.fromJSON(saved);
  const identity = Ed25519KeyIdentity.generate();
  sessionStorage.setItem("seedcrawl-key", JSON.stringify(identity.toJSON()));
  return identity;
}

const identity = tabIdentity();
export const me = identity.getPrincipal().toText();

const MAINNET_BACKEND = import.meta.env.VITE_BACKEND_CANISTER_ID;
function connect() {
  if (MAINNET_BACKEND) return createActor(MAINNET_BACKEND, { agentOptions: { identity, host: "https://icp-api.io" } });
  const env = getCanisterEnv();
  return createActor(env["PUBLIC_CANISTER_ID:backend"], { agentOptions: { identity, rootKey: env.IC_ROOT_KEY } });
}
const backend = connect();

const pos = (p) => ({ x: Number(p.x), y: Number(p.y) });

function effect({ __kind__: type, ...rest }) {
  const v = rest[type];
  switch (type) {
    case "lunge":
    case "arrow":
      return { type, from: pos(v.from), to: pos(v.to) };
    case "blast":
      return { type, at: pos(v) };
    case "damage":
      return { type, at: pos(v.at), amount: Number(v.amount), blocked: Number(v.blocked) };
    case "heal":
      return { type, at: pos(v.at), amount: Number(v.amount) };
  }
}

function view(g) {
  return {
    id: Number(g.id),
    mode: g.mode,
    seed: g.seed,
    depth: Number(g.depth),
    status: g.status,
    width: Number(g.width),
    height: Number(g.height),
    tiles: g.tiles,
    stairs: g.stairs ? pos(g.stairs) : null,
    turn: Number(g.turn),
    actionsLeft: Number(g.actionsLeft),
    moves: Number(g.moves),
    log: g.log,
    fx: g.fx.map(effect),
    heroes: g.heroes.map((h) => ({
      ...h,
      owner: h.owner.toText(),
      pos: pos(h.pos),
      hp: Number(h.hp),
      armor: Number(h.armor),
      gold: Number(h.gold),
    })),
    monsters: g.monsters.map((m) => ({ ...m, pos: pos(m.pos), hp: Number(m.hp) })),
    items: g.items.map((i) => ({ pos: pos(i.pos), kind: i.kind.__kind__ === "weapon" ? i.kind.weapon : i.kind.__kind__ })),
  };
}

async function call(promise) {
  const reply = await promise;
  if (reply.__kind__ === "err") throw new Error(reply.err);
  return view(reply.ok);
}

export const api = {
  create: (name, seed, mode) => call(backend.createGame(name, seed, mode)),
  join: (id, name) => call(backend.joinGame(BigInt(id), name)),
  start: (id) => call(backend.startGame(BigInt(id))),
  addBot: (id) => call(backend.addBot(BigInt(id))),
  move: (id, dir) => call(backend.act(BigInt(id), { __kind__: "move", move: dir })),
  shoot: (id, dir) => call(backend.act(BigInt(id), { __kind__: "shoot", shoot: dir })),
  endTurn: (id) => call(backend.act(BigInt(id), { __kind__: "endTurn", endTurn: null })),
  close: async (id) => {
    const reply = await backend.closeGame(BigInt(id));
    if (reply.__kind__ === "err") throw new Error(reply.err);
  },
  get: async (id) => {
    const g = await backend.getGame(BigInt(id));
    return g && view(g);
  },
};
