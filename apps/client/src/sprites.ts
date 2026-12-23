import kelly from "./assets/kelly.webp?inline";
import kellyBoard from "./assets/kelly-plateau.webp?inline";

/** Dessins provisoires originaux. Pour les remplacer, il suffit de changer l'image associée à l'identifiant. */
const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 128 128" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

const eye = (x: number, y: number, iris: string, r = 6) =>
  `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.25}" fill="#fff" stroke="#1d1a2b" stroke-width="2.5"/><ellipse cx="${x + 1}" cy="${y + 1}" rx="${r * 0.62}" ry="${r * 0.9}" fill="${iris}"/><circle cx="${x + 2.4}" cy="${y - 2}" r="${r * 0.28}" fill="#fff"/>`;

const SVGS: Record<string, string> = {
  // Petit lamantin à la crête en forme de vague
  ondil: svg(`
    <g stroke="#17304d" stroke-width="4">
      <path d="M30 88C12 84 6 96 8 108c10 2 16-2 20-6 2 6 8 10 16 9 3-10-4-20-14-23z" fill="#2f86b8"/>
      <path d="M24 86c0-26 20-46 48-46 27 0 44 18 44 40 0 21-19 32-46 32-28 0-46-8-46-26z" fill="#4aa9d6"/>
    </g>
    <path d="M54 102c-2-14 10-24 30-24 18 0 29 7 29 14-6 11-22 17-42 17-7 0-15-2-17-7z" fill="#e4f6f4"/>
    <g stroke="#17304d" stroke-width="4">
      <path d="M50 46c-6-18 8-35 28-34 14 1 20 11 14 18-4-6-12-5-13 1-1 6 6 10 13 9-10 11-31 14-42 6z" fill="#c9f2ee"/>
      <path d="M50 88c-14 2-20 12-17 23 12 2 23-4 27-15z" fill="#2f86b8"/>
      <path d="M100 94c8 0 15 7 15 16-9 3-18-1-21-9z" fill="#2f86b8"/>
    </g>
    <path d="M78 82c0-7 8-10 15-10s15 3 15 10-7 10-15 10-15-3-15-10z" fill="#fff" stroke="#17304d" stroke-width="3"/>
    <circle cx="89" cy="79" r="1.8" fill="#17304d"/><circle cx="98" cy="79" r="1.8" fill="#17304d"/>
    <path d="M87 85c3 3 9 3 12 0" stroke="#17304d" stroke-width="2.5" fill="none"/>
    ${eye(76, 63, "#7a4bd1")}${eye(105, 63, "#7a4bd1")}
    <path d="M36 72c4-8 10-14 18-17" stroke="#a7e0f0" stroke-width="4" fill="none"/>`),
  // Boule de ronces à bourgeon
  epineux: svg(`
    <g stroke="#23202f" stroke-width="4">
      <path d="M44 96l-8 16h18l2-14zM84 96l8 16H74l-2-14z" fill="#7a5a3a"/>
      <path d="M64 28l9 9 14-6 1 15 16 2-6 13 13 9-13 9 5 14-16 0-3 14-14-7-6 8-7-8-14 7-3-14-16 0 5-14-13-9 13-9-6-13 16-2 1-15 14 6z" fill="#3f7d46"/>
      <circle cx="64" cy="68" r="29" fill="#66b04f"/>
      <path d="M50 32c-4-13 4-23 14-26 10 3 18 13 14 26-8 6-20 6-28 0z" fill="#d6447c"/>
    </g>
    <path d="M64 8c-5 8-5 18 0 26M56 16c-2 6 0 12 3 17" stroke="#ff9cc0" stroke-width="3" fill="none"/>
    <path d="M40 58c14 10 34 10 48 0M38 78c16 10 36 10 52 0" stroke="#3f7d46" stroke-width="4" fill="none"/>
    ${eye(53, 68, "#23202f")}${eye(76, 68, "#23202f")}
    <path d="M43 58l15 6M86 58l-15 6" stroke="#23202f" stroke-width="5"/>
    <path d="M54 84l5-4 5 4 5-4 5 4" stroke="#23202f" stroke-width="3" fill="none"/>`),
  // Escargot à la coquille en goutte
  gouttelin: svg(`
    <g stroke="#1f2b4d" stroke-width="4">
      <path d="M14 104c4-14 20-16 34-14l36-4c4-14 6-30 16-34 14-2 18 14 14 28-4 18-14 30-34 32H22c-6 0-9-3-8-8z" fill="#f0c9a4"/>
      <path d="M94 54l-6-20M108 54l8-18" fill="none"/><circle cx="87" cy="30" r="7" fill="#fff"/><circle cx="117" cy="33" r="7" fill="#fff"/>
      <path d="M50 12c4 20 34 34 34 58 0 20-15 32-34 32S16 90 16 70c0-24 30-38 34-58z" fill="#3f8fe0"/>
    </g>
    <path d="M50 88c-12 0-20-8-20-18 0-9 7-15 15-15s13 6 13 12-5 10-10 9" stroke="#bfe6ff" stroke-width="6" fill="none"/>
    <path d="M58 38c7 7 13 13 15 21" stroke="#fff" stroke-width="4" fill="none"/>
    <circle cx="86" cy="31" r="3" fill="#1f2b4d"/><circle cx="116" cy="34" r="3" fill="#1f2b4d"/>
    <path d="M97 74c4 4 9 4 12 0" stroke="#1f2b4d" stroke-width="3" fill="none"/><circle cx="96" cy="68" r="4" fill="#f58f8a"/>`),
  // Crapaud de pierre
  crapierre: svg(`
    <g stroke="#2a2530" stroke-width="4">
      <path d="M22 88C8 92 6 106 14 112h26l6-16zM106 88c14 4 16 18 8 24H88l-6-16z" fill="#8b7f77"/>
      <path d="M22 84l8-30 18-18 34-2 20 18 6 32-16 20H36z" fill="#a89c90"/>
      <path d="M30 54l18-18 34-2 20 18-14 6-12-8-14 9-18-6z" fill="#7d8c54"/>
      <path d="M34 50c-2-14 6-22 15-22s16 8 14 20zM66 48c-2-12 5-20 14-20s17 8 15 22z" fill="#a89c90"/>
    </g>
    <circle cx="49" cy="42" r="8" fill="#ffc940" stroke="#2a2530" stroke-width="3"/><circle cx="80" cy="42" r="8" fill="#ffc940" stroke="#2a2530" stroke-width="3"/>
    <path d="M43 42h12M74 42h12" stroke="#2a2530" stroke-width="4"/>
    <path d="M32 78c18 12 46 12 64 0" stroke="#2a2530" stroke-width="4" fill="none"/>
    <path d="M44 98l8-8 10 7M84 100l-7-9M94 64l8 8" stroke="#6d625c" stroke-width="3" fill="none"/>
    <path d="M44 84l4 6 4-4zM80 86l-3 6-5-4z" fill="#fff" stroke="#2a2530" stroke-width="2"/>`),
};

/** Vrais dessins : l'image de portrait, et une version aux traits épaissis pour le plateau. */
const DRAWINGS: Record<string, { portrait: string; board: string }> = { cendrel: { portrait: kelly, board: kellyBoard } };

export const SPRITE_IDS = [...Object.keys(DRAWINGS), ...Object.keys(SVGS)];
const svgUrl = (id: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SVGS[id] ?? SVGS.epineux!)}`;
export const spriteUrl = (id: string) => DRAWINGS[id]?.portrait ?? svgUrl(id);
export const boardSpriteUrl = (id: string) => DRAWINGS[id]?.board ?? svgUrl(id);
