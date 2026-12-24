import Phaser from "phaser";
import { affectedCells, isActive, posKey } from "@mmo/game-core";
import type { Arena, CombatEvent, CombatState, Content, Pos, Unit } from "@mmo/game-core";
import { SCALE, SPRITE_IDS, boardSpriteUrl } from "./sprites.ts";

export const CELL = 64;
const center = (p: Pos) => ({ x: p.x * CELL + CELL / 2, y: p.y * CELL + CELL / 2 });
export type Tint = { pos: Pos; color: number; alpha: number };
export type Overlay = { cells: Tint[]; path: Pos[]; area: Pos[]; cursor: Pos | null; labels: { unit: string; text: string; color: string }[] };
const FONT = "Fredoka, 'Trebuchet MS', sans-serif";
export const ELEMENT_COLORS: Record<string, number> = { feu: 0xff7a3c, eau: 0x4fb8f0, plante: 0x7ccf4f, roche: 0xd0ab7c };

type View = {
  box: Phaser.GameObjects.Container; art: Phaser.GameObjects.Image; bar: Phaser.GameObjects.Graphics;
  hp: number; maxHp: number; shield: number; burn: boolean; soak: boolean; slow: boolean; haste: boolean; shell: boolean; mine: boolean; /** Hauteur du dessin. */ tall: number; idle: Phaser.Tweens.Tween | undefined;
};

/** États montrés autour d'un combattant. */
const states = (u: Unit) => ({ burn: u.burnTurns > 0, soak: u.soakTurns > 0, slow: u.slowTurns > 0, haste: u.hasted > 0, shell: u.shell > 0 && u.cracked === 0 });

export class Board extends Phaser.Scene {
  onHover: (p: Pos | null) => void = () => {};
  onTap: (p: Pos, touch: boolean) => void = () => {};
  private views = new Map<string, View>();
  private marks!: Phaser.GameObjects.Graphics;
  /** Cases rouges : frappées au prochain tour de celui qui les annonce. */
  private danger!: Phaser.GameObjects.Graphics;
  private front!: Phaser.GameObjects.Graphics;
  private stones = new Map<string, Phaser.GameObjects.Graphics>();
  private tags = new Map<string, Phaser.GameObjects.Text>();
  private me = "";
  private labels: Phaser.GameObjects.Text[] = [];
  private ground: Phaser.GameObjects.Image | undefined;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  private content: Content;
  private ready: (b: Board) => void;

  constructor(content: Content, ready: (b: Board) => void) {
    super("board");
    this.content = content;
    this.ready = ready;
  }

  async create() {
    // Images décodées par le navigateur : aucune requête réseau, la page reste autonome.
    await Promise.all(SPRITE_IDS.map(async (id) => {
      const img = new Image();
      img.src = boardSpriteUrl(id);
      await img.decode();
      this.textures.addImage(id, img);
    }));
    this.danger = this.add.graphics().setDepth(0.5);
    this.marks = this.add.graphics().setDepth(1);
    this.front = this.add.graphics().setDepth(900);
    const cell = (p: Phaser.Input.Pointer): Pos | null => {
      const c = { x: Math.floor(p.worldX / CELL), y: Math.floor(p.worldY / CELL) };
      return c.x >= 0 && c.y >= 0 && c.x < 15 && c.y < 15 ? c : null;
    };
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => { if (!p.wasTouch) this.onHover(cell(p)); });
    this.input.on("gameout", () => this.onHover(null));
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => { const c = p.downElement === this.game.canvas ? cell(p) : null; if (c) this.onTap(c, p.wasTouch); });
    this.ready(this);
  }

  show(s: CombatState, me: string) {
    this.me = me;
    this.paintGround(s.arena);
    for (const v of this.views.values()) { v.idle?.stop(); v.box.destroy(); }
    this.views.clear();
    for (const t of this.tags.values()) t.destroy();
    this.tags.clear();
    for (const u of s.units) if (isActive(u)) this.addView(u);
    this.syncStones(s);
    this.showDanger(s.marks.flatMap((m) => m.cells));
    this.placeTags();
  }
  private showDanger(cells: Pos[]) {
    this.danger.clear();
    for (const p of cells) this.danger.fillStyle(0xff2f45, 0.42).fillRect(p.x * CELL, p.y * CELL, CELL, CELL).lineStyle(4, 0xff5a5f, 0.95).strokeRect(p.x * CELL + 4, p.y * CELL + 4, CELL - 8, CELL - 8);
  }

  private syncStones(s: CombatState) {
    const here = new Set(s.stones.map(posKey));
    for (const [key, g] of this.stones) if (!here.has(key)) { g.destroy(); this.stones.delete(key); }
    for (const p of s.stones) this.addStone(p);
  }
  private addStone(p: Pos): Phaser.GameObjects.Graphics {
    const old = this.stones.get(posKey(p));
    if (old) return old;
    const { x, y } = center(p);
    const g = this.add.graphics({ x, y }).setDepth(10 + y);
    const shape = (points: number[][], fill: number) => g.fillStyle(fill, 1).fillPoints(points.map(([a, b]) => new Phaser.Math.Vector2(a! - 32, b! - 32)), true);
    g.fillStyle(0x0b141f, 0.4).fillEllipse(3, 22, 58, 18);
    shape([[5, 54], [9, 22], [26, -8], [44, -4], [58, 26], [60, 54], [44, 60], [18, 60]], 0xb8a48d);
    shape([[9, 22], [26, -8], [44, -4], [38, 18], [22, 28]], 0xe2d5c0);
    shape([[38, 18], [44, -4], [58, 26], [60, 54], [44, 60]], 0x8d7a68);
    this.stones.set(posKey(p), g);
    return g;
  }

  private addView(u: Unit) {
    const { x, y } = center(u.pos);
    const mine = u.side === "players";
    const ring = this.add.graphics();
    ring.fillStyle(0x0b241f, 0.35).fillEllipse(0, 20, 48, 20);
    ring.lineStyle(3, !mine ? 0xff5a5f : u.id === this.me ? 0xffd35c : 0x7fd8f5, 1).strokeEllipse(0, 20, 50, 21);
    const key = u.monsterId ?? u.creature ?? "";
    const art = this.add.image(0, 26, key).setOrigin(0.5, 0.92).setDisplaySize(76 * (SCALE[key] ?? 1), 76 * (SCALE[key] ?? 1)).setFlipX(!mine);
    const bar = this.add.graphics();
    const box = this.add.container(x, y, [ring, art, bar]).setDepth(10 + y);
    const v: View = { box, art, bar, hp: u.hp, maxHp: u.maxHp, shield: u.shield, ...states(u), mine, tall: 76 * (SCALE[key] ?? 1), idle: undefined };
    if (!this.still) v.idle = this.tweens.add({ targets: art, scaleY: art.scaleY * 1.045, duration: 700 + 90 * this.views.size, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.views.set(u.id, v);
    if (mine && u.id !== this.me) this.tags.set(u.id, this.text(x, y, u.name, "#d6f3ff", 19));
    this.paintBar(v);
  }

  private paintBar(v: View) {
    // Au-dessus des grands gardiens aussi, sans sortir du plateau.
    const top = v.tall > 92 ? Math.max(4 - v.box.y, 14 - v.tall * 0.92) : -44;
    const g = v.bar.clear();
    const ratio = Math.max(0, v.hp / v.maxHp);
    g.fillStyle(0x10201d, 0.9).fillRoundedRect(-25, top, 50, 9, 4);
    if (ratio > 0) g.fillStyle(ratio > 0.5 ? 0x7be06a : ratio > 0.25 ? 0xffc940 : 0xff5a5f, 1).fillRoundedRect(-23, top + 2, Math.max(4, 46 * ratio), 5, 2);
    if (v.shield > 0) g.lineStyle(3, 0xe9dcc4, 1).strokeRoundedRect(-27, top - 2, 54, 13, 6);
    if (v.shell) g.lineStyle(4, 0xb9c4d6, 1).strokeRoundedRect(-28, top - 3, 56, 15, 7).lineStyle(4, 0xb9c4d6, 0.7).strokeEllipse(0, 14 - v.tall * 0.4, v.tall * 0.9, v.tall * 0.98);
    if (v.burn) g.fillStyle(0xff7a3c, 1).fillTriangle(20, 6, 26, -8, 32, 6);
    if (v.soak) g.fillStyle(0x4fb8f0, 1).fillCircle(26, 18, 6).fillTriangle(20.5, 16, 31.5, 16, 26, 5);
    if (v.slow) g.lineStyle(4, 0x7ccf4f, 1).lineBetween(-32, 4, -20, 4).lineBetween(-32, -3, -20, -3);
    if (v.haste) g.lineStyle(4, 0x7fd8f5, 1).lineBetween(-32, 14, -26, 8).lineBetween(-26, 8, -20, 14);
  }

  /** Remet l'affichage exactement en accord avec l'état du combat. */
  sync(s: CombatState) {
    for (const [id, v] of this.views) {
      const u = s.units.find((x) => x.id === id);
      if (!u || !isActive(u)) this.remove(id, v);
    }
    for (const u of s.units) {
      if (isActive(u) && !this.views.has(u.id)) this.addView(u);
      const v = this.views.get(u.id);
      if (!v) continue;
      Object.assign(v, { hp: u.hp, shield: u.shield, ...states(u) });
      const { x, y } = center(u.pos);
      v.box.setPosition(x, y).setDepth(10 + y);
      this.paintBar(v);
    }
    this.showDanger(s.marks.flatMap((m) => m.cells));
    this.syncStones(s);
    this.placeTags();
  }

  private remove(id: string, v: View) {
    v.idle?.stop();
    v.box.destroy();
    this.views.delete(id);
    this.tags.get(id)?.destroy();
    this.tags.delete(id);
  }
  private placeTags() { for (const [id, t] of this.tags) { const b = this.views.get(id)!.box; t.setPosition(b.x, b.y - 58); } }
  override update() { if (this.tags.size) this.placeTags(); }

  draw(o: Overlay) {
    const g = this.marks.clear();
    for (const c of o.cells) {
      g.fillStyle(c.color, c.alpha).fillRoundedRect(c.pos.x * CELL + 3, c.pos.y * CELL + 3, CELL - 6, CELL - 6, 10);
    }
    for (const p of o.area) g.lineStyle(5, 0xffffff, 0.95).strokeRoundedRect(p.x * CELL + 5, p.y * CELL + 5, CELL - 10, CELL - 10, 9);
    o.path.forEach((p, i) => {
      const { x, y } = center(p);
      g.fillStyle(0xffffff, 0.95).fillCircle(x, y, i === o.path.length - 1 ? 13 : 7);
    });
    this.front.clear();
    if (o.cursor) this.front.lineStyle(4, 0xffd35c, 1).strokeRoundedRect(o.cursor.x * CELL + 2, o.cursor.y * CELL + 2, CELL - 4, CELL - 4, 11);
    this.labels.forEach((l) => l.destroy());
    this.labels = o.labels.flatMap(({ unit, text, color }) => {
      const v = this.views.get(unit);
      return v ? [this.text(v.box.x, v.box.y - 58 - Math.max(0, v.tall - 92) * 0.85, text, color, 25)] : [];
    });
  }

  private text(x: number, y: number, value: string, color: string, size: number) {
    return this.add.text(Phaser.Math.Clamp(x, 60, 900), Math.max(18, y), value, {
      fontFamily: FONT, fontSize: `${size}px`, fontStyle: "600", color, stroke: "#10201d", strokeThickness: 7,
    }).setOrigin(0.5).setDepth(1000);
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    const duration = this.still ? 1 : config.duration;
    return new Promise((done) => { this.tweens.add({ ...config, duration, onComplete: () => done() }); });
  }
  wait = (ms: number) => new Promise<void>((done) => { this.time.delayedCall(ms, done); });

  private float(v: View, value: string, color: string, up = 50) {
    const t = this.text(v.box.x, v.box.y - up, value, color, 32);
    this.tweens.add({ targets: t, y: t.y - 34, alpha: { from: 1, to: 0 }, duration: 950, ease: "Cubic.in", onComplete: () => t.destroy() });
  }

  /** Bulle au-dessus d'un combattant, le temps de la lire. */
  async speak(id: string, value: string) {
    const v = this.views.get(id);
    if (!v) return;
    const t = this.text(v.box.x, v.box.y - v.tall - 12, value, "#fff6dc", 24).setWordWrapWidth(380).setAlign("center");
    t.setX(Phaser.Math.Clamp(v.box.x, t.width / 2 + 8, 15 * CELL - t.width / 2 - 8)).setBackgroundColor("#241a30").setPadding(14, 8);
    // Tout en haut du plateau, la bulle passe sous celui qui parle, pour ne pas le cacher.
    if (t.y - t.height / 2 < 6) t.setY(v.box.y + t.height / 2 + 34);
    await this.wait(1900);
    t.destroy();
  }

  async play(e: CombatEvent) {
    if (e.type === "marked") { this.showDanger(e.cells); return this.wait(450); }
    if (e.type === "struck") {
      const color = ELEMENT_COLORS[this.content.spells[e.spell]!.element] ?? 0xffffff;
      for (const p of e.cells) { const c = center(p); this.burst(c.x, c.y, color); }
      if (!this.still) this.cameras.main.shake(260, 0.006);
      await this.wait(260);
      return this.showDanger([]);
    }
    if (e.type === "stone") {
      const g = this.addStone(e.pos), { y } = g;
      g.setY(y + 26).setAlpha(0);
      return this.tween({ targets: g, y, alpha: 1, duration: 260, ease: "Back.out" });
    }
    if (e.type === "stoneGone") {
      const g = this.stones.get(posKey(e.pos));
      if (g) { this.stones.delete(posKey(e.pos)); await this.tween({ targets: g, alpha: 0, scaleY: 0.2, duration: 200 }); g.destroy(); }
      return;
    }
    const v = "unit" in e ? this.views.get(e.unit) : undefined;
    if (!v) return;
    switch (e.type) {
      case "turnStarted":
        v.shield = 0; v.haste = false;
        this.paintBar(v);
        await this.wait(this.still ? 60 : 180);
        break;
      case "moved":
        for (const p of e.path) {
          const { x, y } = center(p);
          if (x !== v.box.x) v.art.setFlipX(x < v.box.x);
          await this.tween({ targets: v.box, x, y, duration: 125 });
          v.box.setDepth(10 + y);
        }
        break;
      case "pushed": {
        const { x, y } = center(e.to);
        await this.tween({ targets: v.box, x, y, duration: 190, ease: "Cubic.out" });
        v.box.setDepth(10 + y);
        break;
      }
      case "cast": await this.playCast(v, e.spell, e.target); break;
      case "damaged":
        v.hp -= e.amount; v.shield = Math.max(0, v.shield - e.absorbed);
        this.paintBar(v);
        this.float(v, e.amount ? `-${e.amount}` : "Bloqué", e.amount ? "#ff8b7d" : "#e9dcc4");
        if (e.cause === "thorns") this.burst(v.box.x, v.box.y, ELEMENT_COLORS.plante!);
        if (e.cause === "burn") this.burst(v.box.x, v.box.y, ELEMENT_COLORS.feu!);
        await this.tween({ targets: v.art, x: v.art.x + 6, duration: 45, yoyo: true, repeat: 2 });
        v.art.x = 0;
        break;
      case "healed": v.hp += e.amount; this.paintBar(v); this.float(v, `+${e.amount}`, "#a6f08c"); await this.wait(220); break;
      case "shielded": v.shield = e.amount; this.paintBar(v); this.float(v, `Bouclier ${e.amount}`, "#f3e6cd"); await this.wait(280); break;
      case "combo": this.float(v, "Bonus !", "#ffd35c", 92); this.burst(v.box.x, v.box.y - 20, 0xffd35c); await this.wait(160); break;
      case "status": if (e.status === "burn") v.burn = true; else if (e.status === "soak") v.soak = true; else if (e.status === "slow") v.slow = true; else if (e.status === "cracked") { v.shell = false; this.float(v, "Coquille brisée !", "#ffd35c"); this.burst(v.box.x, v.box.y - 30, 0xb9c4d6); } else { v.haste = true; this.float(v, "PM +", "#7fd8f5"); } this.paintBar(v); break;
      case "knockedOut": case "left":
        await this.tween({ targets: v.box, alpha: 0, scale: 0.4, duration: 320, ease: "Back.in" });
        this.remove(e.unit, v);
        break;
    }
  }

  private async playCast(v: View, spellId: string, target: Pos) {
    const spell = this.content.spells[spellId]!;
    const color = ELEMENT_COLORS[spell.element] ?? 0xffffff;
    const to = center(target);
    if (to.x !== v.box.x) v.art.setFlipX(to.x < v.box.x);
    const angle = Math.atan2(to.y - v.box.y, to.x - v.box.x);
    const self = to.x === v.box.x && to.y === v.box.y;
    await this.tween({ targets: v.box, x: v.box.x + (self ? 0 : Math.cos(angle) * 14), y: v.box.y + (self ? -10 : Math.sin(angle) * 14), duration: 90, yoyo: true });
    if (!self) {
      const orb = this.add.graphics({ x: v.box.x, y: v.box.y }).setDepth(950);
      orb.fillStyle(color, 0.45).fillCircle(0, 0, 18).fillStyle(color, 1).fillCircle(0, 0, 11).fillStyle(0xffffff, 0.9).fillCircle(-3, -3, 4);
      await this.tween({ targets: orb, x: to.x, y: to.y, duration: 110 + 35 * Math.hypot(to.x - v.box.x, to.y - v.box.y) / CELL });
      orb.destroy();
    }
    for (const p of affectedCells(spell, target)) { const c = center(p); this.burst(c.x, c.y, color); }
  }

  private burst(x: number, y: number, color: number) {
    if (this.still) return;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const dot = this.add.circle(x, y, 7, color).setDepth(940);
      this.tweens.add({ targets: dot, x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 30, scale: 0, duration: 340, ease: "Cubic.out", onComplete: () => dot.destroy() });
    }
  }

  /** Décor peint une fois par arène. */
  private paintGround(arena: Arena) {
    const key = `sol-${arena.id}`;
    if (!this.textures.exists(key)) {
      const texture = this.textures.createCanvas(key, arena.width * CELL, arena.height * CELL)!;
      PAINTERS[arena.theme](texture.getContext(), arena);
      texture.refresh();
    }
    this.ground?.destroy();
    this.ground = this.add.image(0, 0, key).setOrigin(0).setDepth(0);
  }
}

const noise = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return n - Math.floor(n); };

/** Terres corrompues : herbe violette, flaques d'acide, rochers. */
function paintBlight(c: CanvasRenderingContext2D, arena: Arena) {
  arena.tiles.forEach((row, y) => row.forEach((tile, x) => {
    const px = x * CELL, py = y * CELL;
    c.fillStyle = (x + y) % 2 ? "#6a546e" : "#745d77";
    c.fillRect(px, py, CELL, CELL);
    const n = noise(x, y);
    if (tile === "floor" && n > 0.62) {
      c.strokeStyle = "#513f58"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath();
      for (const d of [-7, 0, 7]) { c.moveTo(px + 20 + n * 20 + d / 2, py + 46); c.lineTo(px + 20 + n * 20 + d, py + 34); }
      c.stroke();
    }
    if (tile === "floor" && n < 0.09) {
      for (const [dx, dy] of [[0, -6], [6, 0], [0, 6], [-6, 0]]) { c.fillStyle = "#e98adf"; c.beginPath(); c.arc(px + 34 + dx!, py + 30 + dy!, 5, 0, 7); c.fill(); }
      c.fillStyle = "#fff0fb"; c.beginPath(); c.arc(px + 34, py + 30, 4, 0, 7); c.fill();
    }
  }));
  const water = new Set(arena.tiles.flatMap((r, y) => r.flatMap((t, x) => (t === "hole" ? [posKey({ x, y })] : []))));
  const blob = (grow: number, fill: string) => {
    c.fillStyle = fill;
    for (const k of water) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      c.beginPath(); c.roundRect(x * CELL + 5 - grow, y * CELL + 7 - grow, CELL - 10 + 2 * grow, CELL - 14 + 2 * grow, 18); c.fill();
      if (water.has(posKey({ x: x + 1, y }))) c.fillRect(x * CELL + 32, y * CELL + 7 - grow, CELL, CELL - 14 + 2 * grow);
    }
  };
  blob(4, "#4a3851"); blob(0, "#b0309f");
  for (const k of water) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    c.strokeStyle = "#f0a5ea"; c.lineWidth = 4; c.lineCap = "round";
    c.beginPath(); c.moveTo(x * CELL + 18, y * CELL + 26); c.quadraticCurveTo(x * CELL + 28, y * CELL + 19, x * CELL + 40, y * CELL + 26); c.stroke();
  }
  arena.tiles.forEach((row, y) => row.forEach((tile, x) => {
    if (tile !== "rock") return;
    const px = x * CELL, py = y * CELL;
    const shape = (points: number[][], fill: string) => { c.fillStyle = fill; c.beginPath(); points.forEach(([a, b], i) => (i ? c.lineTo(px + a!, py + b!) : c.moveTo(px + a!, py + b!))); c.closePath(); c.fill(); };
    c.fillStyle = "#4a3851"; c.beginPath(); c.ellipse(px + 36, py + 52, 29, 10, 0, 0, 7); c.fill();
    shape([[4, 50], [8, 24], [24, 5], [45, 7], [59, 27], [60, 51], [46, 58], [16, 58]], "#8d889a");
    shape([[8, 24], [24, 5], [45, 7], [40, 26], [20, 32]], "#cfcad8");
    shape([[40, 26], [45, 7], [59, 27], [60, 51], [46, 58]], "#6a6479");
  }));
}

/** Bâtisse abandonnée : plancher, murs, caisses et trous dans le sol. */
function paintHouse(c: CanvasRenderingContext2D, arena: Arena) {
  arena.tiles.forEach((row, y) => row.forEach((tile, x) => {
    const px = x * CELL, py = y * CELL;
    c.fillStyle = (x + y) % 2 ? "#7b5a4a" : "#856352";
    c.fillRect(px, py, CELL, CELL);
    c.strokeStyle = "#5e4338";
    c.lineWidth = 2;
    c.beginPath();
    for (const d of [21, 42]) { c.moveTo(px, py + d); c.lineTo(px + CELL, py + d); }
    c.moveTo(px + 14 + noise(x, y) * 36, py + 21);
    c.lineTo(px + 14 + noise(x, y) * 36, py + 42);
    c.stroke();
    if (tile === "floor" && noise(y, x) > 0.9) {
      c.strokeStyle = "#e05bd0"; c.lineWidth = 3; c.lineCap = "round";
      c.beginPath(); c.moveTo(px + 8, py + 40); c.lineTo(px + 24, py + 28); c.lineTo(px + 32, py + 38); c.lineTo(px + 54, py + 22); c.stroke();
    }
    if (tile === "hole") {
      c.fillStyle = "#1c1220";
      c.beginPath();
      [[8, 20], [22, 7], [40, 12], [56, 26], [50, 46], [34, 57], [14, 48]].forEach(([a, b], i) => (i ? c.lineTo(px + a!, py + b!) : c.moveTo(px + a!, py + b!)));
      c.closePath(); c.fill();
      c.strokeStyle = "#4a342c"; c.lineWidth = 5; c.stroke();
    }
    if (tile !== "rock") return;
    const edge = x === 0 || y === 0 || x === arena.width - 1 || y === arena.height - 1;
    if (edge) {
      c.fillStyle = "#4b3d57"; c.fillRect(px, py, CELL, CELL);
      c.strokeStyle = "#372b42"; c.lineWidth = 3;
      for (const [a, b, w] of [[0, 0, 40], [40, 0, 24], [0, 21, 20], [20, 21, 44], [0, 42, 40], [40, 42, 24]]) c.strokeRect(px + a!, py + b!, w!, 21);
    } else {
      c.fillStyle = "rgba(28,18,32,.45)"; c.beginPath(); c.ellipse(px + 34, py + 56, 28, 7, 0, 0, 7); c.fill();
      c.fillStyle = "#b5834f"; c.fillRect(px + 7, py + 8, 50, 47);
      c.fillStyle = "#d3a468"; c.fillRect(px + 7, py + 8, 50, 13);
      c.strokeStyle = "#4a3022"; c.lineWidth = 4; c.lineJoin = "round"; c.strokeRect(px + 7, py + 8, 50, 47);
      c.beginPath(); c.moveTo(px + 7, py + 21); c.lineTo(px + 57, py + 21); c.moveTo(px + 11, py + 51); c.lineTo(px + 53, py + 25); c.stroke();
    }
  }));
}

type Paint = CanvasRenderingContext2D;
const poly = (c: Paint, x: number, y: number, points: number[][], fill: string) => {
  c.fillStyle = fill; c.beginPath();
  points.forEach(([a, b], i) => (i ? c.lineTo(x + a!, y + b!) : c.moveTo(x + a!, y + b!)));
  c.closePath(); c.fill();
};
const eachTile = (arena: Arena, f: (tile: string, px: number, py: number, n: number) => void) =>
  arena.tiles.forEach((row, y) => row.forEach((tile, x) => f(tile, x * CELL, y * CELL, noise(x, y))));

/** Forêt corrompue : mousse sombre, gros arbres, mares violettes. */
function paintForest(c: Paint, arena: Arena) {
  eachTile(arena, (_, px, py, n) => {
    c.fillStyle = (px / CELL + py / CELL) % 2 ? "#3f6650" : "#47705a";
    c.fillRect(px, py, CELL, CELL);
    if (n > 0.6) {
      c.strokeStyle = "#6d9a63"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath();
      for (const d of [-8, 0, 8]) { c.moveTo(px + 32 + d / 2, py + 48); c.quadraticCurveTo(px + 32 + d, py + 38, px + 32 + d * 1.8, py + 34); }
      c.stroke();
    } else if (n < 0.08) {
      c.fillStyle = "#e9d9c0"; c.fillRect(px + 29, py + 32, 7, 12);
      c.fillStyle = "#d45fc4"; c.beginPath(); c.ellipse(px + 32, py + 32, 13, 9, 0, Math.PI, 0); c.fill();
    }
  });
  eachTile(arena, (tile, px, py) => {
    if (tile !== "hole") return;
    c.fillStyle = "#2b4a3c"; c.beginPath(); c.roundRect(px - 1, py + 1, CELL + 2, CELL - 1, 20); c.fill();
  });
  eachTile(arena, (tile, px, py) => {
    if (tile !== "hole") return;
    c.fillStyle = "#8d3f96"; c.beginPath(); c.roundRect(px + 3, py + 6, CELL - 6, CELL - 12, 18); c.fill();
    c.strokeStyle = "#d58add"; c.lineWidth = 4; c.beginPath(); c.moveTo(px + 18, py + 28); c.quadraticCurveTo(px + 30, py + 20, px + 42, py + 28); c.stroke();
  });
  eachTile(arena, (tile, px, py) => {
    if (tile !== "rock") return;
    c.fillStyle = "rgba(16,30,24,.5)"; c.beginPath(); c.ellipse(px + 34, py + 54, 29, 9, 0, 0, 7); c.fill();
    c.fillStyle = "#5b4032"; c.fillRect(px + 24, py + 36, 16, 20);
    for (const [x, y, r, color] of [[32, 26, 27, "#1f4a38"], [20, 30, 15, "#28604a"], [42, 28, 16, "#28604a"], [30, 14, 15, "#3b7f5c"]] as const) { c.fillStyle = color; c.beginPath(); c.arc(px + x, py + y, r, 0, 7); c.fill(); }
  });
}

/** Grotte du corrupteur : pierre sombre, parois et cristaux. */
function paintCave(c: Paint, arena: Arena) {
  eachTile(arena, (tile, px, py, n) => {
    c.fillStyle = (px / CELL + py / CELL) % 2 ? "#4b4457" : "#544c61";
    c.fillRect(px, py, CELL, CELL);
    if (tile === "floor" && n > 0.75) { c.fillStyle = "#3f394a"; c.beginPath(); c.ellipse(px + 32, py + 36, 6 + n * 10, 5, 0, 0, 7); c.fill(); }
    if (tile === "floor" && n < 0.1) { c.strokeStyle = "#e05bd0"; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(px + 8, py + 44); c.lineTo(px + 26, py + 30); c.lineTo(px + 36, py + 40); c.lineTo(px + 54, py + 22); c.stroke(); }
    if (tile !== "rock") return;
    const edge = px === 0 || py === 0 || px === (arena.width - 1) * CELL || py === (arena.height - 1) * CELL;
    if (edge) {
      c.fillStyle = "#29232f"; c.fillRect(px, py, CELL, CELL);
      poly(c, px, py, [[6, 58], [14, 22], [34, 8], [54, 26], [58, 58]], "#39323f");
      poly(c, px, py, [[14, 22], [34, 8], [38, 28], [22, 34]], "#4a4252");
    } else {
      c.fillStyle = "rgba(20,14,26,.5)"; c.beginPath(); c.ellipse(px + 33, py + 55, 27, 8, 0, 0, 7); c.fill();
      poly(c, px, py, [[8, 56], [14, 24], [24, 34], [32, 4], [42, 30], [52, 20], [57, 56]], "#7a3f96");
      poly(c, px, py, [[32, 4], [42, 30], [38, 56], [30, 56], [26, 28]], "#b06ad0");
      poly(c, px, py, [[14, 24], [22, 38], [20, 56], [8, 56]], "#d9a2ee");
    }
  });
}
/** Rives du lac : sable mouillé, roseaux et flaques troubles. */
function paintLake(c: Paint, arena: Arena) {
  eachTile(arena, (tile, px, py, n) => {
    c.fillStyle = (px / CELL + py / CELL) % 2 ? "#c9b98e" : "#d3c49b";
    c.fillRect(px, py, CELL, CELL);
    if (tile === "floor" && n > 0.72) { c.fillStyle = "#b3a175"; c.beginPath(); c.ellipse(px + 32, py + 36, 5 + n * 11, 5, 0.2, 0, 7); c.fill(); }
    if (tile === "floor" && n < 0.12) { c.strokeStyle = "#7fa65a"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); for (const d of [-8, 0, 8]) { c.moveTo(px + 32 + d / 2, py + 48); c.lineTo(px + 32 + d * 1.4, py + 32); } c.stroke(); }
    if (tile === "hole") {
      c.fillStyle = "#43708a"; c.fillRect(px, py, CELL, CELL);
      c.strokeStyle = "rgba(190,220,228,.6)"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(px + 10, py + 22 + n * 14); c.quadraticCurveTo(px + 22, py + 12 + n * 14, px + 32, py + 22 + n * 14); c.quadraticCurveTo(px + 42, py + 32 + n * 14, px + 54, py + 22 + n * 14); c.stroke();
      if (n > 0.8) { c.fillStyle = "rgba(196,92,190,.5)"; c.beginPath(); c.ellipse(px + 32, py + 40, 16, 8, 0.2, 0, 7); c.fill(); }
    }
    if (tile !== "rock") return;
    c.fillStyle = "rgba(40,48,40,.35)"; c.beginPath(); c.ellipse(px + 32, py + 55, 26, 8, 0, 0, 7); c.fill();
    c.lineCap = "round";
    const stems = [[4, 26], [18, 6], [32, 22], [46, 2], [60, 24]] as const;
    for (const [color, width] of [["#2c3a2a", 8], ["#7fa65a", 4]] as const) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); for (const [x, y] of stems) { c.moveTo(px + 14 + x * 0.56, py + 55); c.quadraticCurveTo(px + 14 + x * 0.56, py + 34, px + x, py + y); } c.stroke(); }
    for (const [color, width] of [["#2c2118", 12], ["#8a5a34", 7]] as const) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); for (const i of [1, 3]) { const [x, y] = stems[i]!; c.moveTo(px + x, py + y); c.lineTo(px + x + 1, py + y + 13); } c.stroke(); }
  });
}
/** Montagne : dalles de pierre, rochers enneigés et crevasses. */
function paintMountain(c: Paint, arena: Arena) {
  eachTile(arena, (tile, px, py, n) => {
    c.fillStyle = (px / CELL + py / CELL) % 2 ? "#a39a92" : "#aea59c";
    c.fillRect(px, py, CELL, CELL);
    if (tile === "floor" && n > 0.7) { c.fillStyle = "#8f867f"; c.beginPath(); c.ellipse(px + 32, py + 36, 5 + n * 9, 5, 0.2, 0, 7); c.fill(); }
    if (tile === "floor" && n < 0.16) { c.fillStyle = "rgba(240,247,255,.85)"; c.beginPath(); c.ellipse(px + 30, py + 34, 20, 9, -0.1, 0, 7); c.ellipse(px + 42, py + 29, 12, 6, 0, 0, 7); c.fill(); }
    if (tile === "hole") {
      c.fillStyle = "#3d3a4c"; c.fillRect(px, py, CELL, CELL);
      if (arena.tiles[py / CELL - 1]?.[px / CELL] !== "hole") { c.fillStyle = "#6f6875"; c.fillRect(px, py, CELL, 14); c.fillStyle = "#57515f"; for (let i = 0; i < 4; i++) c.fillRect(px + 4 + i * 16, py + 10, 9, 10 + ((n * 40 + i * 7) % 12)); }
      else if (n > 0.6) { c.fillStyle = "#4c485d"; c.beginPath(); c.ellipse(px + 32, py + 34, 14, 6, 0, 0, 7); c.fill(); }
    }
    if (tile !== "rock") return;
    c.fillStyle = "rgba(30,26,36,.4)"; c.beginPath(); c.ellipse(px + 34, py + 55, 28, 8, 0, 0, 7); c.fill();
    poly(c, px, py, [[5, 56], [10, 26], [26, 8], [46, 12], [58, 32], [59, 56]], "#6e6977");
    poly(c, px, py, [[10, 26], [26, 8], [46, 12], [38, 30], [20, 34]], "#eef5ff");
    poly(c, px, py, [[38, 30], [46, 12], [58, 32], [59, 56], [42, 56]], "#56515f");
  });
}
/** Volcan : cendre, orgues de basalte et coulées de lave. */
function paintVolcano(c: Paint, arena: Arena) {
  eachTile(arena, (tile, px, py, n) => {
    c.fillStyle = (px / CELL + py / CELL) % 2 ? "#6b5a5e" : "#76646a";
    c.fillRect(px, py, CELL, CELL);
    if (tile === "floor" && n > 0.74) { c.fillStyle = "#594a4e"; c.beginPath(); c.ellipse(px + 32, py + 36, 5 + n * 9, 5, 0.2, 0, 7); c.fill(); }
    if (tile === "floor" && n < 0.09) { c.lineCap = "round"; for (const [width, color] of [[8, "rgba(255,120,50,.3)"], [3, "#ffb060"]] as const) { c.lineWidth = width; c.strokeStyle = color; c.beginPath(); c.moveTo(px + 8, py + 42); c.lineTo(px + 24, py + 28); c.lineTo(px + 36, py + 40); c.lineTo(px + 55, py + 22); c.stroke(); } }
    if (tile === "hole") {
      c.fillStyle = "#f0702c"; c.fillRect(px, py, CELL, CELL);
      c.fillStyle = "#ffab4a"; c.beginPath(); c.ellipse(px + 20 + n * 24, py + 34, 16, 8, 0.2, 0, 7); c.fill();
      if (n > 0.55) { c.fillStyle = "#5e2a26"; c.beginPath(); c.ellipse(px + 40 - n * 14, py + 18, 11, 6, -0.2, 0, 7); c.fill(); }
      if (arena.tiles[py / CELL - 1]?.[px / CELL] === "floor") { c.fillStyle = "#4a3a3e"; c.fillRect(px, py, CELL, 8); }
    }
    if (tile !== "rock") return;
    c.fillStyle = "rgba(20,14,18,.45)"; c.beginPath(); c.ellipse(px + 34, py + 55, 28, 8, 0, 0, 7); c.fill();
    for (const [x, top, wide] of [[4, 26, 20], [40, 20, 20], [20, 4, 24]] as const) {
      poly(c, px, py, [[x, 56], [x, top + 6], [x + wide / 2, top], [x + wide, top + 6], [x + wide, 56]], "#3f363e");
      poly(c, px, py, [[x, top + 6], [x + wide / 2, top], [x + wide, top + 6], [x + wide / 2, top + 13]], "#81717c");
      c.strokeStyle = "#221a20"; c.lineWidth = 2; c.beginPath(); c.moveTo(px + x + wide / 2, py + top + 13); c.lineTo(px + x + wide / 2, py + 56); c.stroke();
    }
  });
}
/** Couveuse : plaques de métal, bassins vides, colonnes de verre. */
function paintIncubator(c: Paint, arena: Arena) {
  eachTile(arena, (tile, px, py, n) => {
    c.fillStyle = (px / CELL + py / CELL) % 2 ? "#4d5a68" : "#566473";
    c.fillRect(px, py, CELL, CELL);
    c.strokeStyle = "rgba(20,26,34,.35)"; c.lineWidth = 2; c.strokeRect(px + 1, py + 1, CELL - 2, CELL - 2);
    if (tile === "floor") {
      c.fillStyle = "rgba(20,26,34,.45)"; for (const [x, y] of [[9, 9], [55, 9], [9, 55], [55, 55]] as const) { c.beginPath(); c.arc(px + x, py + y, 2.5, 0, 7); c.fill(); }
      if (n > 0.88) { c.fillStyle = "#6fa04c"; c.beginPath(); c.ellipse(px + 30, py + 40, 15, 6, 0.3, 0, 7); c.fill(); }
      if (n < 0.08) { c.fillStyle = "#efe6d2"; poly(c, px, py, [[18, 40], [26, 26], [34, 38], [40, 30], [46, 42]], "#efe6d2"); }
    }
    if (tile === "hole") {
      c.fillStyle = "#16303c"; c.fillRect(px, py, CELL, CELL);
      c.strokeStyle = "rgba(120,210,220,.5)"; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(px + 10, py + 24 + n * 16); c.quadraticCurveTo(px + 24, py + 16 + n * 16, px + 34, py + 24 + n * 16); c.stroke();
      if (arena.tiles[py / CELL - 1]?.[px / CELL] === "floor") { c.fillStyle = "#2f3b47"; c.fillRect(px, py, CELL, 12); }
    }
    if (tile !== "rock") return;
    c.fillStyle = "rgba(10,14,20,.45)"; c.beginPath(); c.ellipse(px + 33, py + 55, 25, 8, 0, 0, 7); c.fill();
    c.fillStyle = "#2f3b47"; c.fillRect(px + 12, py + 46, 40, 11); c.fillRect(px + 14, py + 2, 36, 9);
    c.fillStyle = "rgba(140,226,220,.75)"; c.fillRect(px + 16, py + 11, 32, 35);
    c.fillStyle = "#f4ead2"; c.beginPath(); c.ellipse(px + 32, py + 31, 9, 12, 0, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,.7)"; c.fillRect(px + 20, py + 14, 4, 26);
  });
}
const PAINTERS: Record<Arena["theme"], (c: Paint, arena: Arena) => void> = { blight: paintBlight, house: paintHouse, forest: paintForest, cave: paintCave, lake: paintLake, mountain: paintMountain, volcano: paintVolcano, incubator: paintIncubator };

export function startBoard(parent: HTMLElement, content: Content): Promise<Board> {
  return new Promise((resolve) => {
    new Phaser.Game({
      type: Phaser.AUTO, parent, width: 15 * CELL, height: 15 * CELL, transparent: true, banner: false,
      audio: { noAudio: true }, scale: { mode: Phaser.Scale.FIT }, input: { keyboard: false }, scene: new Board(content, resolve),
    });
  });
}
