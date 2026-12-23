import type { Building, Terrain, World } from "@mmo/game-core";

export const TILE = 48;
const url = (w: number, h: number, body: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`)}`;
const INK = "#231a2e";

/** Objets posés au sol. Leur bas touche le bas de la tuile. */
export const PROPS: Record<string, { w: number; h: number; src: string }> = Object.fromEntries(Object.entries({
  "tree-0": [64, 84, `<path d="M27 56h10l3 25H24z" fill="#7a5233" stroke="${INK}" stroke-width="3"/><path d="M32 4c13 0 18 9 17 15 9 2 13 11 9 20-3 12-14 18-26 18S9 51 6 39C2 30 6 21 15 19 14 13 19 4 32 4z" fill="#4f9a57" stroke="${INK}" stroke-width="3"/><path d="M30 9c-9 1-11 8-10 12-8 1-11 8-9 14 5-6 10-6 15-5 0-8 4-15 12-18-2-2-5-3-8-3z" fill="#7cc46c"/>`],
  "tree-1": [64, 84, `<path d="M28 60h8l3 21H25z" fill="#6d4a30" stroke="${INK}" stroke-width="3"/><path d="M32 3l15 23h-6l13 18h-8l12 18H6l12-18h-8l13-18h-6z" fill="#3f8659" stroke="${INK}" stroke-width="3"/><path d="M31 10L20 27h6L15 44h8L13 58h12z" fill="#66b472"/>`],
  "dead-0": [64, 84, `<path d="M26 82c3-16 2-24-1-33-6-3-11-9-13-19 5 6 9 9 14 10-2-11-1-20 3-32 2 12 3 19 4 27 5-3 9-8 11-16 2 11-2 20-9 26-2 9-2 20 4 37z" fill="#54405f" stroke="${INK}" stroke-width="3"/><path d="M31 72c-1-8-1-16 1-25" stroke="#e05bd0" stroke-width="2.5" fill="none"/>`],
  "dead-1": [64, 84, `<path d="M24 82c4-12 4-22 2-30L10 38c8 1 13 3 17 6l2-22-8-12c7 3 11 7 12 12l10-14c0 12-4 19-9 25l-1 13 16-8c-4 9-9 13-15 16-1 10 1 19 5 28z" fill="#4a3a55" stroke="${INK}" stroke-width="3"/><circle cx="29" cy="60" r="3.5" fill="#e05bd0"/><circle cx="34" cy="69" r="2.5" fill="#e05bd0"/>`],
  "ruin-0": [48, 104, `<path d="M2 102V22l9-7 6 9 8-20 9 13 5-6 7 9v82z" fill="#8a8494" stroke="${INK}" stroke-width="3"/><path d="M36 21l8 1v78h-9z" fill="#655f70"/><path d="M10 40h11v16H10zM10 68h11v16H10z" fill="#2c2538"/><path d="M27 30l4 14-6 9 5 16" stroke="${INK}" stroke-width="2" fill="none"/><path d="M25 4v-3M34 17l3-12" stroke="#a8613f" stroke-width="3"/>`],
  "ruin-1": [48, 104, `<path d="M2 102V52l11-6 7 8 8-13 6 11 12-4v54z" fill="#97909f" stroke="${INK}" stroke-width="3"/><path d="M36 52l8-2v50h-8z" fill="#6d6678"/><path d="M12 66h14v20H12z" fill="#2c2538"/><path d="M12 76h14M19 66v20" stroke="#97909f" stroke-width="2.5"/><path d="M3 97c8-6 14-2 20-7s11 1 20-4" stroke="#6a9a4a" stroke-width="4" fill="none"/>`],
  "ruin-2": [48, 104, `<path d="M2 102V74l12-9 9 11 8-6 15 13v19z" fill="#7f788a" stroke="${INK}" stroke-width="3"/><path d="M36 76l8 8v16h-8z" fill="#5f586b"/><path d="M8 80l9 5M20 92h12" stroke="${INK}" stroke-width="2"/><path d="M23 76V60M31 70l4-13" stroke="#a8613f" stroke-width="3"/>`],
  "rubble": [56, 44, `<path d="M4 40l6-16 13-8 11 6 10-4 9 13-1 9z" fill="#8a8494" stroke="${INK}" stroke-width="3"/><path d="M23 16l-5 13 8 11M34 22l4 9" stroke="${INK}" stroke-width="2" fill="none"/><path d="M10 24l13-8 11 6-14 6z" fill="#b3adbd"/>`],
} satisfies Record<string, [number, number, string]>).map(([id, [w, h, body]]) => [id, { w, h, src: url(w, h, body) }]));

/** Bâtiments : l'emprise au sol, plus un toit qui dépasse vers le haut. */
export const ROOF = 62;
export function buildingArt(b: Building): { w: number; h: number; src: string } {
  const w = b.w * TILE, base = b.h * TILE, h = base + ROOF, m = w / 2;
  const line = `stroke="${INK}" stroke-width="4"`;
  const wall = h - 74;
  const door = (fill: string) => `<path d="M${m - 20} ${h - 3}v-38a20 20 0 0 1 40 0v38z" fill="${fill}" ${line}/>`;
  const win = (x: number, fill: string) => `<rect x="${x - 12}" y="${h - 54}" width="24" height="26" rx="4" fill="${fill}" ${line}/><path d="M${x} ${h - 54}v26M${x - 12} ${h - 41}h24" stroke="${INK}" stroke-width="2.5"/>`;
  const house = (walls: string, roof: string, light: string) =>
    `<path d="M10 ${wall}h${w - 20}v${h - wall - 3}H10z" fill="${walls}" ${line}/><path d="M4 ${wall + 10}L26 28Q${m} 10 ${w - 26} 28L${w - 4} ${wall + 10}Q${m} ${wall + 24} 4 ${wall + 10}z" fill="${roof}" ${line}/>
     <path d="M30 34Q${m} 18 ${w - 30} 34L${w - 25} 48Q${m} 32 25 48z" fill="${light}"/>`;
  const body = {
    temple: () => `<path d="M8 ${h - 16}h${w - 16}v13H8z" fill="#cfc6b4" ${line}/><path d="M22 ${wall - 6}h${w - 44}v${h - wall - 10}H22z" fill="#e9e2d0" ${line}/>
      ${[40, 84, w - 84, w - 40].map((x) => `<rect x="${x - 9}" y="${wall}" width="18" height="${h - wall - 16}" fill="#fff9ea" ${line}/>`).join("")}${door("#3b2c4d")}
      <path d="M6 ${wall + 6}L${m} 12L${w - 6} ${wall + 6}z" fill="#d9a441" ${line}/><path d="M${m} 24L34 ${wall - 4}h30z" fill="#f2cd74"/><circle cx="${m}" cy="${wall - 32}" r="17" fill="#3b2c4d" ${line}/>
      <path d="M${m} ${wall - 44}c8 9 8 14 0 24-8-10-8-15 0-24z" fill="#ffd35c"/>`,
    care: () => `${house("#fbeee2", "#ef7d8a", "#ffb0b4")}${door("#7a4b5c")}${win(38, "#fff0b0")}${win(w - 38, "#fff0b0")}<circle cx="${m}" cy="${wall - 18}" r="20" fill="#fff" ${line}/><path d="M${m} ${wall - 30}v24M${m - 12} ${wall - 18}h24" stroke="#e0485c" stroke-width="8"/>`,
    shop: () => `${house("#f2dfb8", "#3f8f9a", "#7cc4c6")}${door("#5a3b2a")}${win(38, "#fff0b0")}${win(w - 38, "#fff0b0")}<path d="M14 ${wall + 14}h${w - 28}v13q-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0-10 10-20 0z" fill="#ffd35c" ${line}/>`,
    house: () => `${house("#ecd9bd", "#a8623f", "#cf8a5c")}${door("#5a3b2a")}${win(38, "#fff0b0")}${win(w - 38, "#fff0b0")}`,
    abandoned: () => `${house("#8f8592", "#5b4a6b", "#7a6690")}${door("#1c1426")}${win(40, "#2a1d38")}${win(w - 40, "#2a1d38")}
      <path d="M${m - 27} ${h - 38}l54 14M${m - 26} ${h - 16}l52-14M26 ${h - 52}l28 20M${w - 54} ${h - 34}l28-14" stroke="#a87b4f" stroke-width="7"/>
      <path d="M${m + 22} 26l-16 22 22 10-14 20" stroke="${INK}" stroke-width="4" fill="none"/><path d="M12 ${h - 10}c16-18 22 4 34-10M${w - 12} ${h - 8}c-14-16-22 2-32-8" stroke="#e05bd0" stroke-width="5" fill="none"/>`,
  }[b.kind]();
  return { w, h, src: url(w, h, body) };
}

const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
export const variant = (x: number, y: number, count: number) => Math.floor(hash(x + 0.5, y + 0.25) * count);
/** Bruit doux, entre 0 et 1. */
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const s = (t: number) => t * t * (3 - 2 * t);
  const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * s(fx);
  const low = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * s(fx);
  return top + (low - top) * s(fy);
}

const COLORS: Record<"grass" | "path" | "blight" | "road" | "acid", [number[], number[]]> = {
  grass: [[118, 176, 88], [146, 200, 104]], path: [[205, 172, 122], [222, 193, 145]],
  blight: [[82, 66, 88], [110, 87, 104]], road: [[72, 70, 82], [88, 86, 98]], acid: [[118, 42, 132], [172, 66, 172]],
};
const ground = (t: Terrain | undefined): keyof typeof COLORS =>
  t === "tree" ? "grass" : t === "path" || t === "grass" || t === "road" || t === "acid" ? t : "blight";

/** Peint le sol une fois. Les limites entre terrains sont irrégulières pour ne pas voir la grille. */
export function paintGround(c: CanvasRenderingContext2D, w: World) {
  const B = 8;
  for (let py = 0; py < w.height * TILE; py += B) {
    for (let px = 0; px < w.width * TILE; px += B) {
      const jx = (noise(px / 26, py / 26) - 0.5) * 26, jy = (noise(px / 26 + 40, py / 26 + 9) - 0.5) * 26;
      const tx = Math.min(w.width - 1, Math.max(0, Math.floor((px + jx) / TILE)));
      const ty = Math.min(w.height - 1, Math.max(0, Math.floor((py + jy) / TILE)));
      const [a, b] = COLORS[ground(w.terrain[ty]![tx])];
      const k = Math.min(1, Math.max(0, noise(px / 90, py / 90) * 0.75 + hash(px, py) * 0.25));
      c.fillStyle = `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * k)).join(",")})`;
      c.fillRect(px, py, B, B);
    }
  }
  c.lineCap = c.lineJoin = "round";
  const free = (x: number, y: number, t: Terrain) => w.terrain[y]?.[x] === t && !w.solid[y]![x];
  for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
    const r = hash(x, y), px = x * TILE, py = y * TILE;
    if (free(x, y, "grass")) {
      if (r > 0.55) {
        c.strokeStyle = "#5f9c4c"; c.lineWidth = 3; c.beginPath();
        for (const d of [-6, 0, 6]) { c.moveTo(px + 12 + r * 22 + d / 2, py + 34); c.lineTo(px + 12 + r * 22 + d, py + 24); }
        c.stroke();
      } else if (r < 0.14) {
        c.fillStyle = r < 0.07 ? "#fff6e0" : "#ffc2d4";
        for (const [dx, dy] of [[0, -4], [4, 0], [0, 4], [-4, 0]]) { c.beginPath(); c.arc(px + 24 + dx!, py + 22 + dy!, 3.4, 0, 7); c.fill(); }
        c.fillStyle = "#ffc940"; c.beginPath(); c.arc(px + 24, py + 22, 2.6, 0, 7); c.fill();
      }
    }
    if (free(x, y, "blight") && r > 0.9) {
      // Veine de corruption
      const points = [[px + 6, py + 24]];
      for (let i = 1; i < 6; i++) points.push([points[i - 1]![0]! + 10 + hash(x + i, y) * 10, points[i - 1]![1]! + (hash(x, y + i) - 0.5) * 34]);
      for (const [width, color] of [[9, "rgba(224,91,208,.22)"], [2.5, "#ec7fe0"]] as const) {
        c.lineWidth = width; c.strokeStyle = color; c.beginPath();
        points.forEach(([a, b], i) => (i ? c.lineTo(a!, b!) : c.moveTo(a!, b!))); c.stroke();
      }
    } else if (free(x, y, "blight") && r < 0.2) {
      c.fillStyle = "rgba(35,26,46,.35)"; c.beginPath(); c.ellipse(px + 24, py + 26, 6 + r * 30, 4 + r * 14, 0, 0, 7); c.fill();
    }
    if (free(x, y, "road")) {
      c.fillStyle = "#d8c98a";
      const middleRow = w.terrain[y - 1]?.[x] === "road" && w.terrain[y + 1]?.[x] === "road" && w.terrain[y - 2]?.[x] !== "road";
      const middleCol = w.terrain[y]![x - 1] === "road" && w.terrain[y]![x + 1] === "road" && w.terrain[y]![x - 2] !== "road";
      if (r > 0.25 && middleRow) c.fillRect(px + 8, py + 21, 26, 5);
      else if (r > 0.25 && middleCol) c.fillRect(px + 21, py + 8, 5, 26);
      if (r < 0.2) { c.strokeStyle = "#35313f"; c.lineWidth = 3; c.beginPath(); c.moveTo(px + 6, py + 10); c.lineTo(px + 22, py + 22); c.lineTo(px + 18, py + 34); c.lineTo(px + 40, py + 42); c.stroke(); }
    }
    if (w.terrain[y]![x] === "acid" && r > 0.5) {
      c.strokeStyle = "#f0a5ea"; c.lineWidth = 3; c.beginPath(); c.arc(px + 24, py + 24, 4 + r * 7, 0.3, 5); c.stroke();
    }
  }
}
