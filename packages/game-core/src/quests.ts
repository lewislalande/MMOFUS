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
  if (q.goal.type === "rooms") return c.quests[q.id]!.step >= q.goal.encounters.length;
  const { statPointsPerLevel, skillPointsPerLevel } = content.rules;
  return statPoints(c, content) < (c.level - 1) * statPointsPerLevel && skillPoints(c, content) < (c.level - 1) * skillPointsPerLevel;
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
