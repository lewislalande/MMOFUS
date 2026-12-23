import type { Character, CombatEvent, CombatState, FightCommand, Refusal } from "@mmo/game-core";

/** Ce que le navigateur et le serveur s'envoient. */
export const WORLD_ROOM = "monde";
export const PORT = 2567;
export const NAME = { min: 2, max: 16 };

/** Distances en tuiles. */
export const AURA = 5;
export const CONTACT = 0.9;
export const CARE_REACH = 2.5;

export type JoinOptions = {
  name: string;
  creature: string;
  /** Clé secrète gardée par le navigateur : elle permet de reprendre son personnage après un rechargement. */
  key: string;
  /** Numéro de construction de la page. */
  version?: string | undefined;
};

/** Un pas demandé par le joueur. Le serveur calcule la position lui-même. */
export type MoveInput = { seq: number; x: number; y: number };

/** Messages du navigateur vers le serveur. */
/** Refus d'entrée : la page date d'avant la dernière mise à jour. */
export const OUTDATED = "Recharge la page : le jeu a été mis à jour.";

export type ToServer = {
  move: MoveInput;
  joinFight: string;
  fight: FightCommand;
  spells: string[];
  berry: null;
  heal: null;
  /** « Je suis marqué en combat mais je ne le vois pas » : le serveur renvoie tout. */
  sync: null;
};

/** Le terrain est déjà connu du navigateur, et le tirage au sort reste secret. */
export type SharedState = Omit<CombatState, "arena" | "rng"> & { arena: string };
export type FightOutcome = { won: boolean; xp: number; hp: number; berry: boolean; level: number; levelUp: boolean };
export type FightUpdate = {
  /** Vrai à l'ouverture ou au retour dans un combat : repartir de zéro. */
  fresh: boolean;
  you: string;
  state: SharedState;
  events: CombatEvent[];
  remainingMs: number;
  outcome?: FightOutcome;
};
/** Messages du serveur vers un seul navigateur. */
export type ToClient = {
  hero: Character;
  fight: FightUpdate;
  refused: Refusal | "too-far" | "busy";
  /** Sorti du combat pendant la préparation. */
  fightLeft: null;
};

export type PlayerView = {
  name: string; creature: string; level: number; x: number; y: number; seq: number; moving: boolean; online: boolean;
  /** Combat en cours, ou chaîne vide. */
  fight: string;
};
export type GroupView = { encounter: string; x: number; y: number };
export type FightView = { encounter: string; x: number; y: number; open: boolean; seconds: number; players: number };
export type WorldView = { players: Map<string, PlayerView>; groups: Map<string, GroupView>; fights: Map<string, FightView> };

export const cleanName = (raw: unknown) => (typeof raw === "string" ? raw.normalize("NFC").replace(/\s+/g, " ").trim() : "");
export const validName = (name: string) =>
  name.length >= NAME.min && name.length <= NAME.max && /^[\p{L}\p{N}][\p{L}\p{N} '_-]*$/u.test(name);
