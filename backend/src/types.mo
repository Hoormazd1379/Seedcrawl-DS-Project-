module {
  public type Pos = { x : Nat; y : Nat };

  public type Mode = { #coop; #pvp };

  public type Dir = { #up; #down; #left; #right };
  public type Action = { #move : Dir; #shoot : Dir; #endTurn };

  public type Weapon = { #dagger; #sword; #axe; #bow };

  public type Hero = {
    owner : Principal;
    name : Text;
    pos : Pos;
    hp : Nat;
    armor : Nat;
    weapon : Weapon;
    gold : Nat;
    bot : Bool;
  };

  public type MonsterKind = { #slime; #skeleton; #goblin };
  public type Monster = { kind : MonsterKind; pos : Pos; hp : Nat };

  public type ItemKind = { #potion; #gold; #shield; #rune; #weapon : Weapon };
  public type Item = { kind : ItemKind; pos : Pos };

  public type Fx = {
    #lunge : { from : Pos; to : Pos };
    #arrow : { from : Pos; to : Pos };
    #blast : Pos;
    #damage : { at : Pos; amount : Nat; blocked : Nat };
    #heal : { at : Pos; amount : Nat };
  };

  public type Level = {
    tiles : [Nat8];
    starts : [Pos];
    stairs : ?Pos;
    monsters : [Monster];
    items : [Item];
  };

  public type Status = { #lobby; #playing; #won; #lost };

  public type Game = {
    id : Nat;
    mode : Mode;
    seed : Nat32;
    depth : Nat;
    status : Status;
    width : Nat;
    height : Nat;
    tiles : [Nat8];
    stairs : ?Pos;
    heroes : [Hero];
    monsters : [Monster];
    items : [Item];
    turn : Nat;
    actionsLeft : Nat;
    moves : Nat;
    fx : [Fx];
    log : [Text];
  };

  public type Error = {
    #notFound;
    #anonymous;
    #badName;
    #notInLobby;
    #full;
    #alreadyJoined;
    #notInParty;
    #notPlaying;
    #notYourTurn;
    #blocked;
    #noBow;
    #notHost;
    #needOpponent;
    #arenaOnly;
  };
};
