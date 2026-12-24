import Phaser from "phaser";
import type { Building, Content, Interior, Pos, World, Zone } from "@mmo/game-core";
import { doorOf, WALK_SPEED, withGates, zoneAt, WORLD_TICK_MS, walk } from "@mmo/game-core";
import { AURA, CARE_REACH, parsePlace, TALK_REACH } from "@mmo/protocol";
import type { FightView, MoveInput, WorldView } from "@mmo/protocol";
import { boardSpriteUrl, SCALE, SPRITE_IDS } from "./sprites.ts";
import { buildingArt, paintGround, PROPS, TILE, variant } from "./world-art.ts";

const FONT = "Fredoka, 'Trebuchet MS', sans-serif";
const LEVELS: Record<string, string> = { facile: "#a6e88c", moyenne: "#ffd35c", difficile: "#ff9a7a", "extrême": "#ff6f94" };
/** Côté d'un morceau de carte, en tuiles : seuls ceux autour de l'écran sont peints et affichés. */
const CHUNK = 16;
/** Deux bâtiments de même sorte et de même taille ont le même dessin. */
const artKey = (b: Building) => `b-${b.kind}-${b.w}-${b.h}`;
type Body = { box: Phaser.GameObjects.Container; art: Phaser.GameObjects.Image[]; label: Phaser.GameObjects.Text; phase: number; x: number; y: number };
export type Spot = { kind: "npc" | "building"; id: string };
export type Link = { me: string; view: () => WorldView; send: (input: MoveInput) => void };

export class WorldScene extends Phaser.Scene {
  /** Groupe de monstres le plus proche, s'il y en a un à côté. */
  onNear: (encounter: string | null) => void = () => {};
  /** Combat ouvert dans lequel on se trouve, s'il y en a un. */
  onAura: (id: string | null) => void = () => {};
  /** Habitants et bâtiments à portée, du plus proche au plus loin. */
  onSpots: (spots: Spot[]) => void = () => {};
  /** Lieu où l'on se trouve, s'il a un nom. */
  onZone: (zone: Zone | undefined) => void = () => {};
  /** On vient de changer de lieu. */
  onPlace: () => void = () => {};
  /** Le lieu affiché, et le bâtiment où l'on se trouve. */
  world: World;
  building: Building | null = null;
  private outside: World;
  private interiors: Record<string, Interior>;
  private interior: Interior | null = null;
  private here = "";
  private cleared = "";
  /** Décor fixe du lieu, refait à chaque changement. */
  private decor: Phaser.GameObjects.GameObject[] = [];
  private gates = new Map<string, Phaser.GameObjects.Image[]>();
  private built = 0;
  private content: Content;
  private ready: () => void;
  private link: Link | null = null;
  private chunks = new Map<string, { x: number; y: number; props: Phaser.GameObjects.Image[]; ground: Phaser.GameObjects.Image | null; shown: boolean }>();
  private bodies = new Map<string, Body>();
  private auras = new Map<string, { ring: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; open: boolean }>();
  private aura: string | null | undefined;
  private spots: string | undefined;
  private marks = new Map<string, Phaser.GameObjects.Container>();
  private keys = new Set<string>();
  /** Touches effleurées entre deux pas : elles comptent quand même pour un pas. */
  private held: { id: number; x: number; y: number } | null = null;
  private tapped = new Set<string>();
  private pending: MoveInput[] = [];
  private seq = 0;
  private clock = 0;
  private before: Pos = { x: 0, y: 0 };
  private now: Pos = { x: 0, y: 0 };
  private walking = false;
  private near: string | null | undefined;
  private zone: string | undefined;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(world: World, interiors: Record<string, Interior>, content: Content, ready: () => void) {
    super("monde");
    this.world = this.outside = world;
    this.interiors = interiors;
    this.content = content;
    this.ready = ready;
  }

  async create() {
    const images: [string, string][] = [
      ...SPRITE_IDS.map((id): [string, string] => [id, boardSpriteUrl(id)]),
      ...Object.entries(PROPS).map(([id, p]): [string, string] => [id, p.src]),
      ...new Map([this.outside, ...Object.values(this.interiors).map((i) => i.world)].flatMap((w) => w.buildings).map((b) => [artKey(b), buildingArt(b).src])),
    ];
    await Promise.all(images.map(async ([id, src]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      this.textures.addImage(id, img);
    }));
    this.build();
    this.fit();
    this.scale.on("resize", () => this.fit());
    addEventListener("keydown", (e) => {
      if ((e.target as Element).closest?.("input, textarea, select, dialog") || document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (MOVES[e.code]) { this.keys.add(e.code); this.tapped.add(e.code); e.preventDefault(); }
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => { this.keys.clear(); this.held = null; });
    // Phaser écoute toute la fenêtre : seul un appui commencé sur le décor fait marcher, jamais un bouton ou un dialogue.
    const view = this.game.canvas;
    const point = (e: PointerEvent) => {
      const r = view.getBoundingClientRect();
      this.held = { id: e.pointerId, x: ((e.clientX - r.left) * view.width) / r.width, y: ((e.clientY - r.top) * view.height) / r.height };
    };
    view.addEventListener("pointerdown", (e) => { if (e.button === 0) point(e); });
    addEventListener("pointermove", (e) => { if (this.held?.id === e.pointerId) point(e); });
    for (const end of ["pointerup", "pointercancel"] as const) addEventListener(end, (e) => { if (this.held?.id === e.pointerId) this.held = null; });
    this.ready();
  }

  /** Affiche un autre lieu : le monde, ou l'intérieur d'un bâtiment. */
  private go(place: string, cleared: string) {
    this.here = place;
    this.cleared = cleared;
    const { interior, building } = parsePlace(place);
    this.interior = this.interiors[interior] ?? null;
    this.building = this.interior ? this.outside.buildings.find((b) => b.id === building) ?? null : null;
    this.world = this.interior ? withGates(this.interior, cleared.split(",")) : this.outside;
    for (const o of this.decor) { this.tweens.killTweensOf(o); o.destroy(); }
    this.decor = [];
    for (const k of this.chunks.values()) { if (k.ground) { const key = k.ground.texture.key; k.ground.destroy(); this.textures.remove(key); } for (const p of k.props) p.destroy(); }
    this.chunks.clear();
    this.marks.clear();
    this.gates.clear();
    this.pending = [];
    this.halt();
    this.build();
    this.near = this.aura = this.spots = this.zone = undefined;
    this.onPlace();
  }
  private build() {
    const { width, height } = this.world;
    this.built++;
    for (let y = 0; y < height; y += CHUNK) for (let x = 0; x < width; x += CHUNK) this.chunks.set(`${x / CHUNK},${y / CHUNK}`, { x, y, props: [], ground: null, shown: true });
    this.addProps();
    this.addNpcs();
    this.cameras.main.setBackgroundColor(this.interior ? "#241a30" : "#3a2f45");
    if (this.still) return;
    const cam = this.cameras.main;
    // Sans remise à zéro, le moteur dessine un voile transparent sur tout l'écran jusqu'au prochain fondu.
    cam.once("camerafadeincomplete", () => cam.fadeEffect.reset());
    cam.fadeIn(220, 20, 13, 28);
  }
  /** Un passage s'ouvre quand le groupe qui le gardait est vaincu. */
  private openGates(cleared: string) {
    this.cleared = cleared;
    const done = cleared.split(",");
    this.world = withGates(this.interior!, done);
    for (const [group, images] of this.gates) {
      if (!done.includes(group)) continue;
      this.gates.delete(group);
      this.tweens.add({ targets: images, alpha: 0, scaleY: 0.1, duration: this.still ? 1 : 700, onComplete: () => images.forEach((i) => i.destroy()) });
    }
  }
  /** Centre l'image, sans montrer l'extérieur de la carte quand elle est plus grande que l'écran. */
  private look(x: number, y: number) {
    const cam = this.cameras.main, halfW = cam.width / cam.zoom / 2, halfH = cam.height / cam.zoom / 2;
    const { width, height } = this.world, w = width * TILE, h = height * TILE;
    const at = { x: w < halfW * 2 ? w / 2 : Phaser.Math.Clamp(x, halfW, w - halfW), y: h < halfH * 2 ? h / 2 : Phaser.Math.Clamp(y, halfH, h - halfH) };
    cam.centerOn(at.x, at.y);
    this.showChunks({ x: at.x / TILE, y: at.y / TILE });
  }

  private addProps() {
    const place = (key: string, x: number, bottom: number, w: number, h: number) =>
      this.add.image(x, bottom, key).setOrigin(0.5, 1).setDisplaySize(w, h).setDepth(bottom);
    this.world.terrain.forEach((row, y) => row.forEach((t, x) => {
      const key = t === "tree" ? `tree-${variant(x, y, 2)}` : t === "deadTree" ? `dead-${variant(x, y, 2)}`
        : t === "ruin" ? `ruin-${variant(x, y, 3)}` : t === "rubble" ? "rubble" : t === "pine" || t === "fir" ? `pine-${variant(x, y, 2)}`
          : t === "basalt" ? `basalt-${variant(x, y, 5) === 0 ? 1 : 0}` : t === "charred" ? `charred-${variant(x, y, 2)}` : t === "cliff" ? `cliff-${variant(x, y, 9) === 0 ? 2 : variant(x, y, 2)}` : t === "snowPine" ? `snowpine-${variant(x, y, 2)}` : t === "willow" ? `willow-${variant(x, y, 2)}` : t === "reed" ? `reed-${variant(x, y, 2)}` : t === "stump" ? `stump-${variant(x, y, 2)}` : t === "rock" ? `rock-${variant(x, y, 7) === 0 ? 1 : 0}` : (t === "wall" || t === "plateWall") && y === this.world.height - 1 ? `${t}-low` : INDOOR.has(t as string) ? t : null;
      if (!key) return;
      const p = PROPS[key]!;
      const flip = t !== "ruin" && !INDOOR.has(t as string) && variant(y, x, 2) === 1;
      const image = place(key, (x + 0.5) * TILE, (y + 1) * TILE - (t === "ruin" || t === "rock" || t === "cliff" || t === "basalt" || t === "wall" || t === "plateWall" ? 0 : 4), p.w, p.h).setFlipX(flip);
      this.chunks.get(`${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`)!.props.push(image);
    }));
    const wall = this.world.terrain[0]![0] === "plateWall" ? "gate-plate" : "gate-wall";
    for (const g of this.interior?.gates ?? []) {
      if (this.cleared.split(",").includes(g.group)) continue;
      const images = Array.from({ length: g.w }, (_, i) => place(wall, (g.x + i + 0.5) * TILE, (g.y + g.h) * TILE, PROPS[wall]!.w, PROPS[wall]!.h));
      this.decor.push(...images);
      this.gates.set(g.group, [...(this.gates.get(g.group) ?? []), ...images]);
    }
    for (const b of this.world.buildings) {
      const art = buildingArt(b);
      const bottom = (b.y + b.h) * TILE;
      this.decor.push(place(artKey(b), (b.x + b.w / 2) * TILE, bottom, art.w, art.h));
      if (b.name) this.decor.push(this.text((b.x + b.w / 2) * TILE, bottom - art.h - 4, b.name, "#fff6dc", 17).setDepth(9000));
    }
  }

  /** Peint et montre les morceaux autour de l'écran, cache les autres. Au plus un morceau hors écran peint par image. */
  private showChunks(center: Pos) {
    const cam = this.cameras.main, halfW = cam.width / cam.zoom / 2 / TILE, halfH = cam.height / cam.zoom / 2 / TILE;
    const cx = center.x, cy = center.y;
    let spare = 1;
    for (const [id, k] of this.chunks) {
      const near = (margin: number) => k.x < cx + halfW + margin && k.x + CHUNK > cx - halfW - margin && k.y < cy + halfH + margin && k.y + CHUNK > cy - halfH - margin;
      const shown = near(3);
      if (!k.ground && (shown || (spare > 0 && near(CHUNK)))) {
        if (!shown) spare--;
        const side = CHUNK * TILE + 8;
        const key = `sol-${this.built}-${id}`;
        const canvas = this.textures.createCanvas(key, side, side)!;
        paintGround(canvas.getContext(), this.world, k.x, k.y, CHUNK);
        canvas.refresh();
        k.ground = this.add.image(k.x * TILE, k.y * TILE, key).setOrigin(0).setDepth(-1);
      }
      k.ground?.setVisible(shown);
      if (k.shown === shown) continue;
      k.shown = shown;
      for (const p of k.props) p.setVisible(shown);
    }
  }

  private text(x: number, y: number, value: string, color: string, size: number) {
    return this.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "600", color, stroke: "#1c1426", strokeThickness: 5, align: "center", resolution: 2 }).setOrigin(0.5, 1);
  }

  /** Garde une quinzaine de tuiles visibles, quel que soit l'écran. */
  private fit() {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(Phaser.Math.Clamp(Math.max(width / (24 * TILE), height / (15 * TILE)), 0.5, 4));
  }

  /** Branche ou débranche la scène du serveur. */
  connect(link: Link | null) {
    this.link = link;
    this.pending = [];
    this.seq = 0;
    for (const b of this.bodies.values()) this.drop(b);
    this.bodies.clear();
    for (const a of this.auras.values()) { a.ring.destroy(); a.label.destroy(); }
    this.auras.clear();
    this.near = this.aura = this.spots = this.zone = undefined;
    const mine = link?.view().players.get(link.me);
    if (mine) {
      this.now = this.before = { x: mine.x, y: mine.y };
      this.sync(mine);
      this.look(mine.x * TILE, mine.y * TILE);
    }
  }
  /** Suit le lieu où le serveur place le joueur. */
  private sync(mine: { place: string; x: number; y: number }) {
    const cleared = this.link?.view().places?.get(mine.place)?.cleared ?? "";
    if (mine.place !== this.here) {
      this.go(mine.place, cleared);
      this.now = this.before = { x: mine.x, y: mine.y };
    } else if (cleared !== this.cleared) this.openGates(cleared);
  }
  /** Éclair blanc d'un voyage en capsule. */
  flash() { if (!this.still) this.cameras.main.flash(450, 220, 250, 255); }
  /** Après une coupure, repart de la position du serveur. */
  resync() { this.pending = []; }
  /** Arrête la marche, par exemple quand une fenêtre s'ouvre. */
  halt() { this.keys.clear(); this.tapped.clear(); this.held = null; }
  sleep() { this.halt(); this.game.loop.sleep(); }
  wake() { this.halt(); this.resync(); this.game.loop.wake(); }
  get position(): Pos { return this.now; }

  private direction(): Pos {
    let x = 0, y = 0;
    for (const k of new Set([...this.keys, ...this.tapped])) { x += MOVES[k]![0]; y += MOVES[k]![1]; }
    this.tapped.clear();
    if (x || y) { const l = Math.hypot(x, y); return { x: Math.sign(x) * Math.abs(x) / l, y: Math.sign(y) * Math.abs(y) / l }; }
    // Souris ou doigt maintenu : marcher vers le pointeur.
    const p = this.held;
    if (!p) return { x: 0, y: 0 };
    const at = this.cameras.main.getWorldPoint(p.x, p.y);
    const dx = at.x / TILE - this.now.x, dy = at.y / TILE - this.now.y, far = Math.hypot(dx, dy);
    return far < 0.35 ? { x: 0, y: 0 } : { x: dx / far, y: dy / far };
  }

  override update(_: number, delta: number) {
    const link = this.link;
    const view = link?.view();
    const mine = view?.players.get(link!.me);
    if (!link || !view || !mine) return;
    this.sync(mine);
    this.clock = Math.min(this.clock + delta, WORLD_TICK_MS * 5);
    while (this.clock >= WORLD_TICK_MS) {
      this.clock -= WORLD_TICK_MS;
      const dir = mine.online && !mine.fight ? this.direction() : { x: 0, y: 0 };
      this.walking = dir.x !== 0 || dir.y !== 0;
      if (this.walking) {
        const input = { seq: ++this.seq, ...dir };
        this.pending.push(input);
        link.send(input);
      }
      // Position du serveur, plus les pas qu'il n'a pas encore reçus.
      this.pending = this.pending.filter((i) => i.seq > mine.seq).slice(-60);
      this.before = this.now;
      this.now = this.pending.reduce((p, i) => walk(this.world, p, i, WALK_SPEED), { x: mine.x, y: mine.y });
    }
    const k = this.clock / WORLD_TICK_MS;
    const seen = new Set<string>();
    for (const [id, p] of view.players) {
      if (p.place !== mine.place) continue;
      const body = this.body(`p-${id}`, () => this.playerBody(p.creature, id === link.me, p));
      seen.add(`p-${id}`);
      const self = id === link.me;
      const at = self ? { x: this.before.x + (this.now.x - this.before.x) * k, y: this.before.y + (this.now.y - this.before.y) * k } : this.ease(body, p, delta);
      this.place(body, at, self ? this.walking : p.moving, delta);
      body.box.setAlpha(p.online ? 1 : 0.45);
      const label = [p.name, p.title, p.fight ? "(en combat)" : ""].filter(Boolean).join("\n");
      if (body.label.text !== label) body.label.setText(label);
    }
    let near: string | null = null, best = 2.6;
    for (const [id, g] of view.groups) {
      if (g.place !== mine.place) continue;
      const body = this.body(`g-${id}`, () => this.groupBody(g.encounter, g));
      seen.add(`g-${id}`);
      const was = { x: body.x, y: body.y };
      const at = this.ease(body, g, delta);
      this.place(body, at, Math.hypot(at.x - was.x, at.y - was.y) > 0.0015 * delta / 16, delta);
      const far = Math.hypot(g.x - this.now.x, g.y - this.now.y);
      if (far < best) { best = far; near = g.encounter; }
    }
    const fights = new Map([...view.fights].filter(([, f]) => f.place === mine.place));
    this.drawAuras(fights);
    let aura: string | null = null, close = AURA;
    if (!mine.fight) for (const [id, f] of fights) {
      const far = Math.hypot(f.x - this.now.x, f.y - this.now.y);
      if (f.open && far <= close) { close = far; aura = id; }
    }
    if (aura !== this.aura) { this.aura = aura; this.onAura(aura); }
    const spots = this.nearbySpots();
    const key = spots.map((s) => s.id).join();
    if (key !== this.spots) { this.spots = key; this.onSpots(spots); }
    for (const [id, b] of this.bodies) if (!seen.has(id)) { this.drop(b); this.bodies.delete(id); }
    const me = this.bodies.get(`p-${link.me}`)!;
    this.look(me.box.x, me.box.y - 20);
    if (near !== this.near) { this.near = near; this.onNear(near); }
    const zone = this.building ? { id: this.here, name: this.building.name, x: 0, y: 0, w: 0, h: 0, safe: this.world.groups.length === 0 } : zoneAt(this.world, this.now);
    if ((zone?.id ?? "") !== this.zone) { this.zone = zone?.id ?? ""; this.onZone(zone); }
  }

  private nearbySpots(): Spot[] {
    const all = [
      ...this.world.npcs.map((n) => ({ kind: "npc" as const, id: n.id, at: { x: n.x, y: n.y }, reach: TALK_REACH })),
      ...this.world.buildings.map((b) => ({ kind: "building" as const, id: b.id, at: doorOf(b), reach: b.kind === "exit" ? 1.7 : b.interior ? TALK_REACH : CARE_REACH })),
    ].map((s) => ({ ...s, far: Math.hypot(s.at.x - this.now.x, s.at.y - this.now.y) }));
    return all.filter((s) => s.far <= s.reach).sort((a, b) => a.far - b.far).map(({ kind, id }) => ({ kind, id }));
  }
  /** Signe au-dessus d'un habitant : « ! » nouvelle quête, « ? » quête à rendre. */
  mark(npc: string, sign: string) {
    const badge = this.marks.get(npc);
    (badge?.getAt(1) as Phaser.GameObjects.Text | undefined)?.setText(sign);
    badge?.setVisible(sign !== "");
  }
  private addNpcs() {
    for (const n of this.world.npcs) {
      const x = n.x * TILE, y = n.y * TILE;
      this.decor.push(this.add.graphics().fillStyle(0x1c1426, 0.35).fillEllipse(x, y + 12, 74, 20).setDepth(y));
      const art = this.sprite(n.sprite, x, y + 18, 104).setDepth(y + 12);
      this.decor.push(art, this.text(x, y - 80, n.name, "#c9f0b0", 17).setDepth(9000));
      const disc = this.add.graphics().fillStyle(0xffd35c).fillCircle(0, 0, 19).lineStyle(4, 0x1c1426).strokeCircle(0, 0, 19);
      const sign = this.add.container(x, y - 126, [disc, this.text(0, 0, "", "#1c1426", 28).setOrigin(0.5).setStroke("#1c1426", 0)]).setDepth(9001).setVisible(false);
      this.marks.set(n.id, sign);
      this.decor.push(sign);
      if (this.still) continue;
      this.tweens.add({ targets: art, scaleY: art.scaleY * 1.03, duration: 1600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.tweens.add({ targets: sign, y: sign.y - 10, duration: 600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
  }
  /** Aura dorée tant qu'on peut rejoindre, marque rouge ensuite. */
  private drawAuras(fights: Map<string, FightView>) {
    for (const [id, a] of this.auras) if (!fights.has(id)) { a.ring.destroy(); a.label.destroy(); this.auras.delete(id); }
    for (const [id, f] of fights) {
      const x = f.x * TILE, y = f.y * TILE;
      let a = this.auras.get(id);
      if (!a || a.open !== f.open) {
        a?.ring.destroy();
        a?.label.destroy();
        const ring = this.add.graphics({ x, y }).setDepth(1);
        const size = (f.open ? AURA : 1.1) * TILE;
        const color = f.open ? 0xffd35c : 0xff5a5f;
        ring.fillStyle(color, f.open ? 0.16 : 0.25).fillCircle(0, 0, size).lineStyle(6, color, 0.95).strokeCircle(0, 0, size);
        if (f.open) {
          // Carreaux de l'arène, découpés dans le cercle
          ring.lineStyle(2, 0xfff2c4, 0.4);
          for (let i = -4; i <= 4; i++) { const h = Math.sqrt(AURA * AURA - i * i) * TILE; ring.lineBetween(i * TILE, -h, i * TILE, h).lineBetween(-h, i * TILE, h, i * TILE); }
        }
        this.drawSwords(ring);
        this.auras.set(id, a = { ring, open: f.open, label: this.text(x, y + (f.open ? -2.9 * TILE : 2.2 * TILE), "", f.open ? "#ffe39a" : "#ff9a9a", 17).setDepth(9400) });
      }
      const e = this.content.encounters[f.encounter]!;
      const text = f.open ? `${e.name} (${e.difficulty})\n${f.seconds} s, ${f.players} / ${this.content.rules.maxPlayers} joueurs` : `${e.name}\ncombat en cours`;
      if (a.label.text !== text) a.label.setText(text);
    }
  }
  private drawSwords(g: Phaser.GameObjects.Graphics) {
    for (const s of [1, -1]) {
      g.lineStyle(11, 0x1c1426, 1).lineBetween(-20 * s, -20, 20 * s, 20).lineStyle(6, 0xf4f0ff, 1).lineBetween(-20 * s, -20, 10 * s, 10);
      g.lineStyle(6, 0xc98a3c, 1).lineBetween(10 * s, 10, 20 * s, 20).lineBetween(4 * s, 17, 17 * s, 4);
    }
  }

  /** Rapproche en douceur un autre personnage de sa position reçue. */
  private ease(b: Body, to: Pos, delta: number): Pos {
    if (Math.hypot(to.x - b.x, to.y - b.y) > 4) return { x: to.x, y: to.y };
    const f = 1 - Math.exp(-delta / 110);
    return { x: b.x + (to.x - b.x) * f, y: b.y + (to.y - b.y) * f };
  }

  private body(id: string, make: () => Body): Body {
    let b = this.bodies.get(id);
    if (!b) this.bodies.set(id, b = make());
    return b;
  }

  private place(b: Body, at: Pos, moving: boolean, delta: number) {
    const dx = at.x - b.x;
    if (Math.abs(dx) > 0.004) b.art.forEach((a) => a.setFlipX(dx < 0));
    b.x = at.x;
    b.y = at.y;
    b.phase += moving && !this.still ? delta / 85 : 0;
    b.art.forEach((a, i) => {
      const step = moving && !this.still ? Math.abs(Math.sin(b.phase + i * 1.3)) : 0;
      a.y = (a.getData("y") as number) - step * 6;
      a.setAngle(moving && !this.still ? Math.sin(b.phase + i) * 4 : 0);
    });
    const depth = at.y * TILE + 12;
    b.box.setPosition(at.x * TILE, at.y * TILE).setDepth(depth);
    b.label.setPosition(at.x * TILE, at.y * TILE - (b.label.getData("up") as number)).setDepth(9500 + at.y);
  }

  private sprite(key: string, x: number, y: number, size: number) {
    return this.add.image(x, y, key).setOrigin(0.5, 0.92).setDisplaySize(size, size).setData("y", y);
  }
  private playerBody(creature: string, self: boolean, at: Pos): Body {
    const shadow = this.add.graphics().fillStyle(0x1c1426, 0.35).fillEllipse(0, 12, 42, 16);
    shadow.lineStyle(3, self ? 0xffd35c : 0x7fd8f5, 1).strokeEllipse(0, 12, 42, 16);
    const art = this.sprite(creature, 0, 17, creature === "cendrel" ? 84 : 70);
    const label = this.text(0, 0, "", self ? "#ffe39a" : "#ffffff", 16).setData("up", creature === "cendrel" ? 60 : 50);
    return { box: this.add.container(0, 0, [shadow, art]), art: [art], label, phase: 0, x: at.x, y: at.y };
  }
  private groupBody(encounter: string, at: Pos): Body {
    const e = this.content.encounters[encounter]!;
    const spots = [[0, 14], [-32, -2], [32, -4], [2, -20]].slice(0, e.monsters.length).reverse();
    const big = Math.max(...e.monsters.map((m) => SCALE[m] ?? 1));
    // Un gardien prend de la place : ses compagnons s'écartent.
    if (big > 1.4) spots.forEach((p) => { if (p[0] !== 0) { p[0]! *= 2; p[1]! += 14; } });
    const shadow = this.add.graphics().fillStyle(0x1c1426, 0.4);
    spots.forEach(([x, y]) => shadow.fillEllipse(x!, y! - 4, 40, 15));
    const art = spots.map(([x, y], i) => { const m = e.monsters[e.monsters.length - 1 - i]!; return this.sprite(m, x!, y!, 58 * (SCALE[m] ?? 1)); });
    const label = this.text(0, 0, `${e.name}\n${e.difficulty}, ${e.monsters.length} monstre${e.monsters.length > 1 ? "s" : ""}`, LEVELS[e.difficulty]!, 15).setData("up", (e.monsters.length > 3 ? 76 : 56) + (big > 1.4 ? 34 : 0));
    return { box: this.add.container(0, 0, [shadow, ...art]), art, label, phase: 0, x: at.x, y: at.y };
  }
  private drop(b: Body) { b.box.destroy(); b.label.destroy(); }
}

/** Décor des intérieurs : une image par sorte de case. */
const INDOOR = new Set(["wall", "plateWall", "shelf", "table", "bed", "jar", "debris", "pillar", "eggs", "tank"]);

/** Touches physiques : ZQSD sur un clavier français, WASD ailleurs. */
const MOVES: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export function startWorld(parent: HTMLElement, world: World, interiors: Record<string, Interior>, content: Content): Promise<WorldScene> {
  const dpr = Math.min(2, devicePixelRatio || 1);
  return new Promise((resolve) => {
    const scene: WorldScene = new WorldScene(world, interiors, content, () => resolve(scene));
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent, banner: false, audio: { noAudio: true }, input: { keyboard: false }, scene,
      scale: { mode: Phaser.Scale.NONE, width: parent.clientWidth * dpr, height: parent.clientHeight * dpr, zoom: 1 / dpr },
    });
    new ResizeObserver(() => {
      if (parent.clientWidth && parent.clientHeight) game.scale.resize(parent.clientWidth * dpr, parent.clientHeight * dpr);
    }).observe(parent);
  });
}
