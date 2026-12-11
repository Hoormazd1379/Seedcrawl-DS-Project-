import Array "mo:core/Array";
import Int "mo:core/Int";
import List "mo:core/List";
import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Option "mo:core/Option";
import Principal "mo:core/Principal";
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
  let botTurnLimit = 200;
  let botNames = ["Brutus", "Maximus", "Valeria", "Cassius", "Livia", "Spartacus", "Octavia", "Titus"];
  let dirs : [Types.Dir] = [#up, #down, #left, #right];

  type Turn = {
    game : Game;
    heroes : [var Hero];
    monsters : [var Monster];
    var items : [Types.Item];
    log : List.List<Text>;
    fx : List.List<Types.Fx>;
    var rolls : Nat;
  };

  func levelFor(mode : Types.Mode, seed : Nat32, depth : Nat) : Types.Level {
    switch (mode) { case (#coop) Dungeon.generate(seed, depth); case (#pvp) Dungeon.arena(seed) };
  };

  public func newGame(id : Nat, mode : Types.Mode, seed : Nat32, owner : Principal, name : Text) : Game {
    let level = levelFor(mode, seed, 1);
    {
      id;
      mode;
      seed;
      depth = 1;
      status = #lobby;
      width = Dungeon.width;
      height = Dungeon.height;
      tiles = level.tiles;
      stairs = level.stairs;
      heroes = [newHero(owner, name, level.starts[0], false)];
      monsters = level.monsters;
      items = level.items;
      turn = 0;
      actionsLeft = actionsPerTurn;
      moves = 0;
      fx = [];
      log = [name # (if (mode == #pvp) " entered the arena." else " lit a torch at the dungeon gate.")];
    };
  };

  func newHero(owner : Principal, name : Text, pos : Pos, bot : Bool) : Hero {
    { owner; name; pos; hp = maxHp; armor = 0; weapon = #dagger; gold = 0; bot };
  };

  func isPlayer(h : Hero, caller : Principal) : Bool { not h.bot and h.owner == caller };

  public func join(game : Game, owner : Principal, name : Text) : Result.Result<Game, Types.Error> {
    if (game.status != #lobby) return #err(#notInLobby);
    if (game.heroes.size() >= maxPlayers) return #err(#full);
    if (game.heroes.any(func h = isPlayer(h, owner))) return #err(#alreadyJoined);
    let start = levelFor(game.mode, game.seed, game.depth).starts[game.heroes.size()];
    #ok({
      game with heroes = game.heroes.concat([newHero(owner, name, start, false)]);
      log = addLog(game.log, [name # (if (game.mode == #pvp) " stepped into the arena." else " joined the party.")]);
    });
  };

  public func start(game : Game, caller : Principal) : Result.Result<Game, Types.Error> {
    if (game.status != #lobby) return #err(#notInLobby);
    if (not game.heroes.any(func h = isPlayer(h, caller))) return #err(#notInParty);
    if (game.mode == #pvp and game.heroes.size() < 2) return #err(#needOpponent);
    let opening = if (game.mode == #pvp) "The gates slam shut. Last one standing wins!" else "The party descends. Floor 1.";
    #ok({ game with status = #playing; log = addLog(game.log, [opening]) });
  };

  public func canClose(game : Game, caller : Principal) : Bool {
    let over = game.status == #won or game.status == #lost;
    isPlayer(game.heroes[0], caller) or (over and game.heroes.any(func h = isPlayer(h, caller)));
  };

  public func addBot(game : Game, caller : Principal) : Result.Result<Game, Types.Error> {
    if (game.mode != #pvp) return #err(#arenaOnly);
    if (game.status != #lobby) return #err(#notInLobby);
    if (not isPlayer(game.heroes[0], caller)) return #err(#notHost);
    let slot = game.heroes.size();
    if (slot >= maxPlayers) return #err(#full);
    var pick = Nat32.toNat(Dungeon.hash(slot, 17, game.seed)) % botNames.size();
    while (game.heroes.any(func h = h.name == botNames[pick])) pick := (pick + 1) % botNames.size();
    let name = botNames[pick];
    let start = levelFor(game.mode, game.seed, game.depth).starts[slot];
    #ok({
      game with heroes = game.heroes.concat([newHero(Principal.anonymous(), name, start, true)]);
      log = addLog(game.log, [name # " (bot) enters the arena."]);
    });
  };

  public func act(game : Game, caller : Principal, action : Types.Action) : Result.Result<Game, Types.Error> {
    if (game.status != #playing) return #err(#notPlaying);
    if (not isPlayer(game.heroes[game.turn], caller)) return #err(#notYourTurn);
    switch (apply(game, action)) {
      case (#ok(next)) { #ok(runBots(next)) };
      case (#err(e)) { #err(e) };
    };
  };

  func apply(game : Game, action : Types.Action) : Result.Result<Game, Types.Error> {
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
    let pvp = game.mode == #pvp;
    var endsTurn = action == #endTurn;

    switch (action) {
      case (#endTurn) {};
      case (#shoot(dir)) {
        if (hero.weapon != #bow) return #err(#noBow);
        endsTurn := true;
        let (landed, hit) = fire(t, hero.pos, dir, bowRange);
        t.fx.add(#arrow({ from = hero.pos; to = landed }));
        switch (hit) {
          case (?#monster(i)) { strike(t, #monster(i), 2 + roll(t, 2), hero.name) };
          case (?#hero(j)) {
            if (pvp) strike(t, #hero(j), 2 + roll(t, 2), hero.name) else t.log.add(hero.name # "'s arrow is blocked by an ally.");
          };
          case null { t.log.add(hero.name # "'s arrow clatters off the stone.") };
        };
      };
      case (#move(dir)) {
        let target = step(hero.pos, dir) ?? return #err(#blocked);
        if (not walkable(game, target)) return #err(#blocked);
        switch (monsterAt(t, target), t.heroes.findIndex(func h = h.pos == target and (h.hp > 0 or not pvp))) {
          case (?i, _) { melee(t, me, #monster(i)); endsTurn := true };
          case (null, ?other) {
            if (pvp) {
              melee(t, me, #hero(other));
            } else {
              if (t.heroes[other].hp > 0) return #err(#blocked);
              revive(t, me, other);
            };
            endsTurn := true;
          };
          case (null, null) {
            t.heroes[me] := { hero with pos = target };
            pickUp(t, me);
            if (game.stairs == ?target) return #ok(descend(t));
          };
        };
      };
    };

    let left = if (endsTurn) 0 else Nat.sub(game.actionsLeft, 1);
    if (left == 0 and not pvp) monstersAct(t);
    var standing = 0;
    for (h in t.heroes.values()) { if (h.hp > 0) standing += 1 };
    let over = if (pvp) standing <= 1 else standing == 0;
    if (over) {
      switch (t.heroes.find(func h = h.hp > 0)) {
        case (?winner) { t.log.add(winner.name # " is the last one standing!") };
        case null { t.log.add("The torches gutter out. The party has fallen.") };
      };
    };
    #ok({
      game with heroes = t.heroes.toArray();
      monsters = t.monsters.toArray();
      items = t.items;
      turn = if (over) 0 else if (left > 0) me else nextAlive(t.heroes, me);
      actionsLeft = if (left > 0) left else actionsPerTurn;
      status = if (not over) #playing else if (pvp) #won else #lost;
      moves = game.moves + 1;
      fx = t.fx.toArray();
      log = addLog(game.log, t.log.toArray());
    });
  };

  func revive(t : Turn, me : Nat, ally : Nat) {
    let fallen = t.heroes[ally];
    t.heroes[ally] := { fallen with hp = 4 };
    t.fx.add(#heal({ at = fallen.pos; amount = 4 }));
    t.log.add(t.heroes[me].name # " pulls " # fallen.name # " back to their feet!");
  };

  func runBots(game : Game) : Game {
    var g = game;
    var fx = game.fx;
    var turns = 0;
    while (g.status == #playing and g.heroes[g.turn].bot and turns < botTurnLimit) {
      let bot = g.turn;
      for (_ in Nat.range(0, actionsPerTurn)) {
        if (g.status != #playing or g.turn != bot) break;
        let next = switch (apply(g, botAction(g))) {
          case (#ok(n)) n;
          case (#err(_)) { switch (apply(g, #endTurn)) { case (#ok(n)) n; case (#err(_)) return g } };
        };
        fx := fx.concat(next.fx);
        g := next;
      };
      turns += 1;
    };
    if (g.status == #playing and turns >= botTurnLimit) {
      g := { g with status = #lost; log = addLog(g.log, ["The crowd grows bored. It's a draw."]) };
    };
    let keep = Nat.min(fx.size(), 60);
    { g with fx = fx.sliceToArray(Nat.sub(fx.size(), keep), fx.size()) };
  };

  func botAction(g : Game) : Types.Action {
    let me = g.turn;
    let hero = g.heroes[me];
    let rivals = List.empty<Pos>();
    for (j in g.heroes.keys()) { if (j != me and g.heroes[j].hp > 0) rivals.add(g.heroes[j].pos) };
    let targets = rivals.toArray();

    if (hero.weapon == #bow) {
      for (dir in dirs.values()) { if (lineReach(g, hero.pos, dir) > 0) return #shoot(dir) };
    };
    for (dir in dirs.values()) {
      switch (step(hero.pos, dir)) {
        case (?p) { if (targets.any(func t = t == p)) return #move(dir) };
        case null {};
      };
    };
    let potions = g.items.filter(func it = it.kind == #potion).map<Types.Item, Pos>(func it = it.pos);
    if (hero.hp <= 4) {
      switch (route(g, hero.pos, potions, 8)) { case (?d) return #move(d); case null {} };
    };
    let upgrades = g.items.filter(func it = switch (it.kind) { case (#weapon(w)) w != #dagger; case _ false }).map<Types.Item, Pos>(func it = it.pos);
    if (hero.weapon == #dagger) {
      switch (route(g, hero.pos, upgrades, 6)) { case (?d) return #move(d); case null {} };
    };
    switch (route(g, hero.pos, targets, g.width * g.height)) { case (?d) #move(d); case null #endTurn };
  };

  func lineReach(g : Game, from : Pos, dir : Types.Dir) : Nat {
    var at = from;
    for (k in Nat.range(1, bowRange + 1)) {
      at := step(at, dir) ?? return 0;
      if (not walkable(g, at)) return 0;
      if (g.heroes.any(func h = h.hp > 0 and h.pos == at)) return k;
    };
    0;
  };

  func route(g : Game, from : Pos, goals : [Pos], maxSteps : Nat) : ?Types.Dir {
    if (goals.size() == 0) return null;
    let w = g.width;
    let start = from.y * w + from.x;
    let seen = VarArray.repeat<Bool>(false, w * g.height);
    let dist = VarArray.repeat<Nat>(0, w * g.height);
    let first = VarArray.repeat<?Types.Dir>(null, w * g.height);
    let queue = List.singleton<Nat>(start);
    seen[start] := true;
    var head = 0;
    while (head < queue.size()) {
      let cur = queue.at(head);
      head += 1;
      let p = { x = cur % w; y = cur / w };
      if (cur != start and goals.any(func q = q == p)) return first[cur];
      if (dist[cur] < maxSteps) {
        for (dir in dirs.values()) {
          switch (step(p, dir)) {
            case (?n) {
              let i = n.y * w + n.x;
              let free = goals.any(func q = q == n) or not g.heroes.any(func h = h.hp > 0 and h.pos == n);
              if (walkable(g, n) and not seen[i] and free) {
                seen[i] := true;
                dist[i] := dist[cur] + 1;
                first[i] := if (cur == start) ?dir else first[cur];
                queue.add(i);
              };
            };
            case null {};
          };
        };
      };
    };
    null;
  };

  func roll(t : Turn, sides : Nat) : Nat {
    t.rolls += 1;
    Nat32.toNat(Dungeon.hash(t.game.moves, 1000 + t.rolls, t.game.seed)) % sides;
  };

  func melee(t : Turn, h : Nat, target : Hit) {
    let hero = t.heroes[h];
    t.fx.add(#lunge({ from = hero.pos; to = hitPos(t, target) }));
    switch (hero.weapon) {
      case (#dagger) { strike(t, target, 1 + roll(t, 3), hero.name) };
      case (#sword) { strike(t, target, 3 + roll(t, 2), hero.name) };
      case (#bow) { strike(t, target, 1, hero.name) };
      case (#axe) {
        for (foe in adjacentFoes(t, h).values()) { strike(t, foe, 2 + roll(t, 2), hero.name) };
      };
    };
  };

  func strike(t : Turn, target : Hit, dmg : Nat, by : Text) {
    switch (target) {
      case (#monster(i)) { hurtMonster(t, i, dmg, by) };
      case (#hero(j)) { hurtHero(t, j, dmg, by) };
    };
  };

  func hitPos(t : Turn, target : Hit) : Pos {
    switch (target) { case (#monster(i)) t.monsters[i].pos; case (#hero(j)) t.heroes[j].pos };
  };

  func adjacentFoes(t : Turn, h : Nat) : [Hit] {
    let at = t.heroes[h].pos;
    let foes = List.empty<Hit>();
    for (i in t.monsters.keys()) {
      if (t.monsters[i].hp > 0 and distance(t.monsters[i].pos, at) == 1) foes.add(#monster(i));
    };
    if (t.game.mode == #pvp) {
      for (j in t.heroes.keys()) {
        if (j != h and t.heroes[j].hp > 0 and distance(t.heroes[j].pos, at) == 1) foes.add(#hero(j));
      };
    };
    foes.toArray();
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
          if (t.game.mode == #pvp) {
            for (j in t.heroes.keys()) {
              if (j != h and t.heroes[j].hp > 0 and distance(t.heroes[j].pos, at) <= 2) hurtHero(t, j, 3, "The blast");
            };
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
