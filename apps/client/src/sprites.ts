/** Dessins provisoires originaux. Pour les remplacer, il suffit de changer l'image associée à l'identifiant. */
const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 128 128" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

const eye = (x: number, y: number, iris: string, r = 6) =>
  `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.25}" fill="#fff" stroke="#1d1a2b" stroke-width="2.5"/><ellipse cx="${x + 1}" cy="${y + 1}" rx="${r * 0.62}" ry="${r * 0.9}" fill="${iris}"/><circle cx="${x + 2.4}" cy="${y - 2}" r="${r * 0.28}" fill="#fff"/>`;

export const SPRITES: Record<string, string> = {
  // Chevreau de charbon à la toison de braise
  cendrel: svg(`
    <g stroke="#1d1a2b" stroke-width="4">
      <path d="M38 88v22h11V92zM52 92v22h11V94zM78 92v22h11V92zM90 84v24h11V82z" fill="#3b3547"/>
      <path d="M28 74c0-20 18-30 38-30s42 8 42 28-18 30-42 30-38-8-38-28z" fill="#4c4459"/>
      <path d="M34 60c-8-8 0-20 9-17 0-12 15-15 20-7 6-9 21-6 21 5 10-3 19 8 12 17 7 6 1 17-8 14-4 9-17 9-21 2-6 7-18 5-20-3-9 3-18-3-13-11z" fill="#ff8a3c"/>
    </g>
    <path d="M46 57c0-7 8-9 11-4 3-6 13-5 13 2 6-2 11 4 7 9-7 7-31 6-31-7z" fill="#ffd35c"/>
    <g stroke="#1d1a2b" stroke-width="4">
      <path d="M72 34c-9-6-11-18-3-23 1 8 7 12 13 14zM108 34c9-6 11-18 3-23-1 8-7 12-13 14z" fill="#f4e3c4"/>
      <path d="M66 46c-9-1-14 3-15 9 8 3 15 0 19-4zM114 46c9-1 13 3 14 9-8 3-14 0-18-4z" fill="#3b3547"/>
      <path d="M67 47c0-16 10-24 23-24s23 8 23 24c0 17-10 29-23 29S67 64 67 47z" fill="#5b5269"/>
    </g>
    <path d="M80 62c0-6 5-8 10-8s10 2 10 8-5 10-10 10-10-4-10-10z" fill="#d9c7b8"/>
    <path d="M86 60h8l-4 4zM90 64v3" stroke="#1d1a2b" stroke-width="2.5" fill="#1d1a2b"/>
    ${eye(80, 46, "#e2552b")}${eye(101, 46, "#e2552b")}
    <path d="M36 84l8 5-3 7M58 82l7 6" stroke="#ff8a3c" stroke-width="3" fill="none"/>`),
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

export const spriteUrl = (id: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SPRITES[id] ?? SPRITES.epineux!)}`;
