import {
  activeUnits, affectedCells, castRefusal, comboTargets, currentUnit, distance, findUnit, isActive, posKey, previewCast, reachable, samePos, terrain, unitAt,
} from "@mmo/game-core";
import type { CombatEvent, CombatState, Content, FightCommand, Pos, Refusal, Unit } from "@mmo/game-core";
import type { FightOutcome, FightUpdate } from "@mmo/protocol";
import { startBoard } from "./board.ts";
import type { Board, Overlay, Tint } from "./board.ts";
import "./fight.css";
import { spriteUrl } from "./sprites.ts";
import { describeEvent, describeSpell, lineOf, rangeText, REFUSALS, STATES } from "./text.ts";

const MARKUP = `
<main id="fight" hidden>
  <div id="order"></div>
  <div id="board" role="application" tabindex="0" aria-label="Plateau. Flèches pour viser, Entrée pour valider."></div>
  <div id="hud"><div id="coach" role="status" hidden></div><div id="stats"></div><div id="info" aria-live="polite"></div><div id="bar"></div></div>
  <details id="side"><summary>Journal du combat</summary><ol id="log"></ol><button id="quit">Abandonner</button></details>
</main>
<dialog id="end"><img id="endimg" alt=""><h2 id="endtitle"></h2><p id="endtext"></p><button id="endok">Continuer</button></dialog>`;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Les noms viennent d'autres joueurs : jamais insérés comme du HTML. */
const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const spriteOf = (u: Unit) => u.monsterId ?? u.creature ?? "";

/**
 * Écran de combat. Il affiche ce qu'on lui donne et envoie des commandes ;
 * il ignore si elles partent vers le serveur ou vers l'entraînement local.
 */
export class FightUi {
  /** Le joueur a fermé l'écran de résultat, ou a quitté pendant la préparation. */
  onClose: () => void = () => {};
  private content: Content;
  private send: (c: FightCommand) => void;
  private state: CombatState | null = null;
  private me = "";
  private board: Board | null = null;
  private queue: FightUpdate[] = [];
  private playing = false;
  private waiting = 0;
  private spell: string | null = null;
  private hover: Pos | null = null;
  private deadline = 0;
  private notice = "";
  /** Combat d'apprentissage : ce que le joueur a déjà fait. */
  private lesson: Set<string> | null = null;

  constructor(content: Content, send: (c: FightCommand) => void) {
    this.content = content;
    this.send = send;
    document.body.insertAdjacentHTML("beforeend", MARKUP);
    $("bar").addEventListener("click", (e) => {
      const b = (e.target as Element).closest("button");
      if (b?.id === "next") this.next(); else this.pick(b?.dataset.cast);
    });
    $("quit").addEventListener("click", () => { if (this.state) this.send({ type: "leave" }); });
    $("endok").addEventListener("click", () => $<HTMLDialogElement>("end").close());
    $("end").addEventListener("close", () => this.close());
    addEventListener("keydown", (e) => this.key(e));
    setInterval(() => this.tick(), 250);
  }

  get open() { return this.state !== null; }

  /** Reçoit la suite du combat. Les animations sont jouées dans l'ordre d'arrivée. */
  receive(update: FightUpdate) {
    this.waiting = 0;
    if (update.fresh) this.queue = [];
    this.queue.push(update);
    if (!this.playing) void this.drain();
  }
  refused(reason: Refusal | string) {
    this.waiting = 0;
    this.notice = REFUSALS[reason as Refusal] ?? "Action impossible.";
    this.refresh();
  }
  close() {
    this.state = null;
    this.queue = [];
    $("fight").hidden = true;
    this.board?.game.loop.sleep();
    this.onClose();
  }

  private async drain() {
    this.playing = true;
    for (let u = this.queue.shift(); u; u = this.queue.shift()) {
      const received = performance.now();
      const arena = this.content.arenas[u.state.arena]!;
      const next: CombatState = { ...u.state, arena, rng: 0 };
      if (u.fresh || !this.state) { this.lesson = u.tutorial ? new Set() : null; await this.start(next, u.you); }
      this.state = next;
      this.refresh();
      for (const e of u.events) {
        // Un nouvel état complet est arrivé (reconnexion) : inutile de finir l'ancienne animation.
        if (this.queue[0]?.fresh) break;
        this.write(e);
        this.learn(e);
        const line = lineOf(e, next, this.content);
        if (line) this.note(`« ${line.text} »`, "say");
        try { if (line) await this.board!.speak(line.unit, line.text); await this.board!.play(e); } catch (error) { console.error("Animation ignorée", error); }
      }
      this.board!.sync(next);
      this.deadline = received + u.remainingMs;
      const mine = findUnit(next, this.me);
      if (u.events.some((e) => e.type === "turnStarted") || (this.spell && (mine?.ap ?? 0) < this.content.spells[this.spell]!.ap)) this.spell = null;
      if (u.events.some((e) => e.type === "cast")) this.spell = null;
      if (u.outcome) { this.playing = false; return this.finish(u.outcome); }
    }
    this.playing = false;
    this.refresh();
  }

  private async start(s: CombatState, me: string) {
    this.me = me;
    this.state = s;
    this.spell = this.hover = null;
    this.notice = "";
    $<HTMLDialogElement>("end").close();
    $("fight").hidden = false;
    $<HTMLDetailsElement>("side").open = innerWidth >= 1000;
    $("log").replaceChildren();
    $("fight").scrollTop = 0;
    this.refresh();
    if (!this.board) {
      this.board = await startBoard($("board"), this.content);
      this.board.onHover = (p) => { if (p && this.hover && samePos(p, this.hover)) return; this.hover = p; this.notice = ""; this.refresh(); };
      this.board.onTap = (p, touch) => this.tap(p, touch);
    }
    this.board.game.loop.wake();
    this.board.show(s, me);
    $("board").focus({ preventScroll: true });
  }

  private finish(o: FightOutcome) {
    const me = this.state && findUnit(this.state, this.me);
    if (me) $<HTMLImageElement>("endimg").src = spriteUrl(spriteOf(me));
    $("endtitle").textContent = o.won ? "Victoire !" : "Défaite";
    $("endtext").textContent = o.won
      ? `+${o.xp} XP${o.coins > 0 ? `, +${o.coins} pièce${o.coins > 1 ? "s" : ""}` : ""}. Il te reste ${o.hp} PV.${o.levelUp ? ` Tu passes au niveau ${o.level} !` : ""}${o.berry ? " Tu trouves une baie de soin." : ""}${o.loot.length ? ` Tu obtiens : ${[...new Set(o.loot)].map((x) => { const n = o.loot.filter((y) => y === x).length; return n > 1 ? `${x} × ${n}` : x; }).join(", ")}.` : ""}`
      : "Tu te réveilles au centre de soin avec tous tes PV. Rien n'est perdu.";
    $<HTMLDialogElement>("end").showModal();
  }

  // ---------- Leçon ----------

  private learn(e: CombatEvent) {
    if (this.lesson && e.type === "combo") this.lesson.add("combo");
    if (!this.lesson || !("unit" in e) || e.unit !== this.me) return;
    if (e.type === "moved") this.lesson.add("move");
    if (e.type === "cast") this.lesson.add("cast");
    if (e.type === "turnStarted" && e.round > 1) this.lesson.add("end");
  }
  /** Conseil adapté à ce que le joueur n'a pas encore essayé. */
  private advice(): string {
    const s = this.state!, me = this.mine!, done = this.lesson!;
    if (s.phase === "preparation") return "Avant un combat, tu choisis ta place : touche une case jaune. Quand tu es prêt, touche « Je suis prêt ».";
    if (s.phase === "ended") return "";
    if (currentUnit(s)?.id !== this.me) return "C'est au tour des monstres. Regarde comment ils avancent et de quelle distance ils frappent.";
    if (!done.has("cast")) {
      if (this.spell) return "Les cases orange sont à portée. Vise un monstre : les dégâts prévus s'affichent. Les cases sombres sont cachées par un obstacle.";
      const reach = me.spells.some((id) => s.units.some((u) => u.side === "monsters" && isActive(u) && castRefusal(s, this.content, me, id, u.pos) === null));
      if (reach) return "Un monstre est à portée ! Choisis un sort en bas. Chaque sort coûte des PA, en jaune.";
      return me.mp > 0 ? "Trop loin pour attaquer. Avance sur une case bleue : chaque case coûte 1 PM." : "Tu n'as plus de PM. Termine ton tour : PA et PM reviennent au prochain.";
    }
    const ready = this.combos()[0];
    if (ready?.near && !done.has("combo")) return `Le bouton doré annonce un bonus : ${this.content.spells[ready.spell]!.name} est plus fort sur une cible ${STATES[this.content.spells[ready.spell]!.combo!.on]}. Essaie !`;
    if (me.ap >= 2) return "Bien joué ! Une attaque ne part qu'une fois par tour : avec tes PA restants, lance un autre sort. Certains se renforcent entre eux.";
    if (me.mp > 0 && !done.has("end")) return "Plus assez de PA. Garde tes PM pour reculer : un monstre qui n'arrive pas jusqu'à toi ne frappe pas.";
    return done.has("end") ? "Chaque élément en bat un autre : Feu, Plante, Eau, Roche, puis Feu. Survole un monstre pour voir sa faiblesse." : "Touche « Fin du tour » quand tu as fini.";
  }

  private write(e: CombatEvent) {
    const line = describeEvent(e, this.state!, this.content);
    if (line) this.note(line, e.type === "turnStarted" ? "t" : "");
  }
  private note(line: string, kind: string) {
    const li = document.createElement("li");
    li.textContent = line;
    li.className = kind;
    $("log").append(li);
    $("log").scrollTop = $("log").scrollHeight;
  }

  /** Enchaînements possibles ce tour, et sur qui. `near` : le sort peut partir d'ici. */
  private combos(): { spell: string; on: Unit[]; near: boolean }[] {
    const s = this.state, me = this.mine;
    if (!s || !me || !this.myTurn) return [];
    return me.spells.filter((id) => !this.spent(id)).flatMap((spell) => {
      const def = this.content.spells[spell]!, all = comboTargets(s, this.content, me, spell);
      const close = all.filter((u) => (def.area === "around" ? distance(me.pos, u.pos) <= def.radius : castRefusal(s, this.content, me, spell, u.pos) === null));
      return all.length ? [{ spell, on: close.length ? close : all, near: close.length > 0 }] : [];
    }).sort((a, b) => Number(b.near) - Number(a.near));
  }
  /** Ce sort ne peut plus partir ce tour, quelle que soit la cible. */
  private spent(id: string): boolean {
    const why = castRefusal(this.state!, this.content, this.mine!, id, this.mine!.pos);
    return why === "not-enough-ap" || why === "cast-limit" || why === "cooldown";
  }

  // ---------- Commandes ----------

  private get busy() { return this.playing || performance.now() < this.waiting; }
  private get mine() { return this.state ? findUnit(this.state, this.me) : undefined; }
  private get myTurn() { return !this.busy && this.state?.phase === "active" && currentUnit(this.state)?.id === this.me; }
  private get preparing() { return !this.busy && this.state?.phase === "preparation"; }

  private command(c: FightCommand) {
    this.notice = "";
    // Évite les doubles clics, sans bloquer si la réponse se perd.
    this.waiting = performance.now() + 2500;
    this.send(c);
    this.refresh();
  }
  private tap(p: Pos, touch: boolean) {
    if (!this.state || this.busy) return;
    // Au doigt, un premier appui montre l'aperçu et un second valide.
    if (touch && this.state.phase === "active" && !(this.hover && samePos(this.hover, p))) { this.hover = p; this.notice = ""; return this.refresh(); }
    this.hover = p;
    this.confirm(p);
  }
  private confirm(p: Pos) {
    if (this.preparing) return this.command({ type: "place", pos: p });
    if (!this.myTurn) return;
    if (this.spell) return this.command({ type: "act", action: { type: "cast", spell: this.spell, target: p } });
    if (unitAt(this.state!, p)) return this.refresh();
    this.command({ type: "act", action: { type: "move", to: p } });
  }
  private next() {
    if (this.preparing && !this.mine?.ready) this.command({ type: "ready" });
    else if (this.myTurn) this.command({ type: "act", action: { type: "endTurn" } });
  }
  private pick(id: string | undefined) {
    if (!id || !this.myTurn) return;
    this.spell = this.spell === id ? null : id;
    this.notice = "";
    this.refresh();
  }
  private key(e: KeyboardEvent) {
    if (!this.state || e.ctrlKey || e.metaKey || e.altKey || $<HTMLDialogElement>("end").open) return;
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (digit) return $<HTMLButtonElement>(`cast-${Number(digit[1]) - 1}`)?.click();
    if (e.code === "Escape") { this.spell = null; this.notice = ""; return this.refresh(); }
    const onControl = (e.target as Element).closest?.("button, summary");
    if (e.code === "Space" && !onControl && !e.repeat) { e.preventDefault(); return this.next(); }
    const move = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.code];
    if (move && !onControl && this.mine) {
      e.preventDefault();
      const from = this.hover ?? this.mine.pos;
      this.hover = { x: Math.min(14, Math.max(0, from.x + move[0])), y: Math.min(14, Math.max(0, from.y + move[1])) };
      this.notice = "";
      this.refresh();
    }
    if (e.code === "Enter" && !onControl && this.hover && !e.repeat && !this.busy) this.confirm(this.hover);
  }

  // ---------- Affichage ----------

  private overlay(): Overlay {
    const o: Overlay = { cells: [], path: [], area: [], cursor: this.hover, labels: [] };
    const s = this.state, me = this.mine, hover = this.hover, spell = this.spell;
    if (!s || !me || this.busy) return { ...o, cursor: null };
    const ground = terrain(s);
    if (s.phase === "preparation") {
      if (!me.ready) o.cells = s.arena.playerStarts.map((pos) => ({ pos, color: 0xffd35c, alpha: 0.75 }));
    } else if (this.myTurn && spell) {
      const def = this.content.spells[spell]!, golden = new Set(comboTargets(s, this.content, me, spell).map((u) => posKey(u.pos)));
      s.arena.tiles.forEach((row, y) => row.forEach((_, x) => {
        const why = castRefusal(s, this.content, me, spell, { x, y });
        if (why === null || why === "no-target") o.cells.push({ pos: { x, y }, color: golden.has(posKey({ x, y })) ? 0xffd35c : 0xff6a3d, alpha: why ? 0.6 : 0.95 } satisfies Tint);
        else if (why === "no-line-of-sight") o.cells.push({ pos: { x, y }, color: 0x1a1226, alpha: 0.5 });
      }));
      const preview = hover && previewCast(s, this.content, this.me, spell, hover);
      if (hover && preview) {
        o.area = affectedCells(def, hover).filter((p) => ground.tiles[p.y]?.[p.x] === "floor");
        o.labels = preview.map((p) => {
          const span = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);
          if (p.damageMax) return { unit: p.unit, text: `${p.combo ? "Bonus ! " : ""}${p.knockout === "yes" ? "K.-O." : `${span(p.damageMin, p.damageMax)}${p.knockout === "maybe" ? " K.-O. ?" : ""}`}`, color: p.combo ? "#ffd35c" : "#ffb3a6" };
          if (p.healMax) return { unit: p.unit, text: `+${span(p.healMin, p.healMax)}`, color: "#a6f08c" };
          return { unit: p.unit, text: p.shield ? `Bouclier ${p.shield}` : "Bloqué", color: "#f3e6cd" };
        });
      }
    } else if (this.myTurn) {
      const steps = reachable(ground, me.pos, activeUnits(s).filter((u) => u !== me).map((u) => u.pos), me.mp);
      for (const path of steps.values()) if (path.length) o.cells.push({ pos: path.at(-1)!, color: 0x3fb4f2, alpha: 0.7 });
      o.path = (hover && steps.get(posKey(hover))) || [];
    }
    return o;
  }

  private infoText(): string {
    const s = this.state!, me = this.mine;
    if (this.notice) return this.notice;
    const target = this.hover && unitAt(s, this.hover);
    if (target && target.id !== this.me && !this.spell && !this.playing) return this.describe(target);
    if (s.phase === "preparation") {
      const ready = s.units.filter((u) => u.side === "players" && !u.left);
      if (me?.ready) return `Prêt. En attente des autres : ${ready.filter((u) => !u.ready).map((u) => u.name).join(", ")}.`;
      return "Choisis ta case de départ parmi les cases jaunes, puis lance le combat.";
    }
    if (me && !isActive(me)) return "Tu es K.-O. Si ton équipe gagne, tu reçois ta part d'expérience.";
    const current = currentUnit(s);
    if (this.playing || current?.id !== this.me) return current ? `${current.name} joue…` : "";
    if (this.spell) { const d = this.content.spells[this.spell]!; return `${d.name} : ${d.ap} PA, ${rangeText(d)}, ${describeSpell(d, this.content, me!.ranks[this.spell])}.`; }
    const ready = this.combos()[0];
    if (ready) { const d = this.content.spells[ready.spell]!; return `${ready.near ? "Bonus prêt" : "Bonus possible si tu t'approches"} : ${d.name} sur ${[...new Set(ready.on.map((u) => u.name))].join(", ")} (cible ${STATES[d.combo!.on]}).`; }
    return me!.mp > 0 ? "Case bleue pour te déplacer, ou choisis un sort." : "Choisis un sort ou termine ton tour.";
  }
  private describe(u: Unit): string {
    const weak = Object.values(this.content.elements).find((e) => e.beats.includes(u.element));
    const m = u.monsterId ? this.content.monsters[u.monsterId]! : null;
    const state = [u.burnTurns ? "En feu" : "", u.soakTurns ? "Trempé" : "", u.slowTurns ? "Ralenti" : ""].filter(Boolean).join(", ");
    const reach = m ? ` ${u.maxMp} PM. ${m.spells.map((id) => { const x = this.content.spells[id]!; return `${x.name} (${rangeText(x)})`; }).join(", ")}.` : "";
    return `${u.name} (${this.content.elements[u.element]!.name}) : ${u.hp} / ${u.maxHp} PV. Faible contre ${weak?.name ?? "rien"}.${state ? ` ${state}.` : ""}${u.shell ? u.cracked ? " Coquille brisée !" : ` Sa coquille arrête ${u.shell} % des dégâts : un choc la brise.` : ""}${reach}`;
  }

  private refresh() {
    const s = this.state, me = this.mine;
    if (!s || !me) return;
    const list = s.order.length ? s.order.map((id) => findUnit(s, id)!).filter(isActive) : activeUnits(s);
    const current = currentUnit(s)?.id;
    $("order").innerHTML = list.map((u) => `<div class="chip ${u.side === "monsters" ? "foe-side" : ""} ${u.id === current ? "on" : ""}" title="${safe(u.name)}">
      <img src="${spriteUrl(spriteOf(u))}" alt="${safe(u.name)}, ${u.hp} PV"><div class="bar"><i style="width:${(100 * u.hp) / u.maxHp}%"></i></div>${u.side === "players" ? `<b class="${u.id === this.me ? "me" : ""}">${u.id === this.me ? "Toi" : safe(u.name)}</b>` : ""}</div>`).join("") + `<span id="clock" class="num"></span>`;
    $("stats").innerHTML = `<span class="num">${me.hp} / ${me.maxHp} PV${me.shield ? ` + ${me.shield}` : ""}</span><span class="num pa">${me.ap} PA</span><span class="num pm">${me.mp} PM</span>`;
    $("info").textContent = this.infoText();
    const advice = this.lesson ? this.advice() : "";
    $("coach").hidden = !advice;
    if ($("coach").textContent !== advice) $("coach").textContent = advice;
    const focused = document.activeElement?.id;
    const ready = new Set(this.combos().filter((c) => c.near).map((c) => c.spell));
    $("bar").innerHTML = me.spells.map((id, i) => {
      const d = this.content.spells[id]!;
      const off = !this.myTurn || this.spent(id);
      return `<button class="cast ${d.element}${ready.has(id) ? " ready" : ""}" id="cast-${i}" data-cast="${id}" aria-pressed="${this.spell === id}" title="${describeSpell(d, this.content, me.ranks[id])}" ${off ? "disabled" : ""}>${d.name}<small>${ready.has(id) ? "Bonus, " : ""}${d.ap} PA (${i + 1})</small></button>`;
    }).join("") + `<button id="next" class="go" ${this.myTurn || (this.preparing && !me.ready) ? "" : "disabled"}>${s.phase === "preparation" ? "Je suis prêt" : "Fin du tour"}</button>`;
    if (focused && /^(cast-|next)/.test(focused)) $(focused)?.focus({ preventScroll: true });
    $("quit").textContent = s.phase === "preparation" ? "Quitter la préparation" : "Abandonner";
    this.board?.draw(this.overlay());
    this.tick();
  }

  private tick() {
    const clock = document.getElementById("clock"), s = this.state;
    if (!clock || !s) return;
    const left = Math.max(0, Math.ceil((this.deadline - performance.now()) / 1000));
    const shown = !this.playing && (s.phase === "preparation" || (s.phase === "active" && currentUnit(s)?.side === "players"));
    clock.textContent = shown && !this.lesson ? String(Math.min(left, this.content.rules.turnSeconds)) : "";
    clock.classList.toggle("low", left <= 5 && !this.lesson);
    // La réponse s'est perdue : on rend la main.
    if (this.waiting && performance.now() > this.waiting) { this.waiting = 0; this.refresh(); }
  }
}
