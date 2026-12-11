export const TILE = 16;

const OUTLINE = "#140f1d";

const HERO = [
  "................",
  "....kkkkkkkk....",
  "...kPPPPPPppk...",
  "...kPPppppppk...",
  "...kpkkkkkkpk...",
  "...kkffffffkk...",
  "...kkfkffkfkk...",
  "....kffffffk....",
  "...kksssssskk...",
  "..kpksSSSSskpk..",
  "..kfksssssskfk..",
  "..kkkssnnsskkk..",
  "....kssssssk....",
  "....kddkkddk....",
  "...knnnkknnnk...",
  "...kkkkkkkkkk...",
];

const SLIME = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "......kkkk......",
  "....kkgGGgkk....",
  "...kgGWgggggk...",
  "..kgGggggggggk..",
  "..kgggkggkgggk..",
  "..kgggkggkgggk..",
  "..kggggddggggk..",
  ".kggggggggggggk.",
  ".kdggggggggggdk.",
  "..kkddddddddkk..",
  "....kkkkkkkk....",
];

const SKELETON = [
  "................",
  ".....kkkkkk.....",
  "....kwwwwwwk....",
  "...kwwwwwwwwk...",
  "...kwkkwwkkwk...",
  "...kwkrwwrkwk...",
  "...kwwwwwwwwk...",
  "....kwkwkwkk....",
  ".....kkkkkk.....",
  "...kk.kwwk.kk...",
  "..kwkkwkkwkkwk..",
  "..kk.kwwwwk.kk..",
  "....kwkkkkwk....",
  "....kwk..kwk....",
  "....kwk..kwk....",
  "...kkkk..kkkk...",
];

const POTION = [
  "................",
  "................",
  "................",
  "......kkkk......",
  "......knnk......",
  "......kkkk......",
  "......kGGk......",
  ".....kGGGGk.....",
  "....kGrrrrGk....",
  "...krWrrrrrrk...",
  "...krrrrrrrrk...",
  "...kRrrrrrrRk...",
  "....kRRRRRRk....",
  ".....kkkkkk.....",
  "................",
  "................",
];

const COIN = [
  "................",
  "................",
  "................",
  "................",
  "......kkkk......",
  "....kkyyyykk....",
  "...kyyYYYYyyk...",
  "...kyYyyyyoyk...",
  "..kyYyyooyyyok..",
  "..kyYyyooyyyok..",
  "..kyyyyooyyyok..",
  "...kyyyyyyook...",
  "....kkooookk....",
  "......kkkk......",
  "................",
  "................",
];

const GOBLIN = [
  "................",
  "................",
  "......kkkk......",
  ".....kcccck.....",
  "....kcccccck....",
  ".kk.kcggggck.kk.",
  ".kgkkgyggygkkgk.",
  "..kgkggggggkgk..",
  "...kkgkkkkgkk...",
  "....kkggggkk....",
  "...kcckcckcck...",
  "..kgkcccccckgk..",
  "...kkcccccckk...",
  "....kcckkcck....",
  "....kddkkddk....",
  "....kkkkkkkk....",
];

const SHIELD = [
  "................",
  "................",
  "...kkkkkkkkkk...",
  "...kBBByyBBbk...",
  "...kBBByyBBbk...",
  "...kyyyyyyyyk...",
  "...kBBByyBBbk...",
  "...kBBByyBBbk...",
  "....kBByyBbk....",
  ".....kByybk.....",
  "......kyyk......",
  ".......kk.......",
  "................",
  "................",
  "................",
  "................",
];

const RUNE = [
  "................",
  "................",
  "................",
  "................",
  ".....kkkkkk.....",
  "....kddddddk....",
  "...kddoOOoddk...",
  "...kdoOyyOodk...",
  "...kdOyyyyOdk...",
  "...kdoOyyOodk...",
  "...kddoOOoddk...",
  "....kddddddk....",
  ".....kkkkkk.....",
  "................",
  "................",
  "................",
];

const SWORD = [
  "................",
  ".............kk.",
  "............kWk.",
  "...........kWsk.",
  "..........kWsk..",
  ".........kWsk...",
  "........kWsk....",
  ".......kWsk.....",
  "...kk.kWsk......",
  "...kgkWsk.......",
  "....kgsk........",
  "...knkgk........",
  "..knk.kk........",
  ".kgk............",
  "..k.............",
  "................",
];

const DAGGER = [
  "................",
  "................",
  "................",
  "................",
  "................",
  ".........kk.....",
  "........kWk.....",
  ".......kWsk.....",
  "...kk.kWsk......",
  "...kgkWsk.......",
  "....kgsk........",
  "...knkgk........",
  "..knk.kk........",
  ".kgk............",
  "..k.............",
  "................",
];

const AXE = [
  "................",
  "...........kkk..",
  "..........kWWsk.",
  ".........kWWWssk",
  "........knkWsssk",
  ".......knk.ksssk",
  "......knk...kssk",
  ".....knk.....kk.",
  "....knk.........",
  "...knk..........",
  "..knk...........",
  ".knk............",
  ".kk.............",
  "................",
  "................",
  "................",
];

const BOW = [
  "................",
  "......kkk.......",
  "......kWnk......",
  "......kW.nk.....",
  "......kW..nk....",
  "......kW..nk....",
  "......kW...nk...",
  "......kW...nk...",
  "......kW...nk...",
  "......kW..nk....",
  "......kW..nk....",
  "......kW.nk.....",
  "......kWnk......",
  "......kkk.......",
  "................",
  "................",
];

export const HERO_COLORS = [
  { name: "Crimson", P: "#ff7a6b", p: "#c8323c", s: "#a7adba", S: "#e4e8ef", d: "#3d2f4f" },
  { name: "Emerald", P: "#7ff0a6", p: "#2e9e5b", s: "#9a7547", S: "#d0ab72", d: "#2f3b2a" },
  { name: "Azure", P: "#8fd2ff", p: "#2f6fd6", s: "#46499e", S: "#7c82e6", d: "#24224a" },
  { name: "Amber", P: "#ffe08a", p: "#e09a2b", s: "#6b4c9a", S: "#a68ae0", d: "#3a2b4a" },
];

function paint(rows, palette) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE;
  const ctx = canvas.getContext("2d");
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = ch === "k" ? OUTLINE : palette[ch];
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
}

function rng(seed) {
  return () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
}

function tile(draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE;
  draw(canvas.getContext("2d"));
  return canvas;
}

const DUNGEON = {
  floor: "#231d2e", seam: "#1a1522", grit: ["#2c2539", "#1d1826"], moss: "#2f4a35",
  cap: "#40354f", capInner: "#4a3e5e", capFleck: "#56496e",
  brick: "#3e3352", brickLight: "#4e4266", mortar: "#241d31", ledge: "#16111f",
};
const ARENA = {
  floor: "#5a4631", seam: "#4b3a29", grit: ["#66513a", "#4f3d2b"], moss: "#7a2e2a",
  cap: "#6e6259", capInner: "#7d7066", capFleck: "#8c7f74",
  brick: "#4d4440", brickLight: "#5e534d", mortar: "#3a322f", ledge: "#2a2421",
};

function floor(variant, c) {
  return tile((ctx) => {
    const r = rng(variant + 1);
    ctx.fillStyle = c.floor;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = c.seam;
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 0, 1, 16);
    ctx.fillRect(variant % 2 ? 7 : 9, 8, 1, 8);
    ctx.fillRect(0, 8, 16, 1);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = c.grit[r() < 0.5 ? 0 : 1];
      ctx.fillRect((r() * 16) | 0, (r() * 16) | 0, 1, 1);
    }
    if (variant === 3) {
      ctx.fillStyle = c.moss;
      for (let i = 0; i < 14; i++) ctx.fillRect(3 + ((r() * 8) | 0), 2 + ((r() * 6) | 0), 2, 1);
    }
  });
}

function wallTop(c) {
  return tile((ctx) => {
    const r = rng(99);
    ctx.fillStyle = c.cap;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = c.capInner;
    ctx.fillRect(1, 1, 14, 14);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = r() < 0.5 ? c.capFleck : c.cap;
      ctx.fillRect(1 + ((r() * 14) | 0), 1 + ((r() * 14) | 0), 2, 1);
    }
  });
}

function wallFace(c, banner = false) {
  return tile((ctx) => {
    ctx.fillStyle = c.brick;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = c.brickLight;
    for (let row = 0; row < 4; row++) {
      const offset = row % 2 ? 4 : 0;
      for (let x = -offset; x < 16; x += 8) ctx.fillRect(x + 1, row * 4 + 1, 6, 1);
    }
    ctx.fillStyle = c.mortar;
    for (let row = 0; row < 4; row++) {
      ctx.fillRect(0, row * 4 + 3, 16, 1);
      const offset = row % 2 ? 4 : 0;
      for (let x = 7 - offset; x < 16; x += 8) ctx.fillRect(x, row * 4, 1, 3);
    }
    ctx.fillStyle = c.ledge;
    ctx.fillRect(0, 0, 16, 1);
    if (banner) {
      ctx.fillStyle = "#d9a441";
      ctx.fillRect(4, 1, 8, 1);
      ctx.fillStyle = "#9c2f2f";
      ctx.fillRect(5, 2, 6, 10);
      ctx.fillRect(5, 12, 2, 2);
      ctx.fillRect(9, 12, 2, 2);
      ctx.fillStyle = "#d9a441";
      ctx.fillRect(7, 5, 2, 3);
    }
  });
}

function theme(c) {
  return { floors: [0, 1, 2, 3].map((v) => floor(v, c)), wallTop: wallTop(c), wallFace: wallFace(c), banner: wallFace(c, true) };
}

const stairs = tile((ctx) => {
  ctx.fillStyle = "#07050b";
  ctx.fillRect(0, 0, 16, 16);
  const steps = ["#8a7aa6", "#6a5c86", "#4e4366", "#352d48", "#221c30"];
  steps.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(1 + i, 1 + i * 3, 14 - 2 * i, 2);
  });
});

const BLADE = { W: "#eef3fa", s: "#8f9bb3", n: "#6b4426" };

export const weapons = {
  dagger: { sprite: paint(DAGGER, { ...BLADE, g: "#7a7f8c" }), grip: [4, 11] },
  sword: { sprite: paint(SWORD, { ...BLADE, g: "#e0b23a" }), grip: [4, 11] },
  axe: { sprite: paint(AXE, { ...BLADE, n: "#8b5a2b" }), grip: [4, 9] },
  bow: { sprite: paint(BOW, { W: "#d8d0c0", n: "#a0673a" }), grip: [8, 7] },
};

export const sprites = {
  heroes: HERO_COLORS.map((c) => paint(HERO, { ...c, f: "#f4c9a0", n: "#6b4426" })),
  slime: paint(SLIME, { g: "#5fd35a", G: "#b4f59a", W: "#ffffff", d: "#2f8a3b" }),
  skeleton: paint(SKELETON, { w: "#e8e2d0", r: "#ff4d4d" }),
  goblin: paint(GOBLIN, { c: "#7a2f3a", g: "#8fbf4a", y: "#ffe14d", d: "#3b2a2a" }),
  potion: paint(POTION, { r: "#ff4f6d", R: "#b3233f", W: "#ffffff", G: "#cfe8ff", n: "#8b5a2b" }),
  gold: paint(COIN, { y: "#ffd23f", Y: "#fff3a8", o: "#d08a1c" }),
  shield: paint(SHIELD, { B: "#3f7ad9", b: "#2a55a3", y: "#ffd23f" }),
  rune: paint(RUNE, { d: "#3a3150", o: "#ff7a3d", O: "#ffb34d", y: "#fff0a0" }),
  themes: { coop: theme(DUNGEON), pvp: theme(ARENA) },
  stairs,
};

const silhouettes = new Map();
export function silhouette(sprite) {
  if (!silhouettes.has(sprite)) {
    const canvas = tile((ctx) => {
      ctx.drawImage(sprite, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, TILE, TILE);
    });
    silhouettes.set(sprite, canvas);
  }
  return silhouettes.get(sprite);
}
