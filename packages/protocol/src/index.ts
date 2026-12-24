import type { Character, CombatEvent, CombatState, FightCommand, Refusal, Stat } from "@mmo/game-core";

/** Ce que le navigateur et le serveur s'envoient. */
export const WORLD_ROOM = "monde";
export const PORT = 2567;
export const NAME = { min: 2, max: 16 };

/** Distances en tuiles. */
export const AURA = 5;
export const CONTACT = 0.9;
export const CARE_REACH = 2.5;
/** Distance pour parler à un habitant ou pousser une porte. */
export const TALK_REACH = 2.2;

export const PASSWORD = { min: 6, max: 100 };
export const PARTY_MAX = 8;

/** Trois façons d'entrer : créer son personnage, donner son mot de passe, ou le jeton gardé par le navigateur. */
export type JoinOptions = (
  | { mode: "create"; name: string; password: string; creature: string }
  | { mode: "login"; name: string; password: string }
  | { mode: "token"; token: string }
) & {
  /** Numéro de construction de la page. */
  version?: string | undefined;
};
/** Le jeton gardé par le navigateur ne vaut plus rien : il faut redonner son mot de passe. */
export const EXPIRED = "Reconnecte-toi avec ton mot de passe.";

/** Un pas demandé par le joueur. Le serveur calcule la position lui-même. */
export type MoveInput = { seq: number; x: number; y: number };

/** Refus d'entrée : la page date d'avant la dernière mise à jour. */
export const OUTDATED = "Recharge la page : le jeu a été mis à jour.";

/** Lieu d'un joueur : chaîne vide dehors, sinon l'intérieur, son bâtiment, et à qui est cette copie. */
export const placeId = (interior: string, building: string, owner: string) => `${interior}/${building}/${owner}`;
export const parsePlace = (id: string) => { const [interior = "", building = ""] = id.split("/"); return { interior, building }; };

/** Messages du navigateur vers le serveur. */
export type ToServer = {
  move: MoveInput;
  joinFight: string;
  fight: FightCommand;
  spells: string[];
  berry: null;
  /** Acheter un objet à un marchand proche. */
  buy: string;
  /** Utiliser un objet du sac, hors combat. */
  use: string;
  /** Sertir une gemme du sac, ou retirer celle d'un emplacement. */
  setGem: string;
  takeGem: number;
  /** À la table de sertissage : améliorer cette gemme. */
  upgrade: string;
  /** À la statue : choisir ce talent. */
  pray: string;
  /** Au bassin d'un centre de soin, ou à un nid tiède. */
  heal: null;
  /** Depuis une capsule, vers celle d'un autre centre de soin débloqué. */
  travel: string;
  /** « Je suis marqué en combat mais je ne le vois pas » : le serveur renvoie tout. */
  sync: null;
  /** Groupe : identifiants publics des joueurs. */
  invite: string;
  answer: { from: string; accept: boolean };
  leaveParty: null;
  autoJoin: boolean;
  quest: { id: string; action: "accept" | "finish" };
  /** Entrer dans un bâtiment, puis en sortir. */
  enter: string;
  exit: null;
  /** Points de caractéristique à placer, validés ensemble. */
  spend: Partial<Record<Stat, number>>;
  learn: string;
  improve: string;
  /** À l'autel du temple : reprendre tous ses points. */
  respec: null;
};

/** Le terrain est déjà connu du navigateur, et le tirage au sort reste secret. */
export type SharedState = Omit<CombatState, "arena" | "rng"> & { arena: string };
export type FightOutcome = { won: boolean; xp: number; coins: number; hp: number; berry: boolean; /** Objets de quête, gemmes et minerais trouvés. */ loot: string[]; level: number; levelUp: boolean };
export type FightUpdate = {
  /** Vrai à l'ouverture ou au retour dans un combat : repartir de zéro. */
  fresh: boolean;
  /** Combat d'apprentissage : sans chronomètre, avec des conseils. */
  tutorial: boolean;
  you: string;
  state: SharedState;
  events: CombatEvent[];
  remainingMs: number;
  outcome?: FightOutcome;
};
/** Messages du serveur vers un seul navigateur. */
export type ToClient = {
  hero: Character;
  welcome: { token: string | null; durable: boolean; autoJoin: boolean };
  invited: { from: string; name: string };
  notice: string;
  fight: FightUpdate;
  refused: Refusal | "too-far" | "busy" | "not-invited";
  /** Sorti du combat pendant la préparation. */
  fightLeft: null;
};

export type PlayerView = {
  /** Identifiant public, stable d'une connexion à l'autre. */
  id: string;
  /** Groupe, ou chaîne vide. */
  party: string;
  name: string; creature: string; level: number; x: number; y: number; seq: number; moving: boolean; online: boolean;
  /** Combat en cours, ou chaîne vide. */
  fight: string;
  /** Lieu, voir `placeId`. */
  place: string;
  title: string;
};
export type GroupView = { encounter: string; x: number; y: number; place: string };
export type FightView = { encounter: string; x: number; y: number; open: boolean; seconds: number; players: number; place: string };
export type WorldView = { players: Map<string, PlayerView>; groups: Map<string, GroupView>; fights: Map<string, FightView>; /** Groupes vaincus dans chaque intérieur, séparés par des virgules. */ places: Map<string, { cleared: string }> };

export const cleanName = (raw: unknown) => (typeof raw === "string" ? raw.normalize("NFC").replace(/\s+/g, " ").trim() : "");
export const validName = (name: string) =>
  name.length >= NAME.min && name.length <= NAME.max && /^[\p{L}\p{N}][\p{L}\p{N} '_-]*$/u.test(name);
