import { gainXp, skillPoints, statPoints } from "./character.ts";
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
    case "travel": case "boss": return step >= 1;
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
  if (goal.type === "hunt") return { done: goal.monsters.filter((m) => state.seen?.includes(m)).length, total: goal.monsters.length };
  return null;
}

/** Combat du monde gagné : compte pour une chasse ou un gardien, pour chaque vainqueur. */
export function recordWin(c: Character, encounter: string, content: Content) {
  const current = currentQuest(c, content);
  if (current?.status !== "active") return;
  const { quest: { id, goal } } = current;
  const state = c.quests[id]!;
  if (goal.type === "boss" && goal.encounter === encounter) state.step = 1;
  if (goal.type === "hunt") state.seen = [...new Set([...(state.seen ?? []), ...content.encounters[encounter]!.monsters.filter((m) => goal.monsters.includes(m))])];
}
/** Le personnage sait-il se servir des capsules ? */
export const canTravel = (c: Character, content: Content) => content.quests.some((q) => q.goal.type === "travel" && c.quests[q.id] !== undefined);
export function recordTravel(c: Character, content: Content) {
  const current = currentQuest(c, content);
  if (current?.status === "active" && current.quest.goal.type === "travel") c.quests[current.quest.id]!.step = 1;
}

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
  c.coins += current.quest.reward.coins;
  c.berries = Math.min(content.rules.berryMax, c.berries + current.quest.reward.berries);
  gainXp(c, current.quest.reward.xp, content);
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
