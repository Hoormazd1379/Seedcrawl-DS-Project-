import Blob "mo:core/Blob";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Nat8 "mo:core/Nat8";
import Principal "mo:core/Principal";
import Random "mo:core/Random";
import Result "mo:core/Result";
import Types "types";
import Rules "lib/Rules";

actor {
  let games = Map.empty<Nat, Types.Game>();
  var nextId = 1;

  type Reply = Result.Result<Types.Game, Types.Error>;

  public shared ({ caller }) func createGame(name : Text, seed : ?Nat32, mode : Types.Mode) : async Reply {
    if (caller.isAnonymous()) return #err(#anonymous);
    if (not validName(name)) return #err(#badName);
    let s = switch (seed) {
      case (?s) s;
      case null {
        let bytes = (await Random.blob()).toArray();
        bytes[0].toNat32() << 24 | bytes[1].toNat32() << 16 | bytes[2].toNat32() << 8 | bytes[3].toNat32();
      };
    };
    let game = Rules.newGame(nextId, mode, s, caller, name);
    games.add(nextId, game);
    nextId += 1;
    #ok(game);
  };

  public shared ({ caller }) func joinGame(id : Nat, name : Text) : async Reply {
    if (caller.isAnonymous()) return #err(#anonymous);
    if (not validName(name)) return #err(#badName);
    update(id, func g = Rules.join(g, caller, name));
  };

  public shared ({ caller }) func addBot(id : Nat) : async Reply {
    if (caller.isAnonymous()) return #err(#anonymous);
    update(id, func g = Rules.addBot(g, caller));
  };

  public shared ({ caller }) func startGame(id : Nat) : async Reply {
    if (caller.isAnonymous()) return #err(#anonymous);
    update(id, func g = Rules.start(g, caller));
  };

  public shared ({ caller }) func act(id : Nat, action : Types.Action) : async Reply {
    if (caller.isAnonymous()) return #err(#anonymous);
    update(id, func g = Rules.act(g, caller, action));
  };

  public shared ({ caller }) func closeGame(id : Nat) : async Result.Result<(), Types.Error> {
    if (caller.isAnonymous()) return #err(#anonymous);
    let game = games.get(id) ?? return #err(#notFound);
    if (not Rules.canClose(game, caller)) return #err(#notHost);
    games.remove(id);
    #ok;
  };

  public query func getGame(id : Nat) : async ?Types.Game {
    games.get(id);
  };

  func update(id : Nat, f : Types.Game -> Reply) : Reply {
    let game = games.get(id) ?? return #err(#notFound);
    let result = f(game);
    switch (result) {
      case (#ok(next)) { games.add(id, next) };
      case (#err(_)) {};
    };
    result;
  };

  func validName(name : Text) : Bool {
    name.size() > 0 and name.size() <= 16;
  };
};
