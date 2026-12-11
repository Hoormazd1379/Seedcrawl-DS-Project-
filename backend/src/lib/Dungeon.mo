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

  func carve(seed : Nat32) : [var Nat8] {
    VarArray.tabulate<Nat8>(
      size(),
      func i {
        let (x, y) = (i % width, i / width);
        if (x == 0 or y == 0 or x + 1 == width or y + 1 == height) return 0;
        let tunnel = (7 * noise(x, y, 5, seed) + 3 * noise(x, y, 3, seed ^ 0x9e3779b9)) / 10;
        let cavern = noise(x, y, 4, seed ^ 0x85ebca6b);
        if (Int.abs(tunnel - 512) < 80 or cavern > 717) 1 else 0;
      },
    );
  };

  func pos(i : Nat) : Types.Pos { { x = i % width; y = i / width } };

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

  public func monsterHp(kind : Types.MonsterKind) : Nat {
    switch (kind) { case (#slime) 3; case (#skeleton) 5; case (#goblin) 2 };
  };

  public func generate(gameSeed : Nat32, depth : Nat) : Types.Level {
    var seed = hash(depth, 7, gameSeed);
    loop {
      let tiles = carve(seed);
      var start = 0;
      var best = size();
      for (i in Nat.range(0, size())) {
        let p = pos(i);
        let d = Int.abs(p.x - width / 2 : Int) + Int.abs(p.y - height / 2 : Int);
        if (tiles[i] == 1 and d < best) { best := d; start := i };
      };
      let (order, dist) = flood(tiles, start);
      if (order.size() >= 90) {
        for (i in Nat.range(0, size())) { if (dist[i] == null) tiles[i] := 0 };
        return populate(tiles, order, dist, seed, depth);
      };
      seed := hash(0, 0, seed);
    };
  };

  func populate(tiles : [var Nat8], order : [Nat], dist : [var ?Nat], seed : Nat32, depth : Nat) : Types.Level {
    let stairs = order[order.size() - 1];
    let taken = VarArray.repeat<Bool>(false, size());
    taken[stairs] := true;
    for (i in Nat.range(0, 4)) { taken[order[i]] := true };

    var salt = 0;
    func place(minDist : Nat) : Types.Pos {
      loop {
        salt += 1;
        let i = Nat32.toNat(hash(salt, 1, seed)) % size();
        if (not taken[i] and (dist[i] ?? 0) >= (if (salt > 5000) 1 else minDist)) {
          taken[i] := true;
          return pos(i);
        };
      };
    };

    func roll(k : Nat, n : Nat) : Nat { Nat32.toNat(hash(k, depth, seed)) % n };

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
      tiles = tiles.toArray();
      starts = [pos(order[0]), pos(order[1]), pos(order[2]), pos(order[3])];
      stairs = pos(stairs);
      monsters = monsters.toArray();
      items = items.toArray();
    };
  };
};
