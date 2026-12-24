import type { Building, Terrain, World } from "@mmo/game-core";

export const TILE = 48;
/** Bâtiments posés à plat : pas de toit qui dépasse. */
const FLAT = new Set(["exit", "basin"]);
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
  "pine-0": [84, 116, `<path d="M36 68h12l4 45H32z" fill="#5b4032" stroke="${INK}" stroke-width="3"/><path d="M42 3c16 0 24 11 23 21 12 3 17 15 11 26-1 16-16 26-34 26S9 66 8 50C2 39 7 27 19 24 18 14 26 3 42 3z" fill="#23573f" stroke="${INK}" stroke-width="3"/><path d="M40 10c-11 1-15 9-13 16-11 1-15 11-11 19 6-7 12-8 19-6-1-11 5-20 15-24-3-3-6-5-10-5z" fill="#3b8059"/><path d="M50 58c6-1 12-4 16-9" stroke="#3b8059" stroke-width="5" fill="none"/>`],
  "pine-1": [84, 116, `<path d="M37 92h10l4 21H33z" fill="#54392c" stroke="${INK}" stroke-width="3"/><path d="M42 3l19 30h-8l17 24H59l17 33H8l17-33H14l17-24h-8z" fill="#1f4d3b" stroke="${INK}" stroke-width="3"/><path d="M40 13L28 33h7L22 54h9L17 82h14l12-50z" fill="#347154"/><path d="M60 80l6-3M52 50l5-2" stroke="#d45fc4" stroke-width="4"/>`],
  "stump-0": [56, 48, `<path d="M8 42c2-8 3-16 2-24h34c0 9 1 17 5 24z" fill="#6d4d3a" stroke="${INK}" stroke-width="3"/><ellipse cx="27" cy="18" rx="17" ry="8" fill="#c79a6c" stroke="${INK}" stroke-width="3"/><path d="M20 18c2-3 12-3 14 0" stroke="#8a6244" stroke-width="2.5" fill="none"/><path d="M8 40c6-6 10 2 16-3s12 3 24 2" stroke="#4f8a4a" stroke-width="5" fill="none"/>`],
  "stump-1": [56, 48, `<path d="M16 44V28h9v16zM34 44V22h11v22z" fill="#efe0c8" stroke="${INK}" stroke-width="3"/><path d="M8 30c0-9 6-14 13-14s12 5 12 14z" fill="#b84fb0" stroke="${INK}" stroke-width="3"/><path d="M26 24C26 11 32 5 40 5s14 7 13 19z" fill="#d873ca" stroke="${INK}" stroke-width="3"/><circle cx="38" cy="14" r="3" fill="#ffe3fb"/><circle cx="46" cy="18" r="2.4" fill="#ffe3fb"/><circle cx="19" cy="23" r="2.4" fill="#ffe3fb"/>`],
  "rock-0": [54, 72, `<path d="M2 70V30l10-16 14-8 16 5 10 18v41z" fill="#4a4252" stroke="${INK}" stroke-width="3"/><path d="M12 14l14-8 16 5-6 14-18 5z" fill="#6b6276"/><path d="M36 25l16 4v41H40z" fill="#383140"/><path d="M12 42l9 8-3 12" stroke="${INK}" stroke-width="2.5" fill="none"/>`],
  "rock-1": [54, 72, `<path d="M2 70V24l13-12 12 6 12-10 13 20v42z" fill="#443c4c" stroke="${INK}" stroke-width="3"/><path d="M15 12l12 6 12-10 5 8-14 12-16-4z" fill="#62596c"/><path d="M34 70l3-26 7 8 5-12 3 30z" fill="#a05ac4" stroke="${INK}" stroke-width="2.5"/>`],
  "willow-0": [104, 122, `<path d="M46 74c2 14 0 30-6 45h26c-6-14-7-30-4-45z" fill="#6a5442" stroke="${INK}" stroke-width="3"/><path d="M52 4c20-2 34 10 36 24 12 10 14 34 6 60-4 6-8 2-8-4 0 10-6 16-12 10-2-6-2-12-2-18-2 8-10 12-14 4-4 8-14 8-16-2-4 8-12 8-14 0 0 10-10 14-13 4-6 6-12 2-12-6C0 54 4 36 18 28 20 14 32 5 52 4z" fill="#4d7f78" stroke="${INK}" stroke-width="3"/><path d="M46 12c-14 2-20 10-20 20-10 6-14 18-13 32 6-14 12-20 22-24 2-12 8-20 20-25z" fill="#79ab9c"/><path d="M46 46c-4 12-5 24-3 36M62 42c4 14 5 26 3 38M80 46c4 12 5 22 4 32" stroke="#79ab9c" stroke-width="4" fill="none"/>`],
  "willow-1": [104, 122, `<path d="M48 70c-2 16-4 34-12 49h32c-8-16-9-32-8-49z" fill="#5d4a3d" stroke="${INK}" stroke-width="3"/><path d="M54 6c24 0 40 16 40 36 6 14 4 32-4 46-6 4-8-2-8-8-2 10-10 12-14 2-2 10-14 12-16 0-4 10-14 8-16-2-4 8-14 8-16-4-8 6-14 0-14-10C4 26 26 6 54 6z" fill="#456f74" stroke="${INK}" stroke-width="3"/><path d="M50 13C32 14 18 26 14 46c10-12 20-16 32-17 0-6 2-11 8-16z" fill="#6f9fa0"/><path d="M34 44c-4 10-6 20-5 30M52 42c0 12 0 24 1 34M72 42c4 10 6 20 6 32" stroke="#6f9fa0" stroke-width="4" fill="none"/><path d="M84 40l5 9" stroke="#d45fc4" stroke-width="4"/>`],
  "reed-0": [54, 78, `<path d="M12 76C10 54 8 40 3 28M20 76c0-26 0-42 3-58M28 76c1-24 4-40 9-52M36 76c2-20 6-32 14-42M16 76C15 60 14 52 12 44" stroke="${INK}" stroke-width="8" fill="none"/><path d="M12 76C10 54 8 40 3 28M20 76c0-26 0-42 3-58M28 76c1-24 4-40 9-52M36 76c2-20 6-32 14-42M16 76C15 60 14 52 12 44" stroke="#7fa65a" stroke-width="4" fill="none"/><path d="M23 6v18M37 14l-2 16" stroke="${INK}" stroke-width="11"/><path d="M23 7v16M37 15l-2 14" stroke="#8a5a34" stroke-width="6"/>`],
  "reed-1": [54, 78, `<path d="M10 76c0-18-2-30-7-38M18 76c-1-24-2-40-5-54M26 76c0-22 1-36 3-48M34 76c1-26 3-42 8-56M42 76c1-16 4-26 9-32" stroke="${INK}" stroke-width="8" fill="none"/><path d="M10 76c0-18-2-30-7-38M18 76c-1-24-2-40-5-54M26 76c0-22 1-36 3-48M34 76c1-26 3-42 8-56M42 76c1-16 4-26 9-32" stroke="#96b86a" stroke-width="4" fill="none"/><path d="M13 12l1 18M42 8l-3 18" stroke="${INK}" stroke-width="11"/><path d="M13 13l1 16M42 9l-3 16" stroke="#7a4d2c" stroke-width="6"/>`],
  "cliff-0": [62, 82, `<path d="M3 80V44l9-20 16-10 18 6 12 20v40z" fill="#8b8794" stroke="${INK}" stroke-width="3"/><path d="M12 24l16-10 18 6-8 14-18 4z" fill="#c3bfca"/><path d="M38 34l8-14 12 20v40H42z" fill="#6a6675"/><path d="M14 46l9 9-4 14M44 48l5 12" stroke="${INK}" stroke-width="2.5" fill="none"/>`],
  "cliff-1": [62, 82, `<path d="M3 80V36l13-14 14 6 14-14 14 22v44z" fill="#827e8c" stroke="${INK}" stroke-width="3"/><path d="M16 22l14 6 14-14 5 9-17 15-18-6z" fill="#bcb8c4"/><path d="M36 80l4-30 10-8 8 14v24z" fill="#666271"/><path d="M12 48l8 10-2 12" stroke="${INK}" stroke-width="2.5" fill="none"/>`],
  "cliff-2": [62, 82, `<path d="M3 80V40l11-18 17-8 17 8 10 20v38z" fill="#7d7987" stroke="${INK}" stroke-width="3"/><path d="M14 22l17-8 17 8-10 14-16 2z" fill="#b5b1be"/><path d="M12 60l12-10 14 8 12-8" stroke="#c9785a" stroke-width="6" fill="none"/><path d="M12 60l12-10 14 8 12-8" stroke="#f0b090" stroke-width="2" fill="none"/>`],
  "snowpine-0": [84, 116, `<path d="M37 92h10l4 21H33z" fill="#54392c" stroke="${INK}" stroke-width="3"/><path d="M42 3l19 30h-8l17 24H59l17 33H8l17-33H14l17-24h-8z" fill="#2f5a5e" stroke="${INK}" stroke-width="3"/><path d="M42 5L25 32h7l5-6 6 7 6-6 5 6h6zM31 34L16 56h9l6-7 9 8 9-8 6 7h9L53 34zM25 58L10 88h9l8-9 10 9 9-9 10 9h12L59 58z" fill="#eaf4ff"/>`],
  "snowpine-1": [84, 116, `<path d="M38 94h9l3 19H34z" fill="#4c342a" stroke="${INK}" stroke-width="3"/><path d="M43 12l16 26h-7l16 24H57l16 30H12l16-30H18l16-24h-7z" fill="#3a666a" stroke="${INK}" stroke-width="3"/><path d="M43 14L29 37h6l6-5 7 6h10zM34 40L20 61h9l8-7 8 7 9-6 4 6h8L52 40z" fill="#f4faff"/><path d="M28 64L14 90h12l8-8 9 8 9-7 6 7h13L57 64z" fill="#dcebfa"/>`],
  "basalt-0": [58, 92, `<path d="M3 90V46l12-7 12 7v44zM15 90V24l13-8 13 8v66zM35 90V52l10-7 10 7v38z" fill="#4a4048" stroke="${INK}" stroke-width="3"/><path d="M15 24l13-8 13 8-13 8zM3 46l12-7 12 7-6 5H9zM35 52l10-7 10 7-10 6z" fill="#7a6c76"/><path d="M28 34v54M45 60v28" stroke="${INK}" stroke-width="2.5"/>`],
  "basalt-1": [58, 92, `<path d="M3 90V60l11-7 12 7v30zM32 90V34l12-8 11 8v56zM18 90V44l11-7 11 7v46z" fill="#433a42" stroke="${INK}" stroke-width="3"/><path d="M32 34l12-8 11 8-11 7zM3 60l11-7 12 7-12 6zM18 44l11-7 8 5-8 8z" fill="#71636d"/><path d="M10 86l6-14 5 8 8-18" stroke="#ff8a3c" stroke-width="4" fill="none"/><path d="M10 86l6-14 5 8 8-18" stroke="#ffe08a" stroke-width="1.5" fill="none"/>`],
  "charred-0": [64, 84, `<path d="M26 82c3-16 2-24-1-33-6-3-11-9-13-19 5 6 9 9 14 10-2-11-1-20 3-32 2 12 3 19 4 27 5-3 9-8 11-16 2 11-2 20-9 26-2 9-2 20 4 37z" fill="#2f262c" stroke="${INK}" stroke-width="3"/><path d="M31 72c-1-8-1-16 1-25M29 46l-7-6" stroke="#ff8a3c" stroke-width="2.5" fill="none"/>`],
  "charred-1": [64, 84, `<path d="M24 82c4-12 4-22 2-30L10 38c8 1 13 3 17 6l2-22-8-12c7 3 11 7 12 12l10-14c0 12-4 19-9 25l-1 13 16-8c-4 9-9 13-15 16-1 10 1 19 5 28z" fill="#372d33" stroke="${INK}" stroke-width="3"/><path d="M30 78c1-8 1-14 0-22" stroke="#ff8a3c" stroke-width="2.5" fill="none"/>`],
  "wall": [48, 88, `<path d="M0 2h48v84H0z" fill="#c9a877" stroke="${INK}" stroke-width="3"/><path d="M0 2h48v34H0z" fill="#7a5a48"/><path d="M0 36h48" stroke="${INK}" stroke-width="3"/><path d="M0 74h48v12H0z" fill="#8a6244"/><path d="M0 74h48" stroke="${INK}" stroke-width="2.5"/>`],
  "plateWall": [48, 88, `<path d="M0 2h48v84H0z" fill="#6b7a8a" stroke="${INK}" stroke-width="3"/><path d="M0 2h48v34H0z" fill="#3a4653"/><path d="M0 36h48" stroke="${INK}" stroke-width="3"/><path d="M0 60h48" stroke="#4d5a68" stroke-width="3"/><circle cx="8" cy="46" r="2.5" fill="#2c3642"/><circle cx="40" cy="46" r="2.5" fill="#2c3642"/><circle cx="8" cy="76" r="2.5" fill="#2c3642"/><circle cx="40" cy="76" r="2.5" fill="#2c3642"/>`],
  "wall-low": [48, 48, `<path d="M0 2h48v45H0z" fill="#7a5a48" stroke="${INK}" stroke-width="3"/>`],
  "plateWall-low": [48, 48, `<path d="M0 2h48v45H0z" fill="#3a4653" stroke="${INK}" stroke-width="3"/>`],
  "gate-wall": [48, 88, `<path d="M0 14h48v70H0z" fill="#8a6244" stroke="${INK}" stroke-width="3"/><path d="M16 14v70M32 14v70" stroke="${INK}" stroke-width="2.5"/><path d="M0 28h48v9H0zM0 62h48v9H0z" fill="#5b4032" stroke="${INK}" stroke-width="2.5"/>`],
  "gate-plate": [48, 88, `<path d="M0 10h48v75H0z" fill="#4d5a68" stroke="${INK}" stroke-width="3"/><path d="M0 40h48v16H0z" fill="#d9a441"/><path d="M4 56l12-16M20 56l12-16M36 56l12-16" stroke="${INK}" stroke-width="6"/><circle cx="24" cy="24" r="6" fill="#ff5a5f" stroke="${INK}" stroke-width="2.5"/>`],
  "shelf": [48, 80, `<path d="M3 4h42v74H3z" fill="#7a5233" stroke="${INK}" stroke-width="3"/><path d="M8 10h32v18H8zM8 33h32v18H8zM8 56h32v17H8z" fill="#4a3022"/><path d="M11 28V16h6v12zM20 28V13h6v15zM30 51V38h7v13zM11 51V41h12v10z" fill="#d9a441"/><path d="M18 73c0-10 14-10 14 0zM27 28l4-13 5 1-3 12z" fill="#6fa0c0"/>`],
  "table": [48, 56, `<path d="M6 30v22M42 30v22" stroke="${INK}" stroke-width="8"/><path d="M6 30v20M42 30v20" stroke="#7a5233" stroke-width="4"/><path d="M0 16h48v16H0z" fill="#b08a5c" stroke="${INK}" stroke-width="3"/><circle cx="16" cy="18" r="6" fill="#efe0c8" stroke="${INK}" stroke-width="2.5"/><path d="M30 20v-9h7v9z" fill="#4fa38c" stroke="${INK}" stroke-width="2.5"/>`],
  "bed": [54, 58, `<ellipse cx="27" cy="38" rx="25" ry="17" fill="#8a6244" stroke="${INK}" stroke-width="3"/><ellipse cx="27" cy="33" rx="20" ry="12" fill="#efe0c8" stroke="${INK}" stroke-width="2.5"/><path d="M8 34c8 9 30 9 38 0-2 10-10 13-19 13S10 44 8 34z" fill="#c9677a" stroke="${INK}" stroke-width="2.5"/>`],
  "jar": [44, 62, `<path d="M22 22C16 10 20 4 24 2c4 6 3 12 0 18M22 24C12 18 8 12 8 7c8 1 12 7 15 15M23 24c10-6 14-11 15-17-9 1-13 8-15 15" fill="#6fba4e" stroke="${INK}" stroke-width="2.5"/><path d="M8 26h28l-4 32H12z" fill="#c4734a" stroke="${INK}" stroke-width="3"/><path d="M6 24h32v8H6z" fill="#dc8d5e" stroke="${INK}" stroke-width="3"/>`],
  "debris": [52, 44, `<path d="M4 38l10-22 12 10 14-16 8 28z" fill="#6d5644" stroke="${INK}" stroke-width="3"/><path d="M10 34l28-20M16 38l30-10" stroke="${INK}" stroke-width="7"/><path d="M10 34l28-20M16 38l30-10" stroke="#a87b4f" stroke-width="3.5"/>`],
  "pillar": [48, 104, `<path d="M4 88h40v14H4z" fill="#cfc6b4" stroke="${INK}" stroke-width="3"/><path d="M11 18h26v71H11z" fill="#e9e2d0" stroke="${INK}" stroke-width="3"/><path d="M19 22v64M29 22v64" stroke="#cfc6b4" stroke-width="4"/><path d="M4 4h40v15H4z" fill="#fff9ea" stroke="${INK}" stroke-width="3"/>`],
  "eggs": [50, 70, `<path d="M2 24h46v44H2z" fill="#4d5a68" stroke="${INK}" stroke-width="3"/><path d="M6 46h38" stroke="${INK}" stroke-width="3"/><g fill="#f4ead2" stroke="${INK}" stroke-width="2.5"><ellipse cx="13" cy="36" rx="6" ry="8"/><ellipse cx="26" cy="36" rx="6" ry="8"/><ellipse cx="39" cy="36" rx="6" ry="8"/><ellipse cx="13" cy="58" rx="6" ry="8"/><ellipse cx="26" cy="58" rx="6" ry="8"/><ellipse cx="39" cy="58" rx="6" ry="8"/></g><path d="M2 24l6-10h34l6 10z" fill="#ff9a4a" stroke="${INK}" stroke-width="3"/><path d="M24 34l4 4M37 56l4 4M11 54l3 5" stroke="#c98a45" stroke-width="2.5"/>`],
  "tank": [50, 96, `<path d="M4 78h42v16H4z" fill="#3a4653" stroke="${INK}" stroke-width="3"/><path d="M8 18h34v61H8z" fill="#8fe0d6" fill-opacity=".85" stroke="${INK}" stroke-width="3"/><path d="M5 6h40v13H5z" fill="#3a4653" stroke="${INK}" stroke-width="3"/><ellipse cx="25" cy="52" rx="11" ry="15" fill="#f4ead2" stroke="${INK}" stroke-width="2.5"/><path d="M22 44l5 7-4 6" stroke="#c98a45" stroke-width="2.5" fill="none"/><path d="M14 24v44" stroke="#fff" stroke-width="4"/><circle cx="35" cy="28" r="3" fill="#fff"/><circle cx="32" cy="70" r="2.5" fill="#fff"/>`],
  "rubble": [56, 44, `<path d="M4 40l6-16 13-8 11 6 10-4 9 13-1 9z" fill="#8a8494" stroke="${INK}" stroke-width="3"/><path d="M23 16l-5 13 8 11M34 22l4 9" stroke="${INK}" stroke-width="2" fill="none"/><path d="M10 24l13-8 11 6-14 6z" fill="#b3adbd"/>`],
} satisfies Record<string, [number, number, string]>).map(([id, [w, h, body]]) => [id, { w, h, src: url(w, h, body) }]));

/** Bâtiments : l'emprise au sol, plus un toit qui dépasse vers le haut. */
export const ROOF = 62;
export function buildingArt(b: Building): { w: number; h: number; src: string } {
  const w = b.w * TILE, base = b.h * TILE, h = base + (FLAT.has(b.kind) ? 0 : ROOF), m = w / 2;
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
    // Porte du donjon : un sas de métal enfoncé dans les ruines.
    dungeon: () => `<path d="M6 ${h - 6}V52L30 20h${w - 60}l24 32v${h - 58}z" fill="#5b6876" ${line}/><path d="M30 20h${w - 60}l14 18H16z" fill="#8a98a6" ${line}/><path d="M${m - 40} ${h - 4}V${h - 70}a40 40 0 0 1 80 0v66z" fill="#2c3642" ${line}/><path d="M${m} ${h - 108}v104" ${line}/>
      <path d="M${m - 34} ${h - 40}h68v14h-68z" fill="#d9a441" ${line}/><ellipse cx="${m}" cy="58" rx="11" ry="15" fill="#f4ead2" ${line}/><path d="M${m - 3} 48l6 9-5 8" stroke="#c98a45" stroke-width="3.5" fill="none"/><path d="M14 ${h - 12}c12-14 20 2 30-8M${w - 14} ${h - 10}c-12-14-22 0-32-9" stroke="#6fa04c" stroke-width="6" fill="none"/>`,
    exit: () => `<path d="M3 3h${w - 6}v${h - 6}H3z" fill="#2a1f36" ${line}/><path d="M10 ${h - 8}h${w - 20}M18 ${h - 20}h${w - 36}M26 ${h - 32}h${w - 52}" stroke="#ffe9a8" stroke-width="7"/>`,
    // Bassin d'eau claire du centre de soin.
    basin: () => `<path d="M4 6h${w - 8}q4 ${h / 2} -8 ${h - 10}H12Q0 ${h / 2} 4 6z" fill="#e9e2d0" ${line}/><path d="M14 13h${w - 28}q2 ${h / 2 - 6} -8 ${h - 24}H22Q12 ${h / 2} 14 13z" fill="#7fe0e8" ${line}/><path d="M28 22q14-7 28 0t28 0M${w - 80} 30q12-6 24 0t22 0" stroke="#fff" stroke-width="4" fill="none"/>`,
    altar: () => `<path d="M10 ${h - 40}h${w - 20}v36H10z" fill="#e9e2d0" ${line}/><path d="M2 ${h - 54}h${w - 4}v16H2z" fill="#fff9ea" ${line}/><path d="M${m - 34} ${h - 38}h68l-8 26h-52z" fill="#9a4a5c" ${line}/><path d="M${m - 16} ${h - 54}l5-14h22l5 14z" fill="#d9a441" ${line}/><path d="M${m} ${h - 104}c14 16 12 28 0 37-12-9-14-21 0-37z" fill="#ff8a3c" ${line}/><path d="M${m} ${h - 88}c6 7 5 13 0 18-5-5-6-11 0-18z" fill="#ffe08a"/><path d="M26 ${h - 54}v-20M${w - 26} ${h - 54}v-20" stroke="${INK}" stroke-width="10"/><path d="M26 ${h - 55}v-18M${w - 26} ${h - 55}v-18" stroke="#fff6dc" stroke-width="5"/>`,
    nest: () => `<ellipse cx="${m}" cy="${h - 22}" rx="${m - 6}" ry="19" fill="#ff9a4a" fill-opacity=".35"/><ellipse cx="${m}" cy="${h - 24}" rx="${m - 12}" ry="17" fill="#8a6244" ${line}/><path d="M16 ${h - 26}l22 10M${w - 16} ${h - 26}l-22 10M${m - 12} ${h - 10}l20-6" stroke="#c98a45" stroke-width="5"/><g fill="#f4ead2" ${line}><ellipse cx="${m - 17}" cy="${h - 38}" rx="13" ry="17"/><ellipse cx="${m + 17}" cy="${h - 38}" rx="13" ry="17"/><ellipse cx="${m}" cy="${h - 44}" rx="14" ry="19"/></g><path d="M${m - 4} ${h - 82}q-6-8 0-14t0-12M${m + 18} ${h - 74}q-6-8 0-14M${m - 24} ${h - 74}q-6-8 0-14" stroke="#ffd9a0" stroke-width="4.5" fill="none"/>`,
    hearth: () => `<path d="M8 ${h - 4}V30h${w - 16}v${h - 34}z" fill="#8a8494" ${line}/><path d="M2 18h${w - 4}v16H2z" fill="#b3adbd" ${line}/><path d="M22 ${h - 4}V${h - 40}a${m - 22} 26 0 0 1 ${w - 44} 0v36z" fill="#1c1426" ${line}/><path d="M${m} ${h - 46}c14 14 14 28 8 38h-16c-6-10-6-24 8-38z" fill="#ff8a3c"/><path d="M${m} ${h - 28}c6 7 5 14 2 20h-5c-3-6-3-13 3-20z" fill="#ffe08a"/>`,
    // Statue de la déesse : une silhouette voilée, sans visage, une flamme entre les mains.
    statue: () => `<path d="M14 ${h - 18}h${w - 28}v15H14zM30 ${h - 34}h${w - 60}v16H30z" fill="#8a8494" ${line}/><path d="M${m - 32} ${h - 34}c4-24 8-36 14-46-6-14 2-30 18-30s24 16 18 30c6 10 10 22 14 46z" fill="#e6dfe8" ${line}/>
      <path d="M${m - 11} ${h - 88}c0-10 4-15 11-15s11 5 11 15c-2 8-6 12-11 12s-9-4-11-12z" fill="#b9aec0" ${line}/><path d="M${m - 20} ${h - 38}c2-14 4-22 8-30M${m + 20} ${h - 38}c-2-14-4-22-8-30" stroke="#b9aec0" stroke-width="5" fill="none"/>
      <path d="M${m - 16} ${h - 60}q16 12 32 0" stroke="${INK}" stroke-width="4" fill="none"/><path d="M${m} ${h - 78}c9 9 9 18 0 24-9-6-9-15 0-24z" fill="#ff8a3c" stroke="${INK}" stroke-width="3"/><path d="M${m} ${h - 70}c4 5 4 9 0 13-4-4-4-8 0-13z" fill="#ffe08a"/>`,
    // Table de sertissage : établi de pierre, loupe et gemmes.
    bench: () => `<path d="M10 ${h - 26}h${w - 20}v23H10z" fill="#6f5a4a" ${line}/><path d="M4 ${h - 44}h${w - 8}v18H4z" fill="#b08a5c" ${line}/><path d="M22 ${h - 46}l8-14h12l8 14z" fill="#8f6cf0" ${line}/><path d="M60 ${h - 46}v-26" ${line}/><circle cx="60" cy="${h - 82}" r="13" fill="#bfeaf5" ${line}/><path d="M72 ${h - 46}l4-9h8l4 9z" fill="#f0567a" stroke="${INK}" stroke-width="3"/><path d="M20 ${h - 15}h${w - 40}" stroke="#d9a441" stroke-width="4"/>`,
    // Capsule des humains : une bulle de verre qui relie les centres de soin.
    capsule: () => `<path d="M8 ${h - 12}h${w - 16}l5 10H3z" fill="#8a8494" ${line}/><path d="M18 ${h - 12}V48a30 34 0 0 1 ${w - 36} 0v${h - 60}z" fill="#8fe0e6" fill-opacity=".85" ${line}/><path d="M${m - 14} ${h - 12}V56a14 18 0 0 1 28 0v${h - 68}z" fill="#2c4a66" ${line}/>
      <path d="M18 ${h - 40}h${w - 36}v9H18z" fill="#d9a441" ${line}/><path d="M${m - 12} 6h24l-5 8h-14z" fill="#d9a441" ${line}/><path d="M26 58c0-12 4-20 11-25" stroke="#fff" stroke-width="5" fill="none"/><path d="M${m} 50c6 7 6 15 0 22-6-7-6-15 0-22z" fill="#ffd35c"/>`,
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

const COLORS: Record<"grass" | "path" | "blight" | "road" | "acid" | "forest" | "cave" | "shore" | "sand" | "water" | "fog" | "scree" | "snow" | "ash" | "lava" | "plank" | "tile" | "rug" | "plate" | "dark", [number[], number[]]> = {
  grass: [[118, 176, 88], [146, 200, 104]], path: [[205, 172, 122], [222, 193, 145]],
  blight: [[82, 66, 88], [110, 87, 104]], road: [[72, 70, 82], [88, 86, 98]], acid: [[118, 42, 132], [172, 66, 172]],
  forest: [[52, 88, 68], [74, 116, 80]], cave: [[66, 59, 78], [86, 78, 98]],
  shore: [[84, 128, 104], [116, 158, 122]], sand: [[190, 172, 134], [214, 197, 158]], water: [[48, 82, 104], [66, 104, 124]], fog: [[126, 118, 148], [176, 168, 194]],
  scree: [[134, 126, 122], [160, 151, 142]], snow: [[214, 226, 240], [240, 246, 252]],
  ash: [[88, 74, 78], [112, 96, 96]], lava: [[232, 82, 34], [255, 158, 58]],
  plank: [[166, 122, 82], [180, 136, 94]], tile: [[196, 188, 176], [212, 205, 194]], rug: [[158, 62, 78], [172, 74, 88]], plate: [[80, 94, 108], [92, 106, 120]], dark: [[36, 26, 48], [40, 30, 52]],
};
const ground = (t: Terrain | undefined): keyof typeof COLORS =>
  t === "tree" ? "grass" : t === "pine" || t === "stump" ? "forest" : t === "rock" ? "cave" : t === "willow" || t === "reed" ? "shore" : t === "wall" || t === "plateWall" ? "dark" : t === "shelf" || t === "table" || t === "bed" || t === "jar" || t === "debris" ? "plank" : t === "pillar" ? "tile" : t === "eggs" || t === "tank" ? "plate" : t === "basalt" || t === "charred" ? "ash" : t === "cliff" || t === "fir" ? "scree" : t === "snowPine" ? "snow" : t === "scree" || t === "snow" || t === "ash" || t === "lava" || t === "plank" || t === "tile" || t === "rug" || t === "plate" || t === "shore" || t === "sand" || t === "water" || t === "fog" || t === "forest" || t === "cave" || t === "path" || t === "grass" || t === "road" || t === "acid" ? t : "blight";

/** Sols d'intérieur : des limites droites, comme de vrais murs. */
const STRAIGHT = new Set(["plank", "tile", "rug", "plate", "dark"]);
/** Peint un morceau du sol, coin (`x0`, `y0`), côté `size` tuiles. Les limites entre terrains sont irrégulières pour ne pas voir la grille. */
export function paintGround(c: CanvasRenderingContext2D, w: World, x0: number, y0: number, size: number) {
  const B = 8;
  const border = w.terrain.slice(y0, y0 + size + 1).map((row, j) => row.slice(x0, x0 + size + 1).map((t, i) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => {
    const near = w.terrain[y0 + j + dy]?.[x0 + i + dx];
    return near !== undefined && ground(near) !== ground(t) && !STRAIGHT.has(ground(t));
  }))));
  c.translate(-x0 * TILE, -y0 * TILE);
  // Une bande de plus à droite et en bas : aucun filet visible entre deux morceaux.
  for (let py = y0 * TILE; py < Math.min(w.height, y0 + size) * TILE + B; py += B) {
    for (let px = x0 * TILE; px < Math.min(w.width, x0 + size) * TILE + B; px += B) {
      // Loin d'une limite, inutile de calculer l'irrégularité.
      const edge = border[Math.floor(py / TILE) - y0]?.[Math.floor(px / TILE) - x0];
      const jx = edge ? (noise(px / 26, py / 26) - 0.5) * 26 : 0, jy = edge ? (noise(px / 26 + 40, py / 26 + 9) - 0.5) * 26 : 0;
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
  // Les détails des tuiles voisines débordent sur ce morceau.
  const [left, top] = [Math.max(0, x0 - 3), Math.max(0, y0 - 2)];
  for (let y = top; y < Math.min(w.height, y0 + size + 2); y++) for (let x = left; x < Math.min(w.width, x0 + size + 2); x++) {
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
    if (free(x, y, "forest")) {
      if (r > 0.6) {
        c.strokeStyle = "#7fb06a"; c.lineWidth = 3; c.beginPath();
        for (const d of [-7, 0, 7]) { c.moveTo(px + 14 + r * 20 + d / 2, py + 36); c.quadraticCurveTo(px + 14 + r * 20 + d, py + 28, px + 14 + r * 20 + d * 1.8, py + 25); }
        c.stroke();
      } else if (r < 0.06) {
        c.fillStyle = "#e9d9c0"; c.fillRect(px + 21, py + 24, 6, 9);
        c.fillStyle = r < 0.03 ? "#d45fc4" : "#e8b04a"; c.beginPath(); c.ellipse(px + 24, py + 25, 9, 7, 0, Math.PI, 0); c.fill();
      }
    }
    if (free(x, y, "shore")) {
      if (r > 0.6) {
        c.strokeStyle = "#a9d09a"; c.lineWidth = 3; c.beginPath();
        for (const d of [-7, 0, 7]) { c.moveTo(px + 14 + r * 20 + d / 2, py + 36); c.lineTo(px + 14 + r * 20 + d * 1.5, py + 22); }
        c.stroke();
      } else if (r < 0.08) {
        c.fillStyle = "#cfe3ff";
        for (const [dx, dy] of [[0, -4], [4, 0], [0, 4], [-4, 0]]) { c.beginPath(); c.arc(px + 24 + dx!, py + 22 + dy!, 3, 0, 7); c.fill(); }
        c.fillStyle = "#6a7fd0"; c.beginPath(); c.arc(px + 24, py + 22, 2.6, 0, 7); c.fill();
      }
    }
    if (free(x, y, "scree")) {
      if (r > 0.72) { c.fillStyle = r > 0.88 ? "#8f8781" : "#c4bab0"; c.beginPath(); c.ellipse(px + 10 + r * 24, py + 28, 4 + (r - 0.7) * 20, 4, 0.2, 0, 7); c.fill(); }
      else if (r < 0.07) { c.fillStyle = "#fff8ea"; for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(px + 24 + Math.cos(i * 1.05) * 6, py + 24 + Math.sin(i * 1.05) * 6, 4, 2.4, i * 1.05, 0, 7); c.fill(); } c.fillStyle = "#e8c04a"; c.beginPath(); c.arc(px + 24, py + 24, 3, 0, 7); c.fill(); }
      else if (r < 0.16) { c.strokeStyle = "#7d9a68"; c.lineWidth = 3; c.beginPath(); for (const d of [-5, 0, 5]) { c.moveTo(px + 24 + d / 2, py + 36); c.lineTo(px + 24 + d * 1.4, py + 26); } c.stroke(); }
    }
    if (free(x, y, "snow") && r > 0.75) {
      c.strokeStyle = "rgba(150,178,214,.7)"; c.lineWidth = 3; c.beginPath(); c.moveTo(px + 8, py + 30); c.quadraticCurveTo(px + 20 + r * 6, py + 22, px + 38, py + 29); c.stroke();
    }
    // Lames, dalles et plaques : des lignes nettes sous les meubles aussi.
    const kind = ground(w.terrain[y]![x]);
    if (kind === "plank" || kind === "tile" || kind === "plate") {
      c.strokeStyle = kind === "plank" ? "rgba(90,58,34,.45)" : kind === "tile" ? "rgba(120,108,96,.4)" : "rgba(20,26,34,.45)"; c.lineWidth = 2; c.beginPath();
      if (kind === "plank") { for (const d of [0, 16, 32]) { c.moveTo(px, py + d); c.lineTo(px + TILE, py + d); } c.moveTo(px + 10 + r * 28, py); c.lineTo(px + 10 + r * 28, py + 16); c.moveTo(px + 38 - r * 28, py + 16); c.lineTo(px + 38 - r * 28, py + 32); }
      else c.rect(px, py, TILE, TILE);
      c.stroke();
      if (kind === "plate" && r > 0.93) { c.fillStyle = "rgba(111,160,76,.8)"; c.beginPath(); c.ellipse(px + 22, py + 30, 14, 6, 0.3, 0, 7); c.fill(); }
      if (kind === "plate" && r < 0.05) { c.fillStyle = "#efe6d2"; c.beginPath(); c.moveTo(px + 14, py + 32); c.lineTo(px + 20, py + 20); c.lineTo(px + 27, py + 30); c.lineTo(px + 34, py + 24); c.lineTo(px + 38, py + 34); c.closePath(); c.fill(); }
    }
    if (free(x, y, "ash")) {
      if (r > 0.86) { c.fillStyle = "rgba(255,150,70,.75)"; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(px + 10 + hash(x + i, y) * 28, py + 10 + hash(x, y + i) * 28, 2.4, 0, 7); c.fill(); } }
      else if (r > 0.62) { c.fillStyle = "#6a585c"; c.beginPath(); c.ellipse(px + 24, py + 26, 5 + r * 8, 4, 0.2, 0, 7); c.fill(); }
      else if (r < 0.06) { c.lineCap = "round"; for (const [width, color] of [[7, "rgba(255,120,50,.35)"], [2.5, "#ffb060"]] as const) { c.lineWidth = width; c.strokeStyle = color; c.beginPath(); c.moveTo(px + 4, py + 30); c.lineTo(px + 18, py + 20); c.lineTo(px + 28, py + 30); c.lineTo(px + 44, py + 16); c.stroke(); } }
    }
    if (w.terrain[y]![x] === "lava") {
      if (r > 0.6) { c.fillStyle = "rgba(96,40,34,.7)"; c.beginPath(); c.ellipse(px + 24, py + 24, 7 + r * 9, 5 + r * 4, r * 3, 0, 7); c.fill(); }
      else if (r < 0.4) { c.strokeStyle = "#ffe08a"; c.lineWidth = 3.5; c.beginPath(); c.moveTo(px + 8, py + 26); c.quadraticCurveTo(px + 20, py + 16 + r * 20, px + 38, py + 25); c.stroke(); }
    }
    if (free(x, y, "sand") && r > 0.7) {
      c.fillStyle = r > 0.9 ? "#8f9aa0" : "#a8946a"; c.beginPath(); c.ellipse(px + 10 + r * 26, py + 28, 3 + (r - 0.7) * 16, 3, 0, 0, 7); c.fill();
    }
    // Une eau trouble : quelques rides, et la corruption qui affleure.
    if (w.terrain[y]![x] === "water") {
      if (r > 0.62) { c.strokeStyle = "rgba(170,205,214,.55)"; c.lineWidth = 3; c.beginPath(); c.moveTo(px + 6, py + 26); c.quadraticCurveTo(px + 15, py + 19, px + 24, py + 26); c.quadraticCurveTo(px + 33, py + 33, px + 42, py + 26); c.stroke(); }
      else if (r < 0.1) { c.fillStyle = "rgba(196,92,190,.38)"; c.beginPath(); c.ellipse(px + 24, py + 24, 14 + r * 90, 7 + r * 40, 0.3, 0, 7); c.fill(); }
    }
    if (w.terrain[y]![x] === "fog" && r > 0.55) {
      c.fillStyle = `rgba(226,220,240,${0.08 + (r - 0.55) * 0.3})`; c.beginPath(); c.ellipse(px + 24, py + 24, 50 + r * 40, 20 + r * 18, 0, 0, 7); c.fill();
    }
    if (free(x, y, "cave") && r > 0.8) {
      c.fillStyle = r > 0.93 ? "#c06ad8" : "#3d3648"; c.beginPath(); c.moveTo(px + 14, py + 34); c.lineTo(px + 20, py + 34 - r * 16); c.lineTo(px + 27, py + 34); c.closePath(); c.fill();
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
  paintTracks(c, w);
}

/** Traces du voleur : trois doigts, un pas à gauche, un pas à droite. */
function paintTracks(c: CanvasRenderingContext2D, w: World) {
  let foot = 1, left = 0;
  for (let i = 1; i < w.tracks.length; i++) {
    const a = w.tracks[i - 1]!, b = w.tracks[i]!, length = Math.hypot(b.x - a.x, b.y - a.y), angle = Math.atan2(b.y - a.y, b.x - a.x);
    for (let d = left; d < length; d += 0.85) {
      c.save();
      c.translate((a.x + ((b.x - a.x) * d) / length) * TILE, (a.y + ((b.y - a.y) * d) / length) * TILE);
      c.rotate(angle);
      c.translate(0, foot * 11);
      for (const [color, width] of [["rgba(232,240,214,.5)", 8], ["#33303f", 4.5]] as const) {
        c.strokeStyle = color; c.lineWidth = width; c.beginPath();
        for (const [x, y] of [[13, 0], [10, -9], [10, 9], [-8, 0]] as const) { c.moveTo(0, 0); c.lineTo(x, y); }
        c.stroke();
      }
      c.restore();
      foot = -foot;
      left = d + 0.85 - length;
    }
  }
}
