import Array "mo:core/Array";
import Int "mo:core/Int";
import List "mo:core/List";
import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Option "mo:core/Option";
import Result "mo:core/Result";
import VarArray "mo:core/VarArray";
import Types "../types";
import Dungeon "Dungeon";

module {
  type Game = Types.Game;
  type Hero = Types.Hero;
  type Monster = Types.Monster;
  type Pos = Types.Pos;

  public let maxPlayers = 4;
  public let floors = 5;
  public let actionsPerTurn = 3;
  let maxHp = 10;
  let maxArmor = 6;
  let bowRange = 6;
  let goblinRange = 5;
  let logSize = 8;

  type Turn = {
    game : Game;
    heroes : [var Hero];
    monsters : [var Monster];
    var items : [Types.Item];
    log : List.List<Text>;
    fx : List.List<Types.Fx>;
    var rolls : Nat;
  };

  public func newGame(id : Nat, seed : Nat32, owner : Principal, name : Text) : Game {
    let level = Dungeon.generate(seed, 1);
    {
      id;
      seed;
      depth = 1;
      status = #lobby;
      width = Dungeon.width;
      height = Dungeon.height;
      tiles = level.tiles;
      stairs = level.stairs;
      heroes = [newHero(owner, name, level.starts[0])];
      monsters = level.monsters;
      items = level.items;
      turn = 0;
      actionsLeft = actionsPerTurn;
      moves = 0;
      fx = [];
      log = [name # " lit a torch at the dungeon gate."];
    };
  };

  func newHero(owner : Principal, name : Text, pos : Pos) : Hero {
    { owner; name; pos; hp = maxHp; armor = 0; weapon = #dagger; gold = 0 };
  };

  public func join(game : Game, owner : Principal, name : Text) : Result.Result<Game, Types.Error> {
    if (game.status != #lobby) return #err(#notInLobby);
    if (game.heroes.size() >= maxPlayers) return #err(#full);
    if (game.heroes.any(func h = h.owner == owner)) return #err(#alreadyJoined);
    let start = Dungeon.generate(game.seed, game.depth).starts[game.heroes.size()];
    #ok({
      game with heroes = game.heroes.concat([newHero(owner, name, start)]);
      log = addLog(game.log, [name # " joined the party."]);
    });
  };

  public func start(game : Game, caller : Principal) : Result.Result<Game, Types.Error> {
    if (game.status != #lobby) return #err(#notInLobby);
    if (not game.heroes.any(func h = h.owner == caller)) return #err(#notInParty);
    #ok({ game with status = #playing; log = addLog(game.log, ["The party descends. Floor 1."]) });
  };

  public func canClose(game : Game, caller : Principal) : Bool {
    let over = game.status == #won or game.status == #lost;
    game.heroes[0].owner == caller or (over and game.heroes.any(func h = h.owner == caller));
  };

  public func act(game : Game, caller : Principal, action : Types.Action) : Result.Result<Game, Types.Error> {
    if (game.status != #playing) return #err(#notPlaying);
    if (game.heroes[game.turn].owner != caller) return #err(#notYourTurn);

    let t : Turn = {
      game;
      heroes = game.heroes.toVarArray<Hero>();
      monsters = game.monsters.toVarArray<Monster>();
      var items = game.items;
      log = List.empty();
      fx = List.empty();
      var rolls = 0;
    };
    let me = game.turn;
    let hero = t.heroes[me];
    var endsTurn = action == #endTurn;

    switch (action) {
      case (#endTurn) {};
      case (#shoot(dir)) {
        if (hero.weapon != #bow) return #err(#noBow);
        endsTurn := true;
        let (landed, hit) = fire(t, hero.pos, dir, bowRange);
        t.fx.add(#arrow({ from = hero.pos; to = landed }));
        switch (hit) {
          case (?#monster(i)) { hurtMonster(t, i, 2 + roll(t, 2), hero.name) };
          case (_) { t.log.add(hero.name # "'s arrow clatters off the stone.") };
        };
      };
      case (#move(dir)) {
        let target = step(hero.pos, dir) ?? return #err(#blocked);
        if (not walkable(game, target)) return #err(#blocked);
        switch (monsterAt(t, target), t.heroes.findIndex(func h = h.pos == target)) {
          case (?i, _) { melee(t, me, i); endsTurn := true };
          case (null, ?ally) {
            if (t.heroes[ally].hp > 0) return #err(#blocked);
            t.heroes[ally] := { t.heroes[ally] with hp = 4 };
            t.fx.add(#heal({ at = target; amount = 4 }));
            t.log.add(hero.name # " pulls " # t.heroes[ally].name # " back to their feet!");
            endsTurn := true;
          };
          case (null, null) {
            t.heroes[me] := { hero with pos = target };
            pickUp(t, me);
            if (target == game.stairs) return #ok(descend(t));
          };
        };
      };
    };

    let left = if (endsTurn) 0 else Nat.sub(game.actionsLeft, 1);
    if (left == 0) monstersAct(t);
    let alive = t.heroes.any(func h = h.hp > 0);
    if (not alive) t.log.add("The torches gutter out. The party has fallen.");
    #ok({
      game with heroes = t.heroes.toArray();
      monsters = t.monsters.toArray();
      items = t.items;
      turn = if (not alive) 0 else if (left > 0) me else nextAlive(t.heroes, me);
      actionsLeft = if (left > 0) left else actionsPerTurn;
      status = if (alive) #playing else #lost;
      moves = game.moves + 1;
      fx = t.fx.toArray();
      log = addLog(game.log, t.log.toArray());
    });
  };

  func roll(t : Turn, sides : Nat) : Nat {
    t.rolls += 1;
    Nat32.toNat(Dungeon.hash(t.game.moves, 1000 + t.rolls, t.game.seed)) % sides;
  };

  func melee(t : Turn, h : Nat, target : Nat) {
    let hero = t.heroes[h];
    t.fx.add(#lunge({ from = hero.pos; to = t.monsters[target].pos }));
    switch (hero.weapon) {
      case (#dagger) { hurtMonster(t, target, 1 + roll(t, 3), hero.name) };
      case (#sword) { hurtMonster(t, target, 3 + roll(t, 2), hero.name) };
      case (#bow) { hurtMonster(t, target, 1, hero.name) };
      case (#axe) {
        for (i in t.monsters.keys()) {
          let m = t.monsters[i];
          if (m.hp > 0 and distance(m.pos, hero.pos) == 1) hurtMonster(t, i, 2 + roll(t, 2), hero.name);
        };
      };
    };
  };

  func hurtMonster(t : Turn, i : Nat, dmg : Nat, by : Text) {
    let m = t.monsters[i];
    let hp = Nat.sub(m.hp, Nat.min(dmg, m.hp));
    t.monsters[i] := { m with hp };
    t.fx.add(#damage({ at = m.pos; amount = dmg; blocked = 0 }));
    t.log.add(by # " hits the " # kindName(m.kind) # " for " # dmg.toText() # (if (hp == 0) ". It's destroyed!" else "."));
  };

  func hurtHero(t : Turn, j : Nat, dmg : Nat, by : Text) {
    let h = t.heroes[j];
    let blocked = Nat.min(dmg, h.armor);
    let lost = Nat.min(Nat.sub(dmg, blocked), h.hp);
    t.heroes[j] := { h with hp = Nat.sub(h.hp, lost); armor = Nat.sub(h.armor, blocked) };
    t.fx.add(#damage({ at = h.pos; amount = lost; blocked }));
    let fell = lost > 0 and lost == h.hp;
    t.log.add(by # " hits " # h.name # " for " # dmg.toText() # (if (fell) ". " # h.name # " falls!" else if (blocked > 0) " (shield absorbs " # blocked.toText() # ")." else "."));
  };

  func pickUp(t : Turn, h : Nat) {
    let at = t.heroes[h].pos;
    let found = t.items.filter(func it = it.pos == at);
    t.items := t.items.filter(func it = it.pos != at);
    for (item in found.values()) {
      let hero = t.heroes[h];
      switch (item.kind) {
        case (#gold) { t.heroes[h] := { hero with gold = hero.gold + 1 } };
        case (#potion) {
          t.heroes[h] := { hero with hp = Nat.min(maxHp, hero.hp + 4) };
          t.fx.add(#heal({ at; amount = 4 }));
          t.log.add(hero.name # " drinks a potion.");
        };
        case (#shield) {
          t.heroes[h] := { hero with armor = Nat.min(maxArmor, hero.armor + 3) };
          t.log.add(hero.name # " straps on a shield (+3 armor).");
        };
        case (#rune) {
          t.fx.add(#blast(at));
          t.log.add(hero.name # " triggers a fire rune!");
          for (i in t.monsters.keys()) {
            let m = t.monsters[i];
            if (m.hp > 0 and distance(m.pos, at) <= 2) hurtMonster(t, i, 3, "The blast");
          };
        };
        case (#weapon(w)) {
          t.heroes[h] := { hero with weapon = w };
          t.items := t.items.concat([{ kind = #weapon(hero.weapon); pos = at }]);
          t.log.add(hero.name # " picks up a " # weaponName(w) # ".");
        };
      };
    };
  };

  type Hit = { #monster : Nat; #hero : Nat };

  func fire(t : Turn, from : Pos, dir : Types.Dir, range : Nat) : (Pos, ?Hit) {
    var at = from;
    for (_ in Nat.range(0, range)) {
      let next = step(at, dir) ?? return (at, null);
      if (not walkable(t.game, next)) return (at, null);
      at := next;
      switch (monsterAt(t, at)) { case (?i) return (at, ?#monster(i)); case null {} };
      switch (t.heroes.findIndex(func h = h.hp > 0 and h.pos == at)) {
        case (?j) return (at, ?#hero(j));
        case null {};
      };
    };
    (at, null);
  };

  func monstersAct(t : Turn) {
    for (i in t.monsters.keys()) {
      let m = t.monsters[i];
      if (m.hp == 0) continue;
      var target : ?Nat = null;
      var best = 1000;
      for (j in t.heroes.keys()) {
        let d = distance(m.pos, t.heroes[j].pos);
        if (t.heroes[j].hp > 0 and d < best) { best := d; target := ?j };
      };
      switch (target) {
        case (?j) {
          if (best == 1) {
            t.fx.add(#lunge({ from = m.pos; to = t.heroes[j].pos }));
            hurtHero(t, j, if (m.kind == #skeleton) 2 else 1, "The " # kindName(m.kind));
          } else {
            let shot = m.kind == #goblin and shoot(t, m);
            if (not shot and best <= 6) chase(t, i, t.heroes[j].pos);
          };
        };
        case null {};
      };
    };
  };

  func shoot(t : Turn, m : Monster) : Bool {
    for (dir in [#up, #down, #left, #right].values()) {
      switch (fire(t, m.pos, dir, goblinRange)) {
        case ((landed, ?#hero(j))) {
          t.fx.add(#arrow({ from = m.pos; to = landed }));
          hurtHero(t, j, 1, "A goblin arrow");
          return true;
        };
        case _ {};
      };
    };
    false;
  };

  func chase(t : Turn, i : Nat, goal : Pos) {
    let m = t.monsters[i];
    let dx : Int = goal.x - m.pos.x;
    let dy : Int = goal.y - m.pos.y;
    let horizontal : ?Types.Dir = if (dx > 0) ?#right else if (dx < 0) ?#left else null;
    let vertical : ?Types.Dir = if (dy > 0) ?#down else if (dy < 0) ?#up else null;
    let tries = if (Int.abs(dx) >= Int.abs(dy)) [horizontal, vertical] else [vertical, horizontal];
    for (dir in tries.values()) {
      switch (dir.chain(func d = step(m.pos, d))) {
        case (?p) {
          if (walkable(t.game, p) and monsterAt(t, p) == null and not t.heroes.any(func h = h.pos == p)) {
            t.monsters[i] := { m with pos = p };
            return;
          };
        };
        case null {};
      };
    };
  };

  func descend(t : Turn) : Game {
    let game = t.game;
    let finder = t.heroes[game.turn].name;
    let depth = game.depth + 1;
    if (depth > floors) {
      return {
        game with heroes = t.heroes.toArray();
        status = #won;
        moves = game.moves + 1;
        fx = [];
        log = addLog(game.log, [finder # " found the way out. The party escapes with the treasure!"]);
      };
    };
    let level = Dungeon.generate(game.seed, depth);
    let heroes = Array.tabulate<Hero>(
      t.heroes.size(),
      func i {
        let h = t.heroes[i];
        { h with pos = level.starts[i]; hp = if (h.hp == 0) maxHp / 2 else Nat.min(maxHp, h.hp + 2) };
      },
    );
    {
      game with depth;
      tiles = level.tiles;
      stairs = level.stairs;
      heroes;
      monsters = level.monsters;
      items = level.items;
      turn = 0;
      actionsLeft = actionsPerTurn;
      moves = game.moves + 1;
      fx = [];
      log = addLog(game.log, [finder # " found the stairs! Floor " # depth.toText() # "."]);
    };
  };

  func monsterAt(t : Turn, p : Pos) : ?Nat {
    t.monsters.findIndex(func m = m.hp > 0 and m.pos == p);
  };

  func nextAlive(heroes : [var Hero], from : Nat) : Nat {
    var i = from;
    loop {
      i := (i + 1) % heroes.size();
      if (heroes[i].hp > 0 or i == from) return i;
    };
  };

  func step(p : Pos, dir : Types.Dir) : ?Pos {
    switch (dir) {
      case (#up) { if (p.y == 0) null else ?{ p with y = p.y - 1 } };
      case (#down) { ?{ p with y = p.y + 1 } };
      case (#left) { if (p.x == 0) null else ?{ p with x = p.x - 1 } };
      case (#right) { ?{ p with x = p.x + 1 } };
    };
  };

  func walkable(game : Game, p : Pos) : Bool {
    p.x < game.width and p.y < game.height and game.tiles[p.y * game.width + p.x] == 1;
  };

  func distance(a : Pos, b : Pos) : Nat {
    Int.abs(a.x - b.x : Int) + Int.abs(a.y - b.y : Int);
  };

  func kindName(kind : Types.MonsterKind) : Text {
    switch (kind) { case (#slime) "slime"; case (#skeleton) "skeleton"; case (#goblin) "goblin" };
  };

  func weaponName(w : Types.Weapon) : Text {
    switch (w) { case (#dagger) "dagger"; case (#sword) "sword"; case (#axe) "axe"; case (#bow) "bow" };
  };

  func addLog(log : [Text], lines : [Text]) : [Text] {
    let all = log.concat(lines);
    all.sliceToArray(Nat.sub(all.size(), Nat.min(logSize, all.size())), all.size());
  };
};
