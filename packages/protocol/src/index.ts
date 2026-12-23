/** Ce que le navigateur et le serveur s'envoient. */
export const WORLD_ROOM = "monde";
export const PORT = 2567;
export const NAME = { min: 2, max: 16 };

export type JoinOptions = {
  name: string;
  creature: string;
  /** Clé secrète gardée par le navigateur : elle permet de reprendre son personnage après un rechargement. */
  key: string;
};

/** Un pas demandé par le joueur. Le serveur calcule la position lui-même. */
export type MoveInput = { seq: number; x: number; y: number };

export type PlayerView = { name: string; creature: string; x: number; y: number; seq: number; moving: boolean; online: boolean };
export type GroupView = { encounter: string; x: number; y: number };
export type WorldView = { players: Map<string, PlayerView>; groups: Map<string, GroupView> };

export const cleanName = (raw: unknown) => (typeof raw === "string" ? raw.normalize("NFC").replace(/\s+/g, " ").trim() : "");
export const validName = (name: string) =>
  name.length >= NAME.min && name.length <= NAME.max && /^[\p{L}\p{N}][\p{L}\p{N} '_-]*$/u.test(name);
