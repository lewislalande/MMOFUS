export type Pos = { x: number; y: number };
export type Side = "players" | "monsters";
export type Tile = "floor" | "rock" | "hole";

export type Rules = {
  ap: number;
  mp: number;
  prepSeconds: number;
  turnSeconds: number;
  maxPlayers: number;
  maxMonsters: number;
  equippedSpells: number;
  nativeBonus: number;
  strongMultiplier: number;
  weakMultiplier: number;
  maxResistance: number;
  burnDamage: number;
  burnTurns: number;
  slowMp: number;
  /** Tours pendant lesquels une cible reste trempée ou ralentie pour les enchaînements. */
  stateTurns: number;
  /** Dégâts par case de poussée bloquée, et maximum d'un seul choc. */
  collisionDamage: number;
  collisionMax: number;
  xpBonusPerExtraPlayer: number;
  maxLevel: number;
  xpPerLevel: number;
  hpPerLevel: number;
  /** Points gagnés à chaque niveau, et valeur d'un point dans chaque caractéristique. */
  statPointsPerLevel: number;
  skillPointsPerLevel: number;
  statValue: Stats;
  maxSpellRank: number;
  spellRankBonus: number;
  /** Emplacements du bracelet. */
  braceletSlots: number;
  berryHeal: number;
  berryStart: number;
  berryMax: number;
  berryDropChance: number;
  monsterHpPerLevel: number;
  monsterPowerPerLevel: number;
  monsterXpPerLevel: number;
};

export const STATS = ["vitality", "power", "initiative", "resistance"] as const;
export type Stat = (typeof STATS)[number];
export type Stats = Record<Stat, number>;

/** Qui subit l'effet parmi les cibles touchées : tous par défaut, « others » pour tous sauf le lanceur. */
export type Who = "foes" | "allies" | "others";
export type Effect = (
  | { type: "damage"; min: number; max: number; lifesteal?: number | undefined }
  | { type: "heal"; min: number; max: number }
  | { type: "shield"; amount: number }
  | { type: "push"; cells: number }
  | { type: "burn" }
  /** Trempe la cible : prépare un enchaînement. */
  | { type: "soak" }
  /** PM retirés au prochain tour, sinon la valeur des règles. */
  | { type: "slow"; mp?: number | undefined }
  /** PM gagnés : tout de suite pour le lanceur, à son prochain tour pour un allié. */
  | { type: "haste"; mp: number }
  /** Pose un rocher sur une case libre, pour quelques tours de table. */
  | { type: "stone"; rounds: number }
) & { who?: Who | undefined };

/**
 * Enchaînement : ce que le sort gagne sur une cible déjà en feu, trempée ou ralentie.
 * « cornered » : la poussée du sort bute sur un obstacle ; le choc est alors tout le bonus.
 */
export type Combo = {
  on: "burning" | "soaked" | "slowed" | "cornered";
  /** Dégâts en plus, en %. */
  damage?: number | undefined;
  /** Cases de poussée, à la place de celles du sort. */
  push?: number | undefined;
  /** Part des dégâts rendue au lanceur, à la place de celle du sort. */
  lifesteal?: number | undefined;
};

export type Spell = {
  id: string;
  name: string;
  element: string;
  ap: number;
  minRange: number;
  maxRange: number;
  /** Le sort ne part que dans l'axe du lanceur. */
  straightLine: boolean;
  /** « around » : toutes les cases à `radius` ou moins du lanceur. */
  area: "single" | "cross" | "around";
  radius: number;
  /** Lancers maximum par tour. */
  perTurn?: number | undefined;
  /** 2 = une fois tous les 2 tours. */
  everyTurns?: number | undefined;
  /** Annoncé : les cases sont marquées maintenant, et frappées au début du tour suivant du lanceur. */
  windup?: boolean | undefined;
  /** `false` : le sort passe par-dessus les obstacles et les combattants. */
  sight?: boolean | undefined;
  combo?: Combo | undefined;
  effects: Effect[];
};

export type Element = { id: string; name: string; beats: string[] };

export type Creature = {
  id: string;
  name: string;
  element: string;
  hp: number;
  initiative: number;
  power: number;
  /** PM propres à la créature, sinon ceux des règles. */
  mp?: number | undefined;
  resistances: Record<string, number>;
};

/** Créature jouable : ses sorts de départ, puis ceux à apprendre et le niveau demandé. */
export type Playable = Creature & { starters: string[]; learns: Record<string, number> };
export type Monster = Creature & { /** « hunter » : mêlée, vise la cible la plus blessée qu'il peut atteindre. */ ai: "melee" | "ranged" | "hunter"; spells: string[]; xp: number; coins: number; /** Minerai laissé à coup sûr. */ ore?: string | undefined;
  /** PA propres à ce monstre, sinon ceux des règles. */
  ap?: number | undefined;
  /** En donjon : PV en plus par joueur supplémentaire, compté jusqu'à `upTo` joueurs. */
  perPlayer?: { hp: number; upTo: number } | undefined;
  /** Coquille : résistance à tout, en %. Un choc la brise jusqu'à la fin du tour suivant du monstre. */
  shell?: number | undefined;
  /** Ce qu'il dit : au début, coquille brisée, vaincu. */
  lines?: { start: string; cracked: string; ko: string } | undefined };

/** `tiles[y][x]` */
export type Arena = {
  id: string;
  width: number;
  height: number;
  theme: "blight" | "house" | "forest" | "cave" | "lake" | "mountain" | "volcano" | "incubator";
  tiles: Tile[][];
  playerStarts: Pos[];
  monsterStarts: Pos[];
};

/** Potion : rend des PV hors combat. `max` : quantité portée au plus. */
export type Item = { id: string; name: string; heal: number; price: number; max: number };
/** Gemme à sertir sur le bracelet : autant de points de caractéristique gagnés. */
export type Gem = { id: string; name: string; stat: Stat; points: number;
  /** Ce qu'elle devient à la table de sertissage, et les minerais demandés. */
  next?: { gem: string; ores: Record<string, number> } | undefined;
};
export type Ore = { id: string; name: string };
/** Don permanent, choisi à la statue parmi ceux de son élément. */
export type TalentEffect =
  /** Tes brûlures durent plus longtemps. */
  | { type: "burn"; turns: number }
  /** Dégâts en plus, en %, tant que tu as moins de `below` de tes PV. */
  | { type: "rage"; percent: number; below: number }
  /** Tes sorts de soin rendent plus, en %. */
  | { type: "healing"; percent: number }
  /** PM en plus à ton premier tour. */
  | { type: "firstMp"; mp: number }
  /** Dégâts à qui te blesse au contact. */
  | { type: "thorns"; damage: number }
  /** PV rendus au début de chacun de tes tours. */
  | { type: "regen"; hp: number }
  /** On ne peut pas te pousser. */
  | { type: "steady" }
  /** Bouclier dès le début du combat, jusqu'à ton deuxième tour. */
  | { type: "startShield"; amount: number };
export type Talent = { id: string; name: string; element: string; effect: TalentEffect };
export type Quest = {
  id: string;
  name: string;
  /** Habitant qui la donne, et celui à qui on la rend si c'est un autre. */
  giver: string;
  to?: string | undefined;
  goal:
    /** Vider, seul, les salles d'un bâtiment. */
    | { type: "rooms"; building: string; encounters: string[] }
    /** Dépenser au moins un point de chaque sorte. */
    | { type: "points" }
    /** Débloquer un centre de soin. */
    | { type: "center"; building: string }
    /** Voyager une fois avec une capsule. Accepter cette quête apprend à s'en servir. */
    | { type: "travel" }
    /** Améliorer une gemme. Accepter cette quête apprend à se servir de la table de sertissage. */
    | { type: "upgrade" }
    /** Battre au moins un monstre de chaque espèce. */
    /** `loot` : objet de quête laissé à coup sûr par chaque espèce. */
    | { type: "hunt"; monsters: string[]; loot?: Record<string, string> | undefined }
    /** Vider entièrement ce donjon. */
    | { type: "dungeon"; building: string; encounters: string[] }
    /** Gagner ces combats, puis choisir un talent à la statue. `then` : l'objectif une fois les combats gagnés. */
    | { type: "shrine"; encounters: string[]; then: string }
    /** Gagner ce combat, seul ou à plusieurs. */
    /** `hidden` : l'endroit n'est pas indiqué, il faut le trouver. */
    | { type: "boss"; encounter: string; loot?: string | undefined; hidden?: boolean | undefined };
  reward: { xp: number; berries: number; coins: number; bracelet?: boolean | undefined; gems?: string[] | undefined; title?: string | undefined };
  /** Ce qu'il faut faire, puis où revenir. */
  objective: string;
  back: string;
  offer: string[];
  reminder: string[];
  thanks: string[];
};

/** Groupe de monstres visible dans le monde, avec sa difficulté annoncée. */
export type Encounter = {
  id: string; name: string; arena: string; level: number; monsters: string[];
  difficulty: "facile" | "moyenne" | "difficile" | "extrême";
  /** En donjon : monstres ajoutés un par un à partir du cinquième joueur. */
  extra?: string[] | undefined;
  /** Conseil affiché avant d'entrer dans le combat. */
  hint?: string | undefined;
  /** Gemmes que ce gardien laisse parfois. */
  gems?: { ids: string[]; chance: number } | undefined;
  /** Réservé à une quête : absent du monde et de l'entraînement. */
  quest?: boolean | undefined;
};

export type Content = {
  rules: Rules;
  elements: Record<string, Element>;
  spells: Record<string, Spell>;
  creatures: Record<string, Playable>;
  monsters: Record<string, Monster>;
  arenas: Record<string, Arena>;
  encounters: Record<string, Encounter>;
  /** Dans l'ordre où elles se débloquent. */
  quests: Quest[];
  items: Record<string, Item>;
  gems: Record<string, Gem>;
  ores: Record<string, Ore>;
  talents: Record<string, Talent>;
};

export type Unit = {
  id: string;
  name: string;
  side: Side;
  /** Identifiant du monstre dans le contenu, absent pour un joueur. */
  monsterId?: string;
  /** Créature du joueur, pour l'afficher. */
  creature?: string;
  element: string;
  pos: Pos;
  hp: number;
  maxHp: number;
  ap: number;
  maxAp: number;
  mp: number;
  maxMp: number;
  initiative: number;
  power: number;
  resistances: Record<string, number>;
  spells: string[];
  /** Rang des sorts améliorés ; 1 sinon. */
  ranks: Record<string, number>;
  ready: boolean;
  /** Parti ou abandonné : ne revient plus dans ce combat. */
  left: boolean;
  /** Nombre de tours commencés. */
  turns: number;
  casts: Record<string, { turn: number; count: number }>;
  burnTurns: number;
  /** PM perdus, puis gagnés, au prochain tour. */
  slowed: number;
  hasted: number;
  /** Tours pendant lesquels un enchaînement peut encore profiter de cet état. */
  soakTurns: number;
  slowTurns: number;
  shield: number;
  talent: string | null;
  /** Coquille, en %, et tour à la fin duquel elle se referme si elle est brisée (0 sinon). */
  shell: number;
  cracked: number;
};

export type CombatState = {
  arena: Arena;
  phase: "preparation" | "active" | "ended";
  units: Unit[];
  /** Rochers posés par des sorts, jusqu'au tour de table `until`. */
  stones: { x: number; y: number; until: number }[];
  /** Cases annoncées, frappées au prochain tour du lanceur. */
  marks: { unit: string; spell: string; cells: Pos[] }[];
  order: string[];
  turnIndex: number;
  round: number;
  /** Niveau des monstres. */
  level: number;
  rng: number;
  winner: Side | null;
};

export type Action =
  | { type: "move"; to: Pos }
  | { type: "cast"; spell: string; target: Pos }
  | { type: "endTurn" };

export type CombatEvent =
  | { type: "joined"; unit: string }
  | { type: "started"; order: string[] }
  | { type: "turnStarted"; unit: string; round: number }
  | { type: "moved"; unit: string; path: Pos[] }
  | { type: "cast"; unit: string; spell: string; target: Pos }
  | { type: "damaged"; unit: string; amount: number; absorbed: number; cause: "spell" | "burn" | "collision" | "thorns" }
  | { type: "healed"; unit: string; amount: number }
  | { type: "shielded"; unit: string; amount: number }
  | { type: "pushed"; unit: string; to: Pos }
  | { type: "status"; unit: string; status: "burn" | "soak" | "slow" | "haste" | "cracked" }
  /** Le sort profite d'un enchaînement sur cette cible. */
  | { type: "combo"; unit: string; spell: string }
  /** Une frappe annoncée, puis la frappe elle-même. */
  | { type: "marked" | "struck"; unit: string; spell: string; cells: Pos[] }
  | { type: "stone"; pos: Pos }
  | { type: "stoneGone"; pos: Pos }
  | { type: "knockedOut"; unit: string }
  | { type: "left"; unit: string }
  | { type: "ended"; winner: Side };

export type Refusal =
  | "wrong-phase" | "combat-full" | "already-joined" | "knocked-out" | "invalid-spells"
  | "unknown-unit" | "invalid-start" | "not-your-turn" | "unreachable" | "not-enough-mp"
  | "unknown-spell" | "not-enough-ap" | "out-of-range" | "not-in-line" | "no-line-of-sight"
  | "no-target" | "cell-taken" | "invalid-cell" | "cast-limit" | "cooldown";

export type Result = { ok: true; events: CombatEvent[] } | { ok: false; reason: Refusal };

export type Character = {
  id: string;
  name: string;
  creature: string;
  level: number;
  xp: number;
  hp: number;
  berries: number;
  /** Pièces laissées par les humains. */
  coins: number;
  /** Objets du sac : identifiant et quantité. */
  items: Record<string, number>;
  /** Gemmes du sac, et gemmes serties. Pas de bracelet avant la quête du lac. */
  gems: Record<string, number>;
  bracelet: string[] | null;
  ores: Record<string, number>;
  talent: string | null;
  /** Titre affiché sous le nom. */
  title: string | null;
  /** Sorts équipés, parmi ceux connus. */
  spells: string[];
  known: string[];
  ranks: Record<string, number>;
  stats: Stats;
  /** `seen` : espèces déjà battues, pour une quête de chasse. */
  quests: Record<string, { step: number; done: boolean; seen?: string[] }>;
  /** Centres de soin débloqués, en plus de celui du village. */
  centers: string[];
};
