import Array "mo:core/Array";
import Nat32 "mo:core/Nat32";
import Int "mo:core/Int";
import Nat "mo:core/Nat";
import VarArray "mo:core/VarArray";
import List "mo:core/List";
import Types "../types";

module {
  public let width = 24;
  public let height = 16;
  func size() : Nat { width * height };

  public func hash(x : Nat, y : Nat, seed : Nat32) : Nat32 {
    var h = seed ^ (x.toNat32() *% 374761393) ^ (y.toNat32() *% 668265263);
    h := (h ^ (h >> 13)) *% 1274126177;
    h ^ (h >> 16);
  };

  func noise(x : Nat, y : Nat, cell : Nat, seed : Nat32) : Int {
    let (ix, iy) = (x / cell, y / cell);
    let fx = smooth(x % cell, cell);
    let fy = smooth(y % cell, cell);
    func v(a : Nat, b : Nat) : Int { Nat32.toNat(hash(a, b, seed) >> 22) };
    let top = lerp(v(ix, iy), v(ix + 1, iy), fx);
    let bottom = lerp(v(ix, iy + 1), v(ix + 1, iy + 1), fx);
    lerp(top, bottom, fy);
  };

  func smooth(t : Int, cell : Int) : Int {
    1024 * t * t * (3 * cell - 2 * t) / (cell * cell * cell);
  };

  func lerp(a : Int, b : Int, t : Int) : Int { a + (b - a) * t / 1024 };

  func pos(i : Nat) : Types.Pos { { x = i % width; y = i / width } };

  func mirrorX(x : Nat) : Nat { Nat.sub(Nat.sub(width, 1), x) };
  func mirrorY(y : Nat) : Nat { Nat.sub(Nat.sub(height, 1), y) };

  func mirrors(p : Types.Pos) : [Types.Pos] {
    [p, { x = mirrorX(p.x); y = mirrorY(p.y) }, { p with x = mirrorX(p.x) }, { p with y = mirrorY(p.y) }];
  };

  func carve(seed : Nat32, mode : Types.Mode) : [var Nat8] {
    VarArray.tabulate<Nat8>(
      size(),
      func i {
        let (x, y) = (i % width, i / width);
        if (x == 0 or y == 0 or x + 1 == width or y + 1 == height) return 0;
        switch (mode) {
          case (#coop) {
            let tunnel = (7 * noise(x, y, 5, seed) + 3 * noise(x, y, 3, seed ^ 0x9e3779b9)) / 10;
            let cavern = noise(x, y, 4, seed ^ 0x85ebca6b);
            if (Int.abs(tunnel - 512) < 80 or cavern > 717) 1 else 0;
          };
          case (#pvp) {
            let (qx, qy) = (Nat.min(x, mirrorX(x)), Nat.min(y, mirrorY(y)));
            let pillar = noise(qx, qy, 3, seed ^ 0x27d4eb2f) > 700 or (qx > 1 and qy > 1 and Nat32.toNat(hash(qx, qy, seed)) % 19 == 0);
            if (pillar) 0 else 1;
          };
        };
      },
    );
  };

  func flood(tiles : [var Nat8], start : Nat) : ([Nat], [var ?Nat]) {
    let dist = VarArray.repeat<?Nat>(null, size());
    let order = List.singleton<Nat>(start);
    dist[start] := ?0;
    var head = 0;
    while (head < order.size()) {
      let cur = order.at(head);
      head += 1;
      let d = (dist[cur] ?? 0) + 1;
      for (next in [Nat.sub(cur, 1), cur + 1, Nat.sub(cur, width), cur + width].values()) {
        if (tiles[next] == 1 and dist[next] == null) {
          dist[next] := ?d;
          order.add(next);
        };
      };
    };
    (order.toArray(), dist);
  };

  type Layout = {
    tiles : [var Nat8];
    order : [Nat];
    dist : [var ?Nat];
    seed : Nat32;
  };

  func layout(firstSeed : Nat32, mode : Types.Mode, minFloor : Nat) : Layout {
    var seed = firstSeed;
    loop {
      let tiles = carve(seed, mode);
      var start = 0;
      var best = size();
      for (i in Nat.range(0, size())) {
        let p = pos(i);
        let d = Int.abs(p.x - width / 2 : Int) + Int.abs(p.y - height / 2 : Int);
        if (tiles[i] == 1 and d < best) { best := d; start := i };
      };
      let (order, dist) = flood(tiles, start);
      if (order.size() >= minFloor) {
        for (i in Nat.range(0, size())) { if (dist[i] == null) tiles[i] := 0 };
        return { tiles; order; dist; seed };
      };
      seed := hash(0, 0, seed);
    };
  };

  public func monsterHp(kind : Types.MonsterKind) : Nat {
    switch (kind) { case (#slime) 3; case (#skeleton) 5; case (#goblin) 2 };
  };

  public func generate(gameSeed : Nat32, depth : Nat) : Types.Level {
    let map = layout(hash(depth, 7, gameSeed), #coop, 90);
    let stairs = map.order[map.order.size() - 1];
    let taken = VarArray.repeat<Bool>(false, size());
    taken[stairs] := true;
    for (i in Nat.range(0, 4)) { taken[map.order[i]] := true };

    var salt = 0;
    func place(minDist : Nat) : Types.Pos {
      loop {
        salt += 1;
        let i = Nat32.toNat(hash(salt, 1, map.seed)) % size();
        if (not taken[i] and (map.dist[i] ?? 0) >= (if (salt > 5000) 1 else minDist)) {
          taken[i] := true;
          return pos(i);
        };
      };
    };
    func roll(k : Nat, n : Nat) : Nat { Nat32.toNat(hash(k, depth, map.seed)) % n };

    let monsters = List.empty<Types.Monster>();
    for (k in Nat.range(0, 2 + depth)) {
      let r = roll(k, 10);
      let kind = if (r < depth) #goblin else if (r < 2 * depth + 1) #skeleton else #slime;
      monsters.add({ kind; pos = place(5); hp = monsterHp(kind) });
    };

    let weapons : [Types.Weapon] = [#sword, #axe, #bow];
    let items = List.empty<Types.Item>();
    items.add({ kind = #weapon(weapons[roll(100, 3)]); pos = place(2) });
    items.add({ kind = if (roll(101, 2) == 0) #shield else #rune; pos = place(3) });
    items.add({ kind = #potion; pos = place(3) });
    for (_ in Nat.range(0, 4)) { items.add({ kind = #gold; pos = place(2) }) };

    {
      tiles = map.tiles.toArray();
      starts = [pos(map.order[0]), pos(map.order[1]), pos(map.order[2]), pos(map.order[3])];
      stairs = ?pos(stairs);
      monsters = monsters.toArray();
      items = items.toArray();
    };
  };

  public func arena(gameSeed : Nat32) : Types.Level {
    let map = layout(hash(0, 11, gameSeed), #pvp, 150);
    let taken = VarArray.repeat<Bool>(false, size());

    func open(p : Types.Pos) : Bool { map.dist[p.y * width + p.x] != null };
    func claim(spots : [Types.Pos]) { for (s in spots.values()) { taken[s.y * width + s.x] := true } };

    var corner = { x = 1; y = 1 };
    var bestDist = size();
    for (i in Nat.range(0, size())) {
      let p = pos(i);
      if (p.x < width / 2 and p.y < height / 2 and p.x + p.y < bestDist and mirrors(p).all(open)) {
        bestDist := p.x + p.y;
        corner := p;
      };
    };
    let starts = mirrors(corner);
    claim(starts);

    var salt = 0;
    func placeMirrored(minDist : Nat, maxDist : Nat) : [Types.Pos] {
      loop {
        salt += 1;
        let p = pos(Nat32.toNat(hash(salt, 3, map.seed)) % size());
        let spots = mirrors(p);
        let d = map.dist[p.y * width + p.x] ?? 0;
        let near = salt > 5000 or (d >= minDist and d <= maxDist);
        let free = spots.all(func s = open(s) and not taken[s.y * width + s.x]);
        if (p.x < width / 2 and p.y < height / 2 and near and free) {
          claim(spots);
          return spots;
        };
      };
    };

    let weapons : [Types.Weapon] = [#sword, #axe, #bow];
    let first = Nat32.toNat(hash(1, 13, map.seed)) % 3;
    let loot : [(Types.ItemKind, Nat, Nat)] = [
      (#weapon(weapons[first]), 0, 4),
      (#weapon(weapons[(first + 1) % 3]), 5, 9),
      (#potion, 3, 99),
      (#shield, 3, 99),
      (#rune, 2, 99),
      (#gold, 0, 99),
    ];
    let items = List.empty<Types.Item>();
    for ((kind, minDist, maxDist) in loot.values()) {
      for (spot in placeMirrored(minDist, maxDist).values()) { items.add({ kind; pos = spot }) };
    };

    {
      tiles = map.tiles.toArray();
      starts;
      stairs = null;
      monsters = [];
      items = items.toArray();
    };
  };
};
