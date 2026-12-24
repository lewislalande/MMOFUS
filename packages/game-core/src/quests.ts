import { gainXp, skillPoints, statPoints } from "./character.ts";
import { giveGem } from "./gems.ts";
import type { Character, Content, Quest } from "./types.ts";

export type QuestStatus = "available" | "active" | "ready";

/** Quête en cours, ou la suivante à proposer. Null quand tout est fait. */
export function currentQuest(c: Character, content: Content): { quest: Quest; status: QuestStatus } | null {
  const quest = content.quests.find((q) => !c.quests[q.id]?.done);
  if (!quest) return null;
  return { quest, status: !c.quests[quest.id] ? "available" : goalReached(c, quest, content) ? "ready" : "active" };
}

function goalReached(c: Character, q: Quest, content: Content): boolean {
  const { step, seen = [] } = c.quests[q.id]!;
  const { goal } = q;
  switch (goal.type) {
    case "rooms": return step >= goal.encounters.length;
    case "center": return c.centers.includes(goal.building);
    case "travel": case "upgrade": case "boss": return step >= 1;
    case "dungeon": return goal.encounters.every((e) => seen.includes(e));
    case "shrine": return goal.encounters.every((e) => seen.includes(e)) && c.talent !== null;
    case "hunt": return goal.monsters.every((m) => seen.includes(m));
    case "points": {
      const { statPointsPerLevel, skillPointsPerLevel } = content.rules;
      return statPoints(c, content) < (c.level - 1) * statPointsPerLevel && skillPoints(c, content) < (c.level - 1) * skillPointsPerLevel;
    }
  }
}

/** Avancement chiffré de la quête en cours, s'il y en a un. */
export function questProgress(c: Character, content: Content): { done: number; total: number } | null {
  const current = currentQuest(c, content);
  const state = current && c.quests[current.quest.id];
  if (!state) return null;
  const { goal } = current.quest;
  if (goal.type === "rooms") return { done: state.step, total: goal.encounters.length };
  if (goal.type === "shrine" || goal.type === "dungeon") return { done: state.seen?.length ?? 0, total: goal.encounters.length };
  if (goal.type === "hunt") return { done: goal.monsters.filter((m) => state.seen?.includes(m)).length, total: goal.monsters.length };
  return null;
}

/** Objets de quête dans le sac : ils s'en vont quand la quête est rendue. */
export function questLoot(c: Character, content: Content): string[] {
  const current = currentQuest(c, content);
  const state = current && c.quests[current.quest.id];
  if (!state) return [];
  const { goal } = current.quest;
  if (goal.type === "boss") return goal.loot && state.step >= 1 ? [goal.loot] : [];
  if (goal.type === "hunt") return (state.seen ?? []).flatMap((m) => goal.loot?.[m] ?? []);
  return [];
}

/** Combat du monde gagné : compte pour une chasse ou un gardien, pour chaque vainqueur. */
export function recordWin(c: Character, encounter: string, content: Content) {
  const current = currentQuest(c, content);
  if (current?.status !== "active") return;
  const { quest: { id, goal } } = current;
  const state = c.quests[id]!;
  if (goal.type === "boss" && goal.encounter === encounter) state.step = 1;
  if ((goal.type === "shrine" || goal.type === "dungeon") && goal.encounters.includes(encounter)) state.seen = [...new Set([...(state.seen ?? []), encounter])];
  if (goal.type === "hunt") state.seen = [...new Set([...(state.seen ?? []), ...content.encounters[encounter]!.monsters.filter((m) => goal.monsters.includes(m))])];
}
/** A-t-il accepté une quête de cette sorte ? C'est elle qui apprend. */
const learned = (c: Character, content: Content, test: (goal: Quest["goal"]) => boolean) => content.quests.some((q) => c.quests[q.id] !== undefined && test(q.goal));
/** Le personnage sait-il se servir des capsules ? */
export const canTravel = (c: Character, content: Content) => learned(c, content, (g) => g.type === "travel");
/** Sait-il se servir de la table de sertissage ? */
export const canUpgrade = (c: Character, content: Content) => learned(c, content, (g) => g.type === "upgrade");
/** La statue répond à qui a nettoyé la grotte. */
export const canPray = (c: Character, content: Content) => content.quests.some(({ id, goal }) => {
  const state = c.quests[id];
  return goal.type === "shrine" && state !== undefined && (state.done || goal.encounters.every((e) => state.seen?.includes(e)));
});
/** Choisit un talent de son élément, ou en change. */
export function chooseTalent(c: Character, id: string, content: Content): boolean {
  if (!canPray(c, content) || c.talent === id || !Object.hasOwn(content.talents, id) || content.talents[id]!.element !== content.creatures[c.creature]!.element) return false;
  c.talent = id;
  return true;
}
/** Minerais ramassés après une victoire, une fois qu'on sait les reconnaître. */
export function gatherOres(c: Character, encounter: string, content: Content): string[] {
  if (!learned(c, content, (g) => g.type === "hunt" && g.monsters.some((m) => content.monsters[m]!.ore))) return [];
  const found = content.encounters[encounter]!.monsters.flatMap((m) => content.monsters[m]!.ore ?? []);
  for (const id of found) c.ores[id] = (c.ores[id] ?? 0) + 1;
  return found;
}
export function recordTravel(c: Character, content: Content) {
  const current = currentQuest(c, content);
  if (current?.status === "active" && current.quest.goal.type === "travel") c.quests[current.quest.id]!.step = 1;
}
/** Table de sertissage : améliore une gemme du sac, sinon une gemme sertie, qui reste en place. */
export function upgradeGem(c: Character, id: string, content: Content): boolean {
  const next = Object.hasOwn(content.gems, id) ? content.gems[id]!.next : undefined;
  if (!next || !canUpgrade(c, content) || !canPay(c, next.ores)) return false;
  const slot = c.bracelet?.indexOf(id) ?? -1;
  if ((c.gems[id] ?? 0) > 0) {
    if (--c.gems[id]! === 0) delete c.gems[id];
    giveGem(c, next.gem);
  } else if (slot >= 0) c.bracelet![slot] = next.gem;
  else return false;
  for (const [ore, n] of Object.entries(next.ores)) if ((c.ores[ore]! -= n) === 0) delete c.ores[ore];
  const current = currentQuest(c, content);
  if (current?.status === "active" && current.quest.goal.type === "upgrade") c.quests[current.quest.id]!.step = 1;
  return true;
}
export const canPay = (c: Character, ores: Record<string, number>) => Object.entries(ores).every(([id, n]) => (c.ores[id] ?? 0) >= n);

export function acceptQuest(c: Character, id: string, content: Content): boolean {
  const current = currentQuest(c, content);
  if (current?.quest.id !== id || current.status !== "available") return false;
  c.quests[id] = { step: 0, done: false };
  return true;
}

export function finishQuest(c: Character, id: string, content: Content): boolean {
  const current = currentQuest(c, content);
  if (current?.quest.id !== id || current.status !== "ready") return false;
  c.quests[id]!.done = true;
  const { reward } = current.quest;
  c.coins += reward.coins;
  if (reward.title) c.title = reward.title;
  if (reward.bracelet) c.bracelet ??= [];
  for (const gem of reward.gems ?? []) giveGem(c, gem);
  c.berries = Math.min(content.rules.berryMax, c.berries + reward.berries);
  gainXp(c, reward.xp, content);
  return true;
}

/** Prochaine salle à vider dans ce bâtiment, si la quête en cours s'y passe. */
export function nextRoom(c: Character, building: string, content: Content): { encounter: string; index: number; total: number } | null {
  const current = currentQuest(c, content);
  if (current?.status !== "active" || current.quest.goal.type !== "rooms" || current.quest.goal.building !== building) return null;
  const { encounters } = current.quest.goal;
  const index = c.quests[current.quest.id]!.step;
  return { encounter: encounters[index]!, index, total: encounters.length };
}
/** À appeler quand la salle est gagnée. Une salle déjà comptée ne compte pas deux fois. */
export function clearRoom(c: Character, building: string, encounter: string, content: Content) {
  const room = nextRoom(c, building, content);
  if (room?.encounter === encounter) c.quests[currentQuest(c, content)!.quest.id]!.step++;
}
