import type { Stat } from "@mmo/game-core";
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
  // Pangolin dont les écailles sont des feuilles
  frondin: svg(`
    <g stroke="#1f3a26" stroke-width="4">
      <path d="M36 84C14 78 4 92 7 112c8 6 16 2 19-5 8 5 20 2 26-6z" fill="#4f9a45"/>
      <path d="M10 98l14-2-6-9M24 104l12-5-5-10" fill="#86c95a"/>
      <path d="M42 98l-4 18h18l4-14zM80 98l2 18h18l-4-20z" fill="#d9b98a"/>
      <path d="M24 88c0-30 20-50 46-48 20 1 30 16 30 32 0 22-14 34-40 34-22 0-36-6-36-18z" fill="#e6cda2"/>
      <path d="M24 88c-2-10 4-18 12-22 2 12 0 22-12 22zM30 68c0-12 8-20 18-22 0 14-6 22-18 22zM46 48c4-10 14-15 25-13-3 12-13 17-25 13z" fill="#4f9a45"/>
      <path d="M38 92c-3-12 3-22 13-26 4 14 0 24-13 26zM48 70c-1-13 7-22 19-24 1 15-6 24-19 24z" fill="#6fba4e"/>
      <path d="M54 94c-4-12 1-22 11-27 6 13 2 24-11 27z" fill="#86c95a"/>
      <path d="M66 62c0-16 11-26 26-25 14 1 20 11 21 20l10 9c2 5-2 9-7 8-9 9-22 11-33 8-11-3-17-9-17-20z" fill="#efdcb6"/>
      <path d="M66 58c-2-16 8-29 24-29 9 0 17 5 21 13-13-5-20 0-24 8-6-3-15 0-21 8z" fill="#6fba4e"/>
      <path d="M80 34c-8-8-8-18-3-25 9 4 13 14 9 24zM92 30c0-10 6-17 15-18 1 10-4 18-13 21z" fill="#a6db6a"/>
    </g>
    <path d="M77 11l5 20M106 14l-12 16M28 85l6-15M35 64l10-14M43 88l7-18M54 66l10-16M59 90l6-19" stroke="#1f3a26" stroke-width="2" fill="none"/>
    ${eye(94, 58, "#c2622d")}
    <circle cx="121" cy="68" r="3" fill="#1f3a26"/><path d="M103 74c4 1 8 0 11-3" stroke="#1f3a26" stroke-width="2.5" fill="none"/>
    <ellipse cx="86" cy="70" rx="5" ry="3" fill="#f0a987"/>`),
  // Bélier de pierre aux cornes en ammonite
  ammon: svg(`
    <g stroke="#33291f" stroke-width="4">
      <path d="M28 90l-2 26h16l4-20zM50 96l-1 20h16l3-20zM80 96l3 20h16l-1-24z" fill="#7b6a5c"/>
      <path d="M26 110h17l-1 7H25zM49 111h17v6H48zM82 111h17v6H83z" fill="#4a3d35"/>
      <path d="M18 78l-9-7 3 14z" fill="#b8a48d"/>
      <path d="M16 80l6-22 18-14 28-3 24 12 10 22-8 20-26 9-32-1-16-9z" fill="#b8a48d"/>
      <path d="M22 58l18-14 28-3-10 16-20 4zM16 80l22-19 2 20-20 12z" fill="#d3c1a8"/>
      <path d="M40 81l18-24 16 22-14 22-20-7z" fill="#a08c77"/>
      <path d="M74 60l12-20 24-2 12 18-2 20-12 14-18 0-14-12z" fill="#e2d5c0"/>
      <path d="M96 72l24-2-2 10-10 10-12-2z" fill="#f3eadb"/>
      <path d="M94 40l6-14 8 13z" fill="#e8963c"/><path d="M84 42l1-11 11 8z" fill="#ffc35c"/>
      <circle cx="78" cy="57" r="21" fill="#d08a45"/>
    </g>
    <path d="M97 62c2 14-7 24-20 24M78 72c-9 0-15-7-15-15s7-14 15-14 12 6 12 13-5 10-11 10-8-4-8-9 3-6 7-6" stroke="#33291f" stroke-width="3.5" fill="none"/>
    <path d="M58 50l6 3M57 63l7-2M66 75l3-5M80 78l-1-6M92 70l-5-4M97 55l-7 1M88 40l-3 6M72 37l2 6" stroke="#33291f" stroke-width="2.5"/>
    ${eye(106, 60, "#3d7fa8", 5.5)}
    <path d="M99 50l12 2" stroke="#33291f" stroke-width="4"/><path d="M113 76l3 1M106 83c4 1 7 0 9-3" stroke="#33291f" stroke-width="2.5" fill="none"/>
    <path d="M24 88l10-5M46 100l8-3" stroke="#7d8c54" stroke-width="5"/>`),
  // Hase porte-bonheur, un trèfle à quatre feuilles à l'oreille
  leuchanceu: svg(`
    <g stroke="#3b2a24" stroke-width="4">
      <path d="M50 46C36 34 26 16 32 5c12 2 25 18 29 36z" fill="#d9a878"/><path d="M45 36c-7-8-11-17-10-24 7 4 13 13 16 22z" fill="#f6cdb8"/>
      <path d="M66 42C62 24 68 6 80 3c8 9 5 27-3 40z" fill="#e6bb8c"/><path d="M71 36c-1-11 2-20 8-25 3 7 1 17-3 25z" fill="#f6cdb8"/>
      <circle cx="26" cy="98" r="11" fill="#fff3e2"/>
      <path d="M32 114c-4-24 6-42 28-42s34 18 30 42c-12 8-46 8-58 0z" fill="#e6bb8c"/>
      <path d="M46 118c-3-18 3-32 16-32s18 14 14 32c-8 3-22 3-30 0z" fill="#fff3e2"/>
      <path d="M36 62c0-15 13-25 31-25 19 0 32 11 32 26 0 14-13 23-32 23S36 77 36 62z" fill="#e6bb8c"/>
      <path d="M66 72c0-8 8-12 17-12 10 0 17 4 16 10-2 9-10 15-20 15-8 0-13-6-13-13z" fill="#fff3e2"/>
      <path d="M36 84c14 9 40 10 54 1l2 9c-16 9-44 8-58-1z" fill="#4fa38c"/><path d="M44 92l-12 14 11 3 9-13z" fill="#3a8672"/>
      <path d="M36 118c0-7 7-9 13-7 5 2 6 7 4 9zM68 120c-1-7 5-10 12-9 6 1 9 6 8 9z" fill="#d9a878"/>
    </g>
    <g fill="#6fba4e" stroke="#2c5a2c" stroke-width="3"><path d="M52 34c4 5 4 10 2 16" fill="none"/><circle cx="46" cy="24" r="6.5"/><circle cx="58" cy="24" r="6.5"/><circle cx="46" cy="35" r="6.5"/><circle cx="58" cy="35" r="6.5"/></g>
    ${eye(74, 57, "#5a8f3c", 6)}${eye(94, 57, "#5a8f3c", 5.2)}
    <path d="M85 66l7 0-3 4z" fill="#c9677a" stroke="#3b2a24" stroke-width="2.5"/><path d="M89 71v4M82 77c3 2 5 1 7-2 2 3 4 4 7 2" stroke="#3b2a24" stroke-width="2.5" fill="none"/>
    <path d="M50 70l-10 2M51 75l-9 5" stroke="#3b2a24" stroke-width="2"/><ellipse cx="62" cy="69" rx="5" ry="3" fill="#f0a08a"/>`),
  // Bourdon corrompu, duvet de mousse et ailes de feuilles
  bourdouce: svg(`
    <g stroke="#2a2433" stroke-width="4">
      <path d="M52 44C34 34 26 14 38 8c14-2 26 14 26 34z" fill="#a9d97a"/><path d="M72 42C74 20 88 6 100 12c8 10-4 28-20 36z" fill="#c4e79a"/>
      <path d="M20 86l-14 4 14 7z" fill="#e05bd0"/>
      <path d="M18 84c0-24 20-42 46-42s46 16 46 40-20 38-46 38-46-14-46-36z" fill="#d9b04a"/>
      <path d="M36 50c-8 18-8 46 2 64 6 3 11 5 18 6-10-22-10-54 2-77-8 0-16 3-22 7z" fill="#5c8f45"/>
      <path d="M26 58l-6-7M22 70l-9-4M20 100l-8 4" fill="none"/>
      <path d="M76 44c-9 22-9 52 1 75 7-1 13-4 18-7-9-20-8-44-1-61-5-3-11-6-18-7z" fill="#5c8f45"/>
      <path d="M92 48c2-10 8-16 15-16M84 44c0-10 3-17 9-21" fill="none"/>
    </g>
    <circle cx="108" cy="31" r="4.5" fill="#e05bd0" stroke="#2a2433" stroke-width="3"/><circle cx="94" cy="22" r="4.5" fill="#e05bd0" stroke="#2a2433" stroke-width="3"/>
    ${eye(98, 76, "#b03aa0", 6.5)}${eye(80, 78, "#b03aa0", 6)}<path d="M72 68l12 3M106 67l-11 2" stroke="#2a2433" stroke-width="4"/>
    <path d="M86 94c4 3 9 3 13-1" stroke="#2a2433" stroke-width="3" fill="none"/>
    <path d="M44 66c4-6 8-9 13-10M42 90c3 7 6 11 10 14" stroke="#86bf62" stroke-width="4" fill="none"/>`),
  // Crabe de galets empilés
  galetor: svg(`
    <g stroke="#2a2a33" stroke-width="4">
      <path d="M26 100l-14 14M40 106l-8 14M88 106l8 14M102 100l14 14" fill="none" stroke-width="7"/>
      <ellipse cx="17" cy="78" rx="15" ry="12" fill="#a7adb6"/><path d="M17 78l-17-8M17 78l-13-14" fill="none"/>
      <ellipse cx="111" cy="78" rx="15" ry="12" fill="#a7adb6"/><path d="M111 78l17-8M111 78l13-14" fill="none"/>
      <ellipse cx="64" cy="94" rx="44" ry="21" fill="#8d95a1"/>
      <ellipse cx="64" cy="66" rx="36" ry="17" fill="#b9bfc8"/><ellipse cx="60" cy="42" rx="26" ry="14" fill="#9aa2ad"/><ellipse cx="66" cy="23" rx="17" ry="10" fill="#cfd4da"/>
    </g>
    <path d="M38 62c9-6 22-8 34-6M44 38c7-4 14-5 22-4M58 20c4-2 8-2 12-1" stroke="#e8ebee" stroke-width="4" fill="none"/>
    <path d="M88 60l-8 12M30 90l9 9" stroke="#e05bd0" stroke-width="3.5" fill="none"/>
    <path d="M33 78c8 5 15 5 21 2M72 81c9 3 17 1 24-5" stroke="#6fa04c" stroke-width="5" fill="none"/>
    ${eye(54, 93, "#d98a2b", 6.5)}${eye(76, 93, "#d98a2b", 6.5)}<path d="M45 84l14 4M85 84l-14 4" stroke="#2a2a33" stroke-width="4.5"/>
    <path d="M58 107h13" stroke="#2a2a33" stroke-width="3.5"/>`),
  // Petit brochet trapu qui marche sur les berges, mâchoire en avant
  clapotin: svg(`
    <g stroke="#14323f" stroke-width="4">
      <path d="M22 72C8 62 4 46 8 36c12 4 20 14 24 26z" fill="#2f8fa3"/><path d="M20 80C8 84 4 94 6 104c12-2 20-8 24-16z" fill="#2f8fa3"/>
      <path d="M44 100l-6 17h18l4-15zM78 102l2 16h18l-4-18z" fill="#e0913f"/>
      <path d="M18 76c4-24 28-38 54-36 16 1 28 8 34 18l14 6c4 14-4 30-20 36-10 8-26 12-42 10C36 108 16 96 18 76z" fill="#4db6b4"/>
      <path d="M48 42C50 26 62 16 76 14c-2 10 0 18 6 28z" fill="#e0913f"/>
      <path d="M44 100c10-14 36-20 74-22 0 12-8 20-18 24-10 8-26 12-42 9-6-2-11-6-14-11z" fill="#f3e6c0"/>
    </g>
    <path d="M58 38c2-7 6-12 11-16M69 38c0-5 2-9 4-13" stroke="#14323f" stroke-width="2.5" fill="none"/>
    <path d="M72 84c16-6 32-8 48-8" stroke="#14323f" stroke-width="4" fill="none"/>
    <path d="M88 80l3-9 5 8zM102 78l3-8 5 7z" fill="#fff" stroke="#14323f" stroke-width="2.5"/><path d="M97 78l4 8 4-9z" fill="#fff" stroke="#14323f" stroke-width="2.5"/>
    <path d="M30 70c4-3 8-3 11 0M41 62c4-3 8-3 11 0M41 78c4-3 8-3 11 0M52 70c4-3 8-3 11 0M30 86c4-3 8-3 10 0" stroke="#247886" stroke-width="3.5" fill="none"/>
    <path d="M26 58l8 7M62 52l-7 5" stroke="#e05bd0" stroke-width="3.5"/>
    ${eye(82, 58, "#d9572f", 7)}<path d="M72 48l17 4" stroke="#14323f" stroke-width="4.5"/>`),
  // Loche endormie dans un vieux pot des humains, pleine de vase
  vasille: svg(`
    <g stroke="#2e2433" stroke-width="4">
      <path d="M36 66c-6-20 2-38 20-46 18-7 40 0 44 18 3 13-5 23-17 24-6 0-9-3-9-8" fill="none" stroke-width="30"/>
      <path d="M36 66c-6-20 2-38 20-46 18-7 40 0 44 18 3 13-5 23-17 24-6 0-9-3-9-8" fill="none" stroke="#7d8f6a" stroke-width="22"/>
      <path d="M58 46c0-11 11-18 25-18 15 0 26 8 25 19-1 12-12 19-26 19S58 58 58 46z" fill="#93a67c"/>
      <path d="M62 54c5-6 15-8 26-8 9 0 15 2 19 5-2 9-12 15-25 15-9 0-17-4-20-12z" fill="#d9d3a6"/>
    </g>
    <path d="M44 34c5-1 9 1 11 4M41 46c5-2 9-1 12 2M52 24c5 0 8 2 10 6" stroke="#5c6d4c" stroke-width="3.5" fill="none"/>
    <path d="M66 58c-8 4-10 10-6 18M100 57c9 2 13 8 12 16M74 62c-2 6-1 10 3 14" stroke="#2e2433" stroke-width="3.5" fill="none"/>
    <g stroke="#2e2433" stroke-width="4">
      <path d="M20 72h62c8 14 4 34-10 46H30C16 106 12 86 20 72z" fill="#c4734a"/><path d="M14 64h74v11H14z" fill="#dc8d5e"/>
      <path d="M20 90c20 6 42 6 64 0l-1 9c-20 6-42 6-61 0z" fill="#f0c98a"/>
    </g>
    <path d="M22 66c4 8 2 18 7 20s4-8 8-8 3 12 8 12 3-14 8-24z" fill="#6b5a4a" stroke="#2e2433" stroke-width="3"/>
    <path d="M70 76l-6 12 8 8-5 14" stroke="#2e2433" stroke-width="3" fill="none"/><path d="M34 106l7 5M56 108l6-4" stroke="#e05bd0" stroke-width="3.5"/>
    <path d="M71 45c3-3 8-3 11 0M93 45c3-3 7-3 10 0" stroke="#2e2433" stroke-width="4" fill="none"/><path d="M80 57c4 3 8 3 12 0" stroke="#2e2433" stroke-width="3" fill="none"/>`),
  // Triton des roseaux, la queue comme une massette
  joncaille: svg(`
    <g stroke="#22331f" stroke-width="4">
      <path d="M34 92C14 88 8 70 18 52" fill="none" stroke-width="14"/><path d="M34 92C14 88 8 70 18 52" fill="none" stroke="#6fa04c" stroke-width="7"/>
      <path d="M12 54c-6-14 0-34 12-44 9 12 10 32 2 46-4 4-11 3-14-2z" fill="#8a5a34"/><path d="M24 10V2" stroke="#8a5a34"/>
      <path d="M40 98l-12 18h18l8-14zM80 98l8 19h18l-8-22z" fill="#5a8a3f"/>
      <path d="M26 92c2-20 20-32 44-32 22 0 32 14 30 30-3 14-18 20-38 20S24 106 26 92z" fill="#7db356"/>
      <path d="M42 64L34 42l16 14 2-22 12 20 8-20 6 24z" fill="#c2d85e"/>
      <path d="M38 106c8-12 34-16 58-10-6 10-18 14-34 14-10 0-19-1-24-4z" fill="#eef0b8"/>
      <path d="M72 64c0-14 12-22 26-21 14 1 23 9 23 20s-11 20-25 20-24-7-24-19z" fill="#8fc463"/>
      <path d="M80 72c10-4 26-6 40-5-2 10-12 16-24 16-7 0-13-4-16-11z" fill="#eef0b8"/>
    </g>
    <path d="M18 22l6 5M16 34l8 6M18 46l7 4" stroke="#5e3a1f" stroke-width="3"/>
    <path d="M40 78l7 7 7-7M54 72l7 7 7-7M54 88l7 7 7-7M36 92l6 6 6-6" stroke="#4d7d35" stroke-width="3.5" fill="none"/>
    <path d="M44 60l-4-10M70 58l3-14" stroke="#e05bd0" stroke-width="3.5"/>
    <path d="M92 74c8 0 16-1 26-5" stroke="#22331f" stroke-width="3.5" fill="none"/><path d="M104 73l3 6 3-7z" fill="#fff" stroke="#22331f" stroke-width="2"/>
    ${eye(90, 57, "#d98a2b", 6)}${eye(109, 56, "#d98a2b", 5)}<path d="M82 48l14 5M116 47l-10 5" stroke="#22331f" stroke-width="4"/>`),
  // Grand héron d'ombre, voleur de choses brillantes
  herombre: svg(`
    <g stroke="#15131f" stroke-width="4">
      <path d="M50 92l-6 26M66 92l4 26" fill="none" stroke="#15131f" stroke-width="9"/><path d="M50 92l-6 26M66 92l4 26" fill="none" stroke="#c98a45" stroke-width="4"/>
      <path d="M32 122l12-5 12 5M58 122l12-5 12 5" fill="none" stroke="#15131f" stroke-width="6"/>
      <path d="M30 66L4 100l14-2-6 14 18-8 2 12 18-20z" fill="#272a4a"/>
      <path d="M22 74c2-18 20-30 40-28 18 2 28 14 24 28-4 16-22 24-38 22S20 88 22 74z" fill="#3b4070"/>
      <path d="M72 62c10-8 12-18 6-28-4-9 0-18 10-20 12-2 20 6 18 15-3 9-8 14-8 24 1 12-6 22-18 26z" fill="#4a5088"/>
      <path d="M80 28C66 22 50 24 38 12c16-2 32-4 44 4zM80 22C70 12 60 10 54 2c14 0 26 4 34 14z" fill="#272a4a"/>
      <path d="M103 20l20 13-22 3c-4-4-3-12 2-16z" fill="#e8a03c"/>
      <path d="M20 72c12-10 32-10 44 4 4 12-2 22-16 26 2-6 0-9-4-10-2 6-8 8-14 6 2-5 1-8-2-10-4 2-9 0-10-4 2-3 3-8 2-12z" fill="#55609c"/>
    </g>
    <path d="M30 78c8-3 16-1 22 4M36 88c6-1 10 1 13 4" stroke="#8f9be0" stroke-width="3.5" fill="none"/>
    <path d="M78 66c6 3 12 2 17-2" stroke="#ffd35c" stroke-width="4" fill="none"/><path d="M84 68l7 0 3 7-7 8-6-8z" fill="#5fd0e8" stroke="#15131f" stroke-width="3"/>
    <path d="M102 28l12 4" stroke="#15131f" stroke-width="2.5"/><path d="M66 52l-6-9M50 50l2-9" stroke="#e05bd0" stroke-width="3.5"/>
    <circle cx="95" cy="25" r="6" fill="#ffe9ff" stroke="#15131f" stroke-width="3"/><circle cx="97" cy="26" r="3" fill="#c42fb0"/><path d="M87 17l13 4" stroke="#15131f" stroke-width="4"/>`),
  // Marmotte des éboulis, le dos couvert de plaques de pierre
  marmoroc: svg(`
    <g stroke="#2d2530" stroke-width="4">
      <path d="M22 98C8 96 4 84 10 76c10 2 18 8 20 16z" fill="#8a6148"/>
      <path d="M34 114c-14-10-18-34-6-52 12-18 40-24 58-12 18 10 24 36 14 56-4 10-52 16-66 8z" fill="#a9785a"/>
      <path d="M26 80C22 54 42 34 68 38l-6 16-14 2-4 14-10 2z" fill="#8d8f9c"/><path d="M68 38l-6 16 10 10 16-10c-4-10-12-16-20-16zM34 72l10-2 4-14-14-8c-6 8-9 20-8 32z" fill="#b3b6c2"/>
      <path d="M52 118c-6-18 2-36 20-38 18 0 28 14 24 32-10 8-34 10-44 6z" fill="#f0d8b0"/>
      <path d="M58 60c0-14 12-22 28-22 18 0 30 10 30 24s-12 24-30 24-28-10-28-26z" fill="#c08a66"/>
      <path d="M64 44c-6-6-4-14 4-14 6 0 8 6 6 10zM104 42c4-8 12-6 12 0 0 6-4 8-8 8z" fill="#8a6148"/>
      <path d="M78 72c0-8 8-12 16-12s16 4 16 12-8 12-16 12-16-4-16-12z" fill="#f0d8b0"/>
      <path d="M40 120c0-8 8-10 14-8 6 3 6 8 4 10zM76 122c0-7 6-10 13-9 7 2 8 7 7 10z" fill="#8a6148"/>
      <path d="M88 78h13v13q-6 4-13 0z" fill="#fff"/>
    </g>
    <path d="M94.500 78v13" stroke="#2d2530" stroke-width="2.5"/><path d="M89 66h11l-5 6z" fill="#2d2530"/>
    ${eye(78, 58, "#6a4a2a", 6)}${eye(104, 57, "#6a4a2a", 5.4)}<path d="M69 48l14 5M111 47l-11 5" stroke="#2d2530" stroke-width="4.5"/>
    <path d="M44 52l6 8M36 62l8 3" stroke="#e05bd0" stroke-width="3.5"/>`),
  // Gypaète qui lâche des pierres du haut des falaises
  gypierre: svg(`<g transform="translate(6.4 4) scale(.9)">
    <g stroke="#2a2028" stroke-width="4">
      <path d="M44 100L24 122l18-3 6 6 10-20z" fill="#5a4a58"/>
      <path d="M36 54C22 44 10 26 8 8c14 4 30 14 40 28z" fill="#6d5a6a"/><path d="M30 66C16 62 4 50 0 36c14 0 30 6 42 18z" fill="#5a4a58"/>
      <path d="M86 50c12-12 24-28 28-44-14 4-30 14-40 28z" fill="#6d5a6a"/><path d="M94 62c14-6 26-16 32-30-14 0-32 8-44 20z" fill="#5a4a58"/>
      <path d="M34 72c0-22 14-36 32-36s30 14 30 34-12 38-30 38-32-14-32-36z" fill="#d98a4a"/>
      <path d="M42 82c10 6 36 6 48-2-2 16-12 28-24 28S44 98 42 82z" fill="#f2c890"/>
      <path d="M46 40c0-14 10-24 24-24 13 0 22 9 22 22 0 12-10 20-23 20S46 52 46 40z" fill="#f4e6d0"/>
      <path d="M88 32c10 0 16 5 16 14-1 5-3 8-6 10-2-7-7-10-14-11z" fill="#4a4450"/>
      <path d="M80 48c2 8 1 14-4 20-4-5-5-11-4-18z" fill="#2a2028"/>
      <path d="M52 104v8M76 104v8" fill="none"/>
      <path d="M46 116l8-6 26 0 8 8-8 9H54z" fill="#9a9daa"/>
    </g>
    <path d="M56 114l8 6 12-3" stroke="#6b6e7c" stroke-width="3" fill="none"/>
    <path d="M58 32c6-6 18-8 28-2" stroke="#2a2028" stroke-width="6" fill="none"/>${eye(74, 38, "#d9422f", 6)}<path d="M64 29l16 5" stroke="#2a2028" stroke-width="4"/>
    <path d="M22 24l10 9M106 22l-10 10M50 72c4 3 8 3 12 0M66 76c4 3 8 3 12 0" stroke="#2a2028" stroke-width="3" fill="none"/><path d="M46 62l6 9M90 60l-5 8" stroke="#e05bd0" stroke-width="3.5"/></g>`),
  // Hermine de givre, fine et rapide
  givrelin: svg(`
    <g stroke="#26344f" stroke-width="4">
      <path d="M30 92C10 88 2 68 12 50c4 10 10 14 18 16 0-10 4-16 10-20 4 16 2 34-2 44z" fill="#e8f4ff"/><path d="M12 50c-4-8-2-16 4-22 6 8 6 16 2 26z" fill="#3a4a6e"/>
      <path d="M40 98l-8 20h13l9-16zM84 98l4 20h13l-5-22z" fill="#c4dcf4"/>
      <path d="M30 88c2-18 20-28 42-26 18 0 30 8 32 20 0 14-14 22-36 22-24 0-40-4-38-16z" fill="#e8f4ff"/>
      <path d="M50 62l4-18 9 13 7-19 8 18 11-12 0 20z" fill="#8fd4f5"/>
      <path d="M72 64c0-14 10-22 24-22s24 8 24 20-12 20-26 20-22-6-22-18z" fill="#f6fbff"/>
      <path d="M78 48L74 30l14 10zM106 42l12-12 0 18z" fill="#c4dcf4"/>
      <path d="M94 70c6-4 18-5 26-4-2 9-10 15-20 15-6 0-8-6-6-11z" fill="#fff"/>
    </g>
    <path d="M44 84c5-2 10-1 13 3M60 78c5-2 10-1 13 3M52 94c5-2 9-1 12 2" stroke="#8fb4d8" stroke-width="3.5" fill="none"/>
    <path d="M115 65l7-1-4 5z" fill="#26344f"/><path d="M102 74c6 2 11 0 15-3M106 75l3 5 2-5" stroke="#26344f" stroke-width="3" fill="none"/>
    ${eye(90, 58, "#3f7fd8", 5.8)}${eye(108, 57, "#3f7fd8", 5)}<path d="M82 49l13 5M114 48l-9 4" stroke="#26344f" stroke-width="4"/>
    <path d="M56 58l2-8M71 56l1-9" stroke="#e05bd0" stroke-width="3.5"/>`),
  // Grande taupe au dos de cristal, gardienne de la grotte
  taupinacle: svg(`<g transform="translate(6.4 4) scale(.9)">
    <g stroke="#1d1826" stroke-width="4">
      <path d="M34 44L22 12l22 16zM52 38L50 2l20 30zM74 38L86 8l8 34z" fill="#8f6cf0"/><path d="M22 12l22 16-6 10zM50 2l20 30-12 4zM86 8l8 34-12-4z" fill="#cdb8ff"/>
      <path d="M16 52L4 34l20 6zM100 46l16-16 0 24z" fill="#5fd0e8"/>
      <path d="M12 88C8 56 30 34 62 34c34 0 54 22 52 54-2 22-20 30-52 30S16 110 12 88z" fill="#574b66"/>
      <path d="M22 76c4-20 20-32 42-32 20 0 36 10 40 30-10-8-18-6-26-4-8-6-20-6-28 0-10-4-20-2-28 6z" fill="#6f6182"/>
      <path d="M38 88c0-12 12-20 28-20s28 8 28 20-12 22-28 22-28-10-28-22z" fill="#d9b3a4"/>
      <path d="M50 86c0-7 7-11 16-11s16 4 16 11-7 11-16 11-16-4-16-11z" fill="#f08a9c"/>
      <path d="M6 84c-6 10-6 24 0 34l8-3 3 7 8-4 4 6 8-6c2-14-4-28-14-36z" fill="#b98f82"/><path d="M122 84c6 10 6 24 0 34l-8-3-3 7-8-4-4 6-8-6c-2-14 4-28 14-36z" fill="#b98f82"/>
    </g>
    <path d="M6 118l-2 8M17 121l-1 6M29 121l1 6M122 118l2 8M111 121l1 6M99 121l-1 6" stroke="#f4eee0" stroke-width="5"/>
    <path d="M50 86l-7-3M50 91l-7 3M82 86l7-3M82 91l7 3M58 76l-3-6M74 76l3-6M66 75v-6" stroke="#f08a9c" stroke-width="5"/>
    <circle cx="61" cy="86" r="2.6" fill="#1d1826"/><circle cx="71" cy="86" r="2.6" fill="#1d1826"/>
    <circle cx="42" cy="66" r="5.5" fill="#ffe9ff" stroke="#1d1826" stroke-width="3"/><circle cx="43" cy="67" r="2.6" fill="#c42fb0"/><circle cx="90" cy="66" r="5.5" fill="#ffe9ff" stroke="#1d1826" stroke-width="3"/><circle cx="89" cy="67" r="2.6" fill="#c42fb0"/>
    <path d="M32 58l17 5M100 58l-17 5" stroke="#1d1826" stroke-width="5"/><path d="M56 103c6 4 14 4 20 0" stroke="#1d1826" stroke-width="3.5" fill="none"/><path d="M59 104l3 7 3-6zM68 105l3 6 3-7z" fill="#fff" stroke="#1d1826" stroke-width="1.5"/>
    <path d="M28 88l6 10M104 86l-7 9M60 50l7 9" stroke="#ec7fe0" stroke-width="3.5" fill="none"/></g>`),
  // Lièvre tailleur de gemmes, frère de Leuchanceu, une loupe sur l'œil
  leuchatteu: svg(`
    <g stroke="#3b2a24" stroke-width="4">
      <path d="M50 46C36 34 26 16 32 5c12 2 25 18 29 36z" fill="#8d93b5"/><path d="M45 36c-7-8-11-17-10-24 7 4 13 13 16 22z" fill="#f6cdb8"/>
      <path d="M66 42C62 24 68 6 80 3c8 9 5 27-3 40z" fill="#a9afcf"/><path d="M71 36c-1-11 2-20 8-25 3 7 1 17-3 25z" fill="#f6cdb8"/>
      <circle cx="26" cy="98" r="11" fill="#fff3e2"/>
      <path d="M32 114c-4-24 6-42 28-42s34 18 30 42c-12 8-46 8-58 0z" fill="#a9afcf"/>
      <path d="M46 118c-3-18 3-32 16-32s18 14 14 32c-8 3-22 3-30 0z" fill="#fff3e2"/>
      <path d="M36 62c0-15 13-25 31-25 19 0 32 11 32 26 0 14-13 23-32 23S36 77 36 62z" fill="#a9afcf"/>
      <path d="M66 72c0-8 8-12 17-12 10 0 17 4 16 10-2 9-10 15-20 15-8 0-13-6-13-13z" fill="#fff3e2"/>
      <path d="M36 84c14 9 40 10 54 1l2 9c-16 9-44 8-58-1z" fill="#7a4f9c"/><path d="M44 92l-12 14 11 3 9-13z" fill="#5f3b80"/>
      <path d="M36 118c0-7 7-9 13-7 5 2 6 7 4 9zM68 120c-1-7 5-10 12-9 6 1 9 6 8 9z" fill="#8d93b5"/>
    </g>
    <g stroke="#2a2440" stroke-width="3"><path d="M40 30h16l5 7-13 14-13-14z" fill="#5fd0e8"/><path d="M35 37h26M44 30l-2 7 6 14 6-14-3-7" fill="none" stroke-width="2"/></g>
    ${eye(74, 57, "#3f7fb8", 6)}${eye(94, 57, "#3f7fb8", 5.2)}
    <path d="M85 66l7 0-3 4z" fill="#c9677a" stroke="#3b2a24" stroke-width="2.5"/><path d="M89 71v4M82 77c3 2 5 1 7-2 2 3 4 4 7 2" stroke="#3b2a24" stroke-width="2.5" fill="none"/>
    <path d="M50 70l-10 2M51 75l-9 5" stroke="#3b2a24" stroke-width="2"/><ellipse cx="62" cy="69" rx="5" ry="3" fill="#f0a08a"/>
    <circle cx="95" cy="57" r="11" fill="#bfeaf5" fill-opacity=".35" stroke="#d9a441" stroke-width="4"/><path d="M104 64c5 8 4 18-6 24" stroke="#d9a441" stroke-width="3" fill="none"/>`),
  // Petite cheminée sur pattes, qui souffle sa vapeur par à-coups
  fumeron: svg(`
    <path d="M44 24C32 20 30 8 40 6c4-8 18-6 18 2 10-2 14 8 8 14-4 6-14 6-22 2z" fill="#e6e0ea" stroke="#2b2028" stroke-width="4"/><path d="M80 18c-4-8 4-14 10-10 6-4 14 2 10 8-4 6-14 8-20 2z" fill="#cfc6d6" stroke="#2b2028" stroke-width="4"/>
    <g stroke="#2b2028" stroke-width="4">
      <path d="M36 104l-8 15h20l4-13zM84 104l4 15h20l-8-17z" fill="#5a4a52"/>
      <path d="M44 34h26l3 20H41z" fill="#8a7680"/><path d="M40 28h34v10H40z" fill="#a4909a"/><path d="M80 38h16l3 18H78z" fill="#8a7680"/><path d="M77 32h22v9H77z" fill="#a4909a"/>
      <path d="M22 84c0-24 18-36 44-36s44 12 44 36c0 18-16 26-44 26S22 102 22 84z" fill="#6f5d68"/>
      <path d="M30 74c4-12 18-19 36-19s32 7 36 19c-12-6-24-4-36-4s-24-2-36 4z" fill="#8f7b88"/>
      <path d="M46 88c0-7 8-11 20-11s20 4 20 11-6 14-20 14-20-7-20-14z" fill="#ff8a3c"/>
    </g>
    <path d="M52 92c0-5 4-6 5-11 5 3 5 6 9 3 2-4 1-6 4-8 3 5 9 8 9 15-2 7-25 8-27 1z" fill="#ffe08a"/><path d="M50 80v18M60 78v23M71 78v23M81 80v18" stroke="#2b2028" stroke-width="4"/>
    ${eye(50, 66, "#d9572f", 6)}${eye(80, 66, "#d9572f", 6)}<path d="M40 56l16 5M90 56l-16 5" stroke="#2b2028" stroke-width="4.5"/>
    <path d="M28 88l8 6M102 82l-8 8" stroke="#e05bd0" stroke-width="3.5"/>`),
  // Colosse de scories, des braises entre les plaques
  scorille: svg(`
    <g stroke="#221a20" stroke-width="4">
      <path d="M44 98l-4 21h20l2-18zM72 100l2 19h20l-4-22z" fill="#3d333b"/>
      <path d="M34 60C14 60 4 78 6 100l-2 12 22 6 8-10c-4-12 0-24 12-30z" fill="#4e424b"/><path d="M94 58c20 0 30 18 28 40l2 14-22 6-8-10c4-12 0-24-12-30z" fill="#4e424b"/>
      <path d="M30 78c0-26 14-40 36-40s34 14 34 40c0 20-12 30-34 30S30 98 30 78z" fill="#5c4e58"/>
      <path d="M36 62l14-14 14 6-4 18-16 6zM70 54l16-4 10 14-8 14-14-4zM46 86l16-4 8 14-12 10-12-8zM76 84l14 2-4 14-12 2z" fill="#7b6a76"/>
      <path d="M44 36c0-14 10-22 23-22s23 8 23 22-9 20-23 20-23-6-23-20z" fill="#6a5964"/>
      <path d="M48 24l8-14 8 10 8-12 6 12 10-4-2 14c-10-8-28-8-38-6z" fill="#ff8a3c"/>
      <path d="M52 44c0-6 6-9 15-9s15 3 15 9-6 9-15 9-15-3-15-9z" fill="#a08d99"/>
    </g>
    <path d="M62 74l12 2M66 56l2 16M58 98l-8 8M74 102l2-16M14 84l8 4M112 82l-8 6M12 102l10 3M116 102l-10 3" stroke="#ff8a3c" stroke-width="4.5"/><path d="M62 74l12 2M66 56l2 16M74 102l2-16" stroke="#ffe08a" stroke-width="1.8"/>
    <circle cx="58" cy="32" r="5" fill="#fff3c0" stroke="#221a20" stroke-width="3"/><circle cx="59" cy="33" r="2.4" fill="#d9422f"/><circle cx="77" cy="32" r="5" fill="#fff3c0" stroke="#221a20" stroke-width="3"/><circle cx="76" cy="33" r="2.4" fill="#d9422f"/>
    <path d="M50 25l12 4M85 25l-12 4" stroke="#221a20" stroke-width="4.5"/><path d="M58 46h18M63 44v4M71 44v4" stroke="#221a20" stroke-width="3"/><path d="M38 90l7 7" stroke="#e05bd0" stroke-width="3.5"/>`),
  // Papillon de nuit aux ailes de braise
  phalumine: svg(`
    <g stroke="#2b1a24" stroke-width="4">
      <path d="M58 56C44 30 22 14 6 20c-6 18 4 42 28 50-14 4-20 16-14 30 16 4 32-8 40-26z" fill="#b8432f"/><path d="M70 56c14-26 36-42 52-36 6 18-4 42-28 50 14 4 20 16 14 30-16 4-32-8-40-26z" fill="#b8432f"/>
      <path d="M50 52C40 36 28 28 16 30c0 14 10 28 28 32zM78 52c10-16 22-24 34-22 0 14-10 28-28 32z" fill="#ff8a3c"/>
      <path d="M48 76c-8 2-14 8-16 16 10 0 18-6 22-14zM80 76c8 2 14 8 16 16-10 0-18-6-22-14z" fill="#ff8a3c"/>
      <path d="M50 78c0-12 6-18 14-18s14 6 14 18c0 16-6 34-14 40-8-6-14-24-14-40z" fill="#5a3a48"/>
      <path d="M44 48c0-12 9-19 20-19s20 7 20 19-9 18-20 18-20-6-20-18z" fill="#7a5264"/>
      <path d="M46 62c4 10 32 10 36 0 4 6 2 14-6 17-8 3-16 3-24 0-8-3-10-11-6-17z" fill="#f0d8c0"/>
      <path d="M54 32C50 20 42 12 32 10M74 32c4-12 12-20 22-22" fill="none" stroke-width="6"/>
    </g>
    <path d="M44 20l-6 2M40 14l-3 6M50 27l-7 2M84 20l6 2M88 14l3 6M78 27l7 2" stroke="#2b1a24" stroke-width="3"/>
    <circle cx="27" cy="42" r="6" fill="#ffe08a" stroke="#2b1a24" stroke-width="3"/><circle cx="101" cy="42" r="6" fill="#ffe08a" stroke="#2b1a24" stroke-width="3"/>
    <path d="M53 88h22M55 98h18M59 108h10" stroke="#ff8a3c" stroke-width="4"/>
    <ellipse cx="56" cy="47" rx="7" ry="8.5" fill="#ffe08a" stroke="#1d1a2b" stroke-width="2.5"/><ellipse cx="73" cy="47" rx="7" ry="8.5" fill="#ffe08a" stroke="#1d1a2b" stroke-width="2.5"/><ellipse cx="58" cy="49" rx="3" ry="5" fill="#8c1f3f"/><ellipse cx="71" cy="49" rx="3" ry="5" fill="#8c1f3f"/>
    <path d="M47 38l14 4M82 38l-14 4" stroke="#1d1a2b" stroke-width="4"/><path d="M14 28l8 5M114 28l-8 5" stroke="#e05bd0" stroke-width="3.5"/>`),
  // Mastodonte de magma, gardien de la grotte sous le volcan
  magmastodonte: svg(`<g transform="translate(5 4) scale(.92)">
    <g stroke="#1f171c" stroke-width="4">
      <path d="M22 92l-2 27h22l3-22zM56 98l-1 21h21l1-21zM84 96l4 23h20l-2-26z" fill="#40343b"/>
      <path d="M8 74C8 46 30 28 60 28c32 0 52 18 52 46 0 24-18 32-52 32S8 98 8 74z" fill="#52434c"/>
      <path d="M14 58c6-18 22-30 46-30 14 0 26 4 34 12-6 8-14 10-22 6-4 10-14 12-22 6-6 10-14 12-22 6-4 4-10 4-14 0z" fill="#8a3527"/>
      <path d="M22 40l-6-18 16 10zM42 31l-2-22 14 19zM64 28l8-22 8 23z" fill="#ff8a3c"/>
      <path d="M66 66c0-20 12-32 30-32 16 0 28 11 28 28 0 18-10 28-28 28S66 84 66 66z" fill="#66545f"/>
      <path d="M66 50c-10-4-18 4-18 16s8 20 18 16c6-8 6-22 0-32z" fill="#7b6673"/>
      <path d="M96 74c0 16 2 28 12 34 8 2 14-4 12-10-8 0-8-12-8-24z" fill="#66545f"/>
      <path d="M82 80c-2 16 6 28 22 30-6-8-10-18-8-30zM114 78c6 12 4 22-4 30 12-4 18-16 14-32z" fill="#f6ead0"/>
    </g>
    <path d="M24 78l12 8-4 12M50 74l8 12-6 12M78 100l-2-10M28 60l10 4M100 88l6 1M101 96l6 1" stroke="#ff8a3c" stroke-width="5" fill="none"/><path d="M24 78l12 8M50 74l8 12" stroke="#ffe08a" stroke-width="2" fill="none"/>
    <circle cx="88" cy="58" r="6.5" fill="#ffe9ff" stroke="#1f171c" stroke-width="3"/><circle cx="90" cy="59" r="3.2" fill="#c42fb0"/><circle cx="111" cy="57" r="6" fill="#ffe9ff" stroke="#1f171c" stroke-width="3"/><circle cx="112" cy="58" r="3" fill="#c42fb0"/>
    <path d="M78 47l17 6M120 47l-14 6" stroke="#1f171c" stroke-width="5.5"/><path d="M84 40c4-6 20-8 28-2" stroke="#ff8a3c" stroke-width="5" fill="none"/>
    <path d="M54 58l6 8M40 90l8 2" stroke="#ec7fe0" stroke-width="3.5"/></g>`),
  // Lièvre cornu, mineur et cœur brisé, cousin de Leuchatteu
  leucocu: svg(`
    <g stroke="#3b2a24" stroke-width="4">
      <path d="M50 46C36 34 26 16 32 5c12 2 25 18 29 36z" fill="#9a6b52"/><path d="M45 36c-7-8-11-17-10-24 7 4 13 13 16 22z" fill="#f6cdb8"/>
      <path d="M66 42C62 24 68 6 80 3c8 9 5 27-3 40z" fill="#b98568"/><path d="M71 36c-1-11 2-20 8-25 3 7 1 17-3 25z" fill="#f6cdb8"/>
      <circle cx="26" cy="98" r="11" fill="#fff3e2"/>
      <path d="M32 114c-4-24 6-42 28-42s34 18 30 42c-12 8-46 8-58 0z" fill="#b98568"/>
      <path d="M46 118c-3-18 3-32 16-32s18 14 14 32c-8 3-22 3-30 0z" fill="#fff3e2"/>
      <path d="M36 62c0-15 13-25 31-25 19 0 32 11 32 26 0 14-13 23-32 23S36 77 36 62z" fill="#b98568"/>
      <path d="M66 72c0-8 8-12 17-12 10 0 17 4 16 10-2 9-10 15-20 15-8 0-13-6-13-13z" fill="#fff3e2"/>
      <path d="M36 84c14 9 40 10 54 1l2 9c-16 9-44 8-58-1z" fill="#c9483f"/><path d="M44 92l-12 14 11 3 9-13z" fill="#9c332d"/>
      <path d="M36 118c0-7 7-9 13-7 5 2 6 7 4 9zM68 120c-1-7 5-10 12-9 6 1 9 6 8 9z" fill="#9a6b52"/>
    </g>
    <g stroke="#3b2a24" stroke-width="3.5"><path d="M46 46C34 40 28 28 32 14M37 34c-6-1-10-5-11-11M33 24c4-3 6-7 5-12" fill="none" stroke-width="9"/><path d="M46 46C34 40 28 28 32 14M37 34c-6-1-10-5-11-11M33 24c4-3 6-7 5-12" fill="none" stroke="#efe0c0" stroke-width="4.5"/>
      <path d="M84 42c10-6 16-16 14-30M92 33c6 0 10-4 12-9M97 22c-4-3-6-8-4-12" fill="none" stroke-width="9"/><path d="M84 42c10-6 16-16 14-30M92 33c6 0 10-4 12-9M97 22c-4-3-6-8-4-12" fill="none" stroke="#efe0c0" stroke-width="4.5"/>
      <path d="M38 50c2-14 14-22 30-22s28 8 30 22c-18-6-42-6-60 0z" fill="#e8b13a"/><circle cx="72" cy="37" r="7" fill="#fff6c8"/></g>
    ${eye(74, 57, "#7a5a34", 6)}${eye(94, 57, "#7a5a34", 5.2)}
    <path d="M85 66l7 0-3 4z" fill="#c9677a" stroke="#3b2a24" stroke-width="2.5"/><path d="M89 71v4M82 77c3 2 5 1 7-2 2 3 4 4 7 2" stroke="#3b2a24" stroke-width="2.5" fill="none"/>
    <path d="M50 70l-10 2M51 75l-9 5" stroke="#3b2a24" stroke-width="2"/><ellipse cx="62" cy="69" rx="5" ry="3" fill="#f0a08a"/>
    <path d="M66 51l12-5M101 50l-10-4" stroke="#3b2a24" stroke-width="3.5"/>`),
  // Écloson têtu : une jeune créature encore à moitié dans sa coquille
  "ecloson-coquille": svg(`
    <g stroke="#3a2f38" stroke-width="4">
      <path d="M46 108l-6 12h16l4-9zM74 110l4 10h16l-8-13z" fill="#d98a3c"/>
      <path d="M30 84c0-20 14-32 34-32s34 12 34 32c0 18-12 28-34 28S30 102 30 84z" fill="#c9a37a"/>
      <path d="M26 78l12 8 10-10 14 12 14-12 12 10 14-8c2 22-12 36-38 36S24 100 26 78z" fill="#f4ead2"/>
      <path d="M36 48c0-18 12-28 28-28s28 10 28 28l-10-8-9 10-9-11-10 11-8-10z" fill="#f4ead2"/>
      <path d="M38 54c0-10 10-16 26-16s26 6 26 16-10 16-26 16-26-6-26-16z" fill="#dcbb93"/>
      <path d="M57 58h14l-7 9z" fill="#e8a03c"/>
    </g>
    ${eye(50, 52, "#6a4a2a", 5.6)}${eye(78, 52, "#6a4a2a", 5.6)}<path d="M41 42l13 5M87 42l-13 5" stroke="#3a2f38" stroke-width="4"/>
    <path d="M54 26l5 8M80 96l-7 9M42 98l6-6" stroke="#c98a45" stroke-width="3.5"/><path d="M92 90l5 7M34 62l5 4" stroke="#e05bd0" stroke-width="3"/>`),
  // Écloson cracheur : bec ouvert, gorge pleine
  "ecloson-cracheur": svg(`
    <g stroke="#26323f" stroke-width="4">
      <path d="M46 108l-6 12h16l4-9zM74 110l4 10h16l-8-13z" fill="#d98a3c"/>
      <path d="M32 82c0-22 12-38 32-38s34 16 34 38c0 18-12 30-34 30S32 100 32 82z" fill="#7fb8c4"/>
      <path d="M28 84l12 6 9-9 13 11 14-11 11 9 13-6c0 18-12 30-36 30S28 102 28 84z" fill="#f4ead2"/>
      <path d="M38 40c0-14 12-22 27-22s27 9 27 23c0 13-12 21-27 21S38 54 38 40z" fill="#9ccfd8"/>
      <path d="M42 26c4-12 12-16 24-16s18 6 22 16l-9-4-7 7-8-8-8 8-6-7z" fill="#f4ead2"/>
      <path d="M88 32l30-2-12 13 12 11-30-1c-6-5-6-16 0-21z" fill="#e8a03c"/><path d="M92 38h16l-5 5 5 5H92c-3-3-3-8 0-10z" fill="#8c2f3f"/>
    </g>
    ${eye(72, 34, "#2f6f86", 6)}<path d="M62 24l15 6" stroke="#26323f" stroke-width="4"/>
    <circle cx="120" cy="62" r="4.5" fill="#6fd0e8" stroke="#26323f" stroke-width="2.5"/>
    <path d="M48 98l6-7M78 96l6 8M54 14l4 7" stroke="#c98a45" stroke-width="3.5"/><path d="M40 70l6 5" stroke="#e05bd0" stroke-width="3"/>`),
  // Écloson couveur : il réchauffe les autres
  "ecloson-couveur": svg(`
    <g stroke="#2f3a28" stroke-width="4">
      <path d="M46 108l-6 12h16l4-9zM74 110l4 10h16l-8-13z" fill="#d98a3c"/>
      <path d="M34 62C16 58 6 70 8 88c12 6 24 2 30-8zM94 62c18-4 28 8 26 26-12 6-24 2-30-8z" fill="#8fb868"/>
      <path d="M30 80c0-20 14-34 34-34s34 14 34 34c0 20-12 32-34 32S30 100 30 80z" fill="#a6c97c"/>
      <path d="M42 86c0-10 8-16 22-16s22 6 22 16-8 18-22 18-22-8-22-18z" fill="#eef0c8"/>
      <path d="M40 42c0-14 10-22 24-22s24 8 24 22-10 20-24 20-24-6-24-20z" fill="#b8d88c"/>
      <path d="M38 36c2-18 12-26 26-26s24 8 26 26l-10-7-8 9-8-10-8 10-8-9z" fill="#f4ead2"/>
      <path d="M58 48h12l-6 8z" fill="#e8a03c"/>
      <ellipse cx="64" cy="90" rx="9" ry="12" fill="#ffd9a0"/>
    </g>
    <path d="M46 44c3-3 8-3 11 0M71 44c3-3 8-3 11 0" stroke="#2f3a28" stroke-width="4" fill="none"/><ellipse cx="46" cy="52" rx="4" ry="2.5" fill="#f0a08a"/><ellipse cx="82" cy="52" rx="4" ry="2.5" fill="#f0a08a"/>
    <path d="M56 16l4 8M61 84l4 6-3 6" stroke="#c98a45" stroke-width="3.5" fill="none"/><path d="M36 92l6 5" stroke="#e05bd0" stroke-width="3"/>`),
  // Le Veilleur Fêlé : gardien de pierre et de coquille, une lueur qui vacille à l'intérieur
  veilleur: svg(`<g transform="translate(5 3) scale(.92)">
    <g stroke="#1f1f2a" stroke-width="4">
      <path d="M36 98l-6 22h26l2-20zM72 100l2 20h26l-6-22z" fill="#5f6472"/>
      <path d="M24 58C8 60 0 78 4 100l-2 14 22 4 6-14c-2-14 0-26 8-34zM104 58c16 2 24 20 20 42l2 14-22 4-6-14c2-14 0-26-8-34z" fill="#737987"/>
      <path d="M22 74C22 34 38 6 64 6s42 28 42 68c0 24-16 36-42 36S22 98 22 74z" fill="#d9d2c0"/>
      <path d="M22 74c0-10 1-20 4-30l14 10 12-12 14 12 14-12 12 10 10-8c3 9 4 19 4 30 0 24-16 36-42 36S22 98 22 74z" fill="#8a90a0"/>
      <path d="M38 40c0-12 10-20 26-20s26 8 26 20c0 10-10 16-26 16s-26-6-26-16z" fill="#2a2636"/>
    </g>
    <ellipse cx="53" cy="38" rx="6" ry="7.5" fill="#ffe08a"/><ellipse cx="75" cy="38" rx="6" ry="7.5" fill="#ff9a4a"/><path d="M50 38h6M72 38h6" stroke="#2a2636" stroke-width="3"/>
    <path d="M66 6l-6 12 8 8M88 24l8 10-6 8M46 62l10 12-8 12 12 14M56 74l12 4M84 66l-6 14 10 8-6 14" stroke="#1f1f2a" stroke-width="4.5" fill="none"/><path d="M46 62l10 12-8 12 12 14M56 74l12 4M84 66l-6 14 10 8-6 14" stroke="#ffb060" stroke-width="2.2" fill="none"/>
    <path d="M12 84l8 4M116 84l-8 4M10 100l10 2M118 100l-10 2" stroke="#5f6472" stroke-width="4"/>
    <path d="M30 88c6 4 10 4 16 0M84 96c5 3 9 3 14 0" stroke="#6fa04c" stroke-width="5" fill="none"/><path d="M34 60l6 8M98 58l-5 8" stroke="#ec7fe0" stroke-width="3.5"/></g>`),
  // Vieux blaireau carrier, pioche sur l'épaule
  hask: svg(`
    <g stroke="#26222a" stroke-width="4">
      <path d="M92 118L112 40" stroke-width="10"/><path d="M92 118L112 40" stroke="#a8703f" stroke-width="5"/><path d="M88 44c8-14 26-18 38-8-8 0-14 4-18 12-6-2-12-4-20-4z" fill="#9aa0ae"/>
      <path d="M30 116c-6-26 4-48 30-48s36 20 32 48c-14 8-50 8-62 0z" fill="#6a6470"/><path d="M42 116c-2-18 4-30 18-30s22 10 20 30c-10 4-30 4-38 0z" fill="#2f2b34"/>
      <path d="M30 58c0-18 14-30 34-30 18 0 32 12 34 28 0 14-14 24-34 24S30 74 30 58z" fill="#f0ece4"/>
      <path d="M36 44c4-10 14-15 24-15-2 14-8 30-20 38-8-6-8-16-4-23zM74 30c10 2 18 8 22 18-2 8-8 14-16 18-6-10-8-24-6-36z" fill="#2f2b34"/>
      <path d="M34 38c-8-2-10-10-4-15 7-2 12 2 13 9zM88 34c2-8 9-10 14-5 2 7-2 12-9 13z" fill="#6a6470"/>
      <path d="M56 70c0-6 6-9 13-9s13 3 13 9-6 9-13 9-13-3-13-9z" fill="#fff"/>
      <path d="M30 84c18 10 46 10 62 0l2 10c-18 10-50 10-66 0z" fill="#8a5a34"/>
    </g>
    <path d="M63 64h12l-6 6z" fill="#26222a"/><path d="M62 74c4 3 9 3 13 0" stroke="#26222a" stroke-width="3" fill="none"/>
    <circle cx="50" cy="54" r="5" fill="#fff" stroke="#26222a" stroke-width="2.5"/><circle cx="51.5" cy="55" r="2.6" fill="#3f3a2a"/><circle cx="84" cy="53" r="5" fill="#fff" stroke="#26222a" stroke-width="2.5"/><circle cx="85" cy="54" r="2.6" fill="#3f3a2a"/>
    <path d="M42 46l12 3M92 45l-12 3" stroke="#f0ece4" stroke-width="5"/><path d="M34 64l-10 2M36 69l-9 5M94 62l10 1" stroke="#26222a" stroke-width="2"/>`),
  // Lièvre peintre, béret et taches de couleur, gardien de la statue
  leuvernis: svg(`
    <g stroke="#3b2a24" stroke-width="4">
      <path d="M50 46C36 34 26 16 32 5c12 2 25 18 29 36z" fill="#d8cfc4"/><path d="M45 36c-7-8-11-17-10-24 7 4 13 13 16 22z" fill="#f6cdb8"/>
      <path d="M66 42C62 24 68 6 80 3c8 9 5 27-3 40z" fill="#f4eee4"/><path d="M71 36c-1-11 2-20 8-25 3 7 1 17-3 25z" fill="#f6cdb8"/>
      <circle cx="26" cy="98" r="11" fill="#ffffff"/>
      <path d="M32 114c-4-24 6-42 28-42s34 18 30 42c-12 8-46 8-58 0z" fill="#f4eee4"/>
      <path d="M46 118c-3-18 3-32 16-32s18 14 14 32c-8 3-22 3-30 0z" fill="#ffffff"/>
      <path d="M36 62c0-15 13-25 31-25 19 0 32 11 32 26 0 14-13 23-32 23S36 77 36 62z" fill="#f4eee4"/>
      <path d="M66 72c0-8 8-12 17-12 10 0 17 4 16 10-2 9-10 15-20 15-8 0-13-6-13-13z" fill="#ffffff"/>
      <path d="M36 84c14 9 40 10 54 1l2 9c-16 9-44 8-58-1z" fill="#3f6fb0"/><path d="M44 92l-12 14 11 3 9-13z" fill="#2f5590"/>
      <path d="M36 118c0-7 7-9 13-7 5 2 6 7 4 9zM68 120c-1-7 5-10 12-9 6 1 9 6 8 9z" fill="#d8cfc4"/>
    </g>
    <g stroke="#3b2a24" stroke-width="4"><path d="M38 40c-6-14 12-24 32-22 18 0 32 8 28 20-4 8-14 6-28 6s-26 4-32-4z" fill="#c9483f"/><path d="M70 18l3-8" fill="none"/></g>
    <path d="M46 92c4 2 6 6 4 10M60 104c4-2 8 0 9 4M41 74l4 3" stroke="#ff8a3c" stroke-width="5"/><path d="M70 96c3 1 5 4 4 7M54 114l6 1" stroke="#4fb0e8" stroke-width="5"/><path d="M80 90l3 4" stroke="#ffd35c" stroke-width="6"/>
    <g stroke="#3b2a24" stroke-width="3.5"><path d="M96 112l18-42" stroke-width="9"/><path d="M96 112l18-42" stroke="#b9834f" stroke-width="4"/><path d="M110 72l8 4 6-16c-6-2-12 4-14 12z" fill="#ff5a3c"/></g>
    ${eye(74, 57, "#b8432f", 6)}${eye(94, 57, "#b8432f", 5.2)}
    <path d="M85 66l7 0-3 4z" fill="#c9677a" stroke="#3b2a24" stroke-width="2.5"/><path d="M89 71v4M82 77c3 2 5 1 7-2 2 3 4 4 7 2" stroke="#3b2a24" stroke-width="2.5" fill="none"/>
    <path d="M50 70l-10 2M51 75l-9 5" stroke="#3b2a24" stroke-width="2"/><ellipse cx="62" cy="69" rx="5" ry="3" fill="#f0a08a"/>`),
  // Fleur de cire, une flamme au cœur
  suiflore: svg(`
    <g stroke="#3a1f26" stroke-width="4">
      <path d="M50 104l-9 16M66 106v15M80 104l9 16" fill="none" stroke="#7c9a4a" stroke-width="7"/>
      <path d="M44 78c-3 14 4 28 21 28s25-14 21-28c-3 6-6 8-10 8-3-4-6-6-11-6s-8 2-11 6c-4 0-7-2-10-8z" fill="#f6e6c4"/>
      <path d="M40 58C22 60 10 50 13 38c14-3 26 4 33 14zM88 58c18 2 30-8 27-20-14-3-26 4-33 14zM46 78C32 90 18 88 14 78c8-12 20-14 32-8zM84 78c14 12 28 10 32 0-8-12-20-14-32-8z" fill="#f08a3c"/>
      <path d="M52 40C40 28 40 14 50 8c12 5 16 18 13 30zM77 40c12-12 12-26 2-32-12 5-16 18-13 30z" fill="#ffb347"/>
      <circle cx="65" cy="60" r="27" fill="#fbeecd"/>
      <path d="M42 48c3 10 7 9 9 3 3 10 8 9 10 1 3 9 8 9 10 0 3 9 8 8 10-1 2 4 5 3 7-3-4-10-13-16-23-16s-19 6-23 16z" fill="#fff8e6"/>
    </g>
    <path d="M65 34c-9-6-8-15-1-24 1 6 4 7 6 12 3 5 1 10-5 12z" fill="#ff6a3d" stroke="#3a1f26" stroke-width="3.5"/><path d="M65 32c-4-3-3-7 0-11 3 4 4 8 0 11z" fill="#ffe08a"/>
    ${eye(55, 64, "#d1452f", 5.6)}${eye(76, 64, "#d1452f", 5.6)}<path d="M47 55l12 4M85 55l-12 4" stroke="#3a1f26" stroke-width="4"/>
    <path d="M59 76c4 4 9 4 13 0" stroke="#3a1f26" stroke-width="3" fill="none"/><path d="M50 92v7M80 90v8" stroke="#e05bd0" stroke-width="3.5"/>`),
  // Ours dévoré par les ronces, ancien gardien de la forêt
  roncours: svg(`
    <g stroke="#1f1a24" stroke-width="4">
      <path d="M20 92l-4 26h22l4-20zM48 98l-1 20h20l1-20zM86 96l4 22h21l-2-28z" fill="#4a3a36"/>
      <path d="M12 82c-2-28 18-48 46-50 32-2 54 16 54 42 0 22-18 32-50 32S14 102 12 82z" fill="#6b5348"/>
      <path d="M12 74C8 58 14 46 24 40c6 8 8 16 4 26 2-16 8-28 20-33 7 9 8 19 2 31 3-15 10-27 22-31 8 8 9 18 3 30 6-12 13-18 21-18 5 8 5 16-1 24-16-6-60-6-83 5z" fill="#4f7d3f"/>
      <path d="M22 44l-6-14 13 9M46 35l0-18 10 16M72 33l7-17 6 19" fill="#a6db6a"/>
      <path d="M72 66c0-18 14-28 30-26 14 1 22 12 22 26 0 15-11 25-26 25S72 82 72 66z" fill="#7a5f52"/>
      <path d="M76 46c-7-3-9-12-4-17 7-1 13 4 14 11zM108 41c1-8 8-12 14-9 3 6-1 13-7 16z" fill="#6b5348"/>
      <path d="M96 76c0-7 8-11 16-11s14 4 13 10c-1 8-7 13-15 13s-14-5-14-12z" fill="#b79a84"/>
      <path d="M80 36c8-12 22-16 36-10M84 41c-4-9-3-18 4-25M108 28c2-8 8-13 15-14" fill="none" stroke="#3f6a33" stroke-width="6"/>
    </g>
    <path d="M90 25l-5-7M100 23l1-9M88 18l-7 1M119 19l1-8" stroke="#a6db6a" stroke-width="4"/>
    <path d="M30 82l7 10-5 9M56 84l8 8-3 10M40 60l6 8" stroke="#ec7fe0" stroke-width="3.5" fill="none"/>
    <path d="M24 56l-9-24 18 14z" fill="#b04ad0" stroke="#1f1a24" stroke-width="3.5"/><path d="M52 44l3-26 12 24z" fill="#d07cf0" stroke="#1f1a24" stroke-width="3.5"/>
    <circle cx="94" cy="60" r="6.5" fill="#ffe9ff" stroke="#1f1a24" stroke-width="3"/><circle cx="96" cy="61" r="3.4" fill="#c42fb0"/><circle cx="114" cy="59" r="6" fill="#ffe9ff" stroke="#1f1a24" stroke-width="3"/><circle cx="116" cy="60" r="3.2" fill="#c42fb0"/>
    <path d="M84 50l16 5M124 49l-14 5" stroke="#1f1a24" stroke-width="5"/>
    <path d="M109 67h9l-4 5z" fill="#1f1a24"/><path d="M101 80c7 4 15 3 21-2" stroke="#1f1a24" stroke-width="3" fill="none"/><path d="M104 80l3 6 3-5zM114 81l3 5 3-7z" fill="#fff" stroke="#1f1a24" stroke-width="1.5"/>`),
  // Capsule de voyage, portrait pour les dialogues
  capsule: svg(`<g stroke="#231a2e" stroke-width="4"><path d="M18 104h92l6 14H12z" fill="#8a8494"/><path d="M28 104V56a36 40 0 0 1 72 0v48z" fill="#8fe0e6" fill-opacity=".85"/><path d="M28 78h72v10H28z" fill="#d9a441"/><path d="M46 104V60a18 22 0 0 1 36 0v44z" fill="#2c4a66"/><path d="M50 14h28l-6 9H56z" fill="#d9a441"/></g><path d="M38 72c-1-16 4-28 14-34" stroke="#fff" stroke-width="6" fill="none"/><path d="M64 58c8 9 8 22 0 32-8-10-8-23 0-32z" fill="#ffd35c"/>`),
  // Pie marchande, sacoche en bandoulière et pièce au bec
  jacasse: svg(`
    <g stroke="#1b2030" stroke-width="4">
      <path d="M34 84L6 104l4 10 34-14z" fill="#2f5f86"/><path d="M34 90L12 116l12 4 28-20z" fill="#27324a"/>
      <path d="M52 108v12M70 108v12M46 121h12M64 121h12" fill="none" stroke="#b9772f"/>
      <path d="M30 82c2-24 16-36 34-36 20 0 32 16 30 36-2 18-14 28-32 28S28 100 30 82z" fill="#27324a"/>
      <path d="M58 106c-6-14-2-32 12-40 14 4 24 12 22 24-3 12-14 20-34 16z" fill="#f4f1e8"/>
      <path d="M30 82c0-16 10-26 24-26 6 14 2 34-18 42-4-4-6-9-6-16z" fill="#3f86b0"/>
      <path d="M52 40c0-16 11-26 25-26s23 11 23 24-10 23-24 23-24-9-24-21z" fill="#27324a"/>
      <path d="M58 20c-2-7 1-12 7-14 0 5 3 8 8 9" fill="#27324a"/>
      <path d="M97 32l19 7-18 8z" fill="#e8a03c"/>
      <circle cx="117" cy="46" r="8" fill="#ffd35c"/>
      <path d="M44 62l44 34" stroke="#1b2030" stroke-width="9"/><path d="M44 62l44 34" stroke="#b9772f" stroke-width="4"/>
      <path d="M72 90h30v22H72z" fill="#c98a45"/><path d="M72 90h30l-5 11H77z" fill="#a86c30"/>
    </g>
    <circle cx="87" cy="101" r="3" fill="#ffd35c" stroke="#1b2030" stroke-width="2"/>
    ${eye(83, 35, "#c98a1f", 6.5)}<path d="M35 78c6 1 11-1 16-6M35 88c6 0 11-2 15-7" stroke="#1b2030" stroke-width="2.5" fill="none"/>
    <path d="M114 46h6" stroke="#a8741c" stroke-width="2.5"/>`),
  // Vieille tortue moussue, un petit temple sur le dos
  ormeau: svg(`
    <g stroke="#2b2a22" stroke-width="4">
      <path d="M24 96l-8 18h20l4-14zM84 98l4 16h19l-6-20z" fill="#8f9a5e"/>
      <path d="M12 92C4 92 4 98 6 102l14-2z" fill="#8f9a5e"/>
      <path d="M12 94c0-30 20-48 46-48s44 18 44 48c-10 12-80 12-90 0z" fill="#7a5c40"/>
      <path d="M14 82c4-24 22-38 44-38s38 14 42 36c-6-4-10 4-16 0s-10 6-17 1-11 6-18 1-11 5-17 1-10 4-18-1z" fill="#6fa04c"/>
    </g>
    <path d="M30 92l8-10h14l6 10M66 92l7-10h12l5 9" stroke="#2b2a22" stroke-width="3" fill="none"/>
    <g stroke="#2b2a22" stroke-width="3">
      <path d="M32 48V28h44v20z" fill="#e9e2d0"/><path d="M27 29L54 9l27 20z" fill="#d9a441"/><path d="M48 48V36a6 6 0 0 1 12 0v12z" fill="#3b2c4d"/><path d="M38 30v18M70 30v18" stroke="#b9ae97"/>
    </g>
    <circle cx="26" cy="58" r="4" fill="#ffc2d4"/><circle cx="82" cy="60" r="4" fill="#fff6e0"/><circle cx="40" cy="68" r="3" fill="#ffd35c"/>
    <g stroke="#2b2a22" stroke-width="4">
      <path d="M92 88c-2-14 4-28 16-30 12-1 18 9 17 20-1 13-12 20-24 18z" fill="#a9b36f"/>
      <path d="M99 93c4 6 5 14 2 21 7-2 13-9 14-20z" fill="#f2efe2"/>
    </g>
    <path d="M100 66c4-5 9-5 12-2M115 63c3-2 6-1 8 1" stroke="#f2efe2" stroke-width="5"/>
    <path d="M102 74q4 3 8 0M115 73q3 3 7 0" stroke="#2b2a22" stroke-width="3" fill="none"/><path d="M104 86c5 3 11 2 16-2" stroke="#2b2a22" stroke-width="3" fill="none"/>`),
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

// Les jeunes ont le dessin des adultes, affiché en plus petit.
SVGS["jeune-epineux"] = SVGS.epineux!;
SVGS["jeune-crapierre"] = SVGS.crapierre!;

/** Vrais dessins : l'image de portrait, et une version aux traits épaissis pour le plateau. */
const DRAWINGS: Record<string, { portrait: string; board: string }> = { cendrel: { portrait: kelly, board: kellyBoard } };

/** Fiole de soin, plus haute pour la grande potion. */
export const itemArt = (big: boolean) => svg(`<g stroke="#3a1c33" stroke-width="5"><path d="M52 ${big ? 12 : 30}h24v${big ? 26 : 20}l${big ? "22 30a34 34 0 0 1-68 0" : "16 22a28 28 0 1 1-56 0"}z" fill="#dff3f0"/><path d="M${big ? "33 66h62c6 22-6 46-31 46S27 88 33 66z" : "37 74h54c4 18-8 30-27 30S33 92 37 74z"}" fill="#f0567a"/><path d="M48 ${big ? 4 : 20}h32v13H48z" fill="#b9834f"/></g><path d="M64 ${big ? 76 : 78}v18M55 ${big ? 85 : 87}h18" stroke="#fff" stroke-width="6"/>`);
export const berryArt = svg(`<path d="M64 40c-2-12 6-22 18-26" stroke="#2c5a2c" stroke-width="7" fill="none"/><path d="M66 36c-16-14-32-10-38 0 12 10 28 10 38 0z" fill="#6fba4e" stroke="#2c5a2c" stroke-width="4"/><circle cx="64" cy="74" r="36" fill="#7a5bd6" stroke="#2f1f5c" stroke-width="5"/><path d="M44 66c2-9 9-14 17-15" stroke="#cdbcff" stroke-width="7" fill="none"/>`);
export const coinArt = svg(`<circle cx="64" cy="64" r="50" fill="#ffd35c" stroke="#7a5212" stroke-width="7"/><circle cx="64" cy="64" r="34" fill="none" stroke="#c98f1f" stroke-width="6"/><path d="M64 46v36" stroke="#7a5212" stroke-width="9"/>`);

/** Taille par rapport à un monstre ordinaire. */
export const SCALE: Record<string, number> = { cendrel: 1.2, "jeune-epineux": 0.76, "jeune-crapierre": 0.76, roncours: 1.75, herombre: 1.7, taupinacle: 1.75, magmastodonte: 1.85, scorille: 1.15, veilleur: 1.8, "ecloson-coquille": 0.86, "ecloson-cracheur": 0.86, "ecloson-couveur": 0.86 };

export const SPRITE_IDS = [...Object.keys(DRAWINGS), ...Object.keys(SVGS)];
const svgUrl = (id: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SVGS[id] ?? SVGS.epineux!)}`;
export const spriteUrl = (id: string) => DRAWINGS[id]?.portrait ?? svgUrl(id);
export const boardSpriteUrl = (id: string) => DRAWINGS[id]?.board ?? svgUrl(id);
/** Gemme taillée, à la couleur de sa caractéristique. */
const GEM: Record<Stat, [string, string, string]> = { vitality: ["#f0567a", "#ffa3b5", "#8c1f3f"], power: ["#ff8a3c", "#ffc98a", "#8a3a10"], initiative: ["#ffd35c", "#fff0b8", "#8a6410"], resistance: ["#4fb0e8", "#b5e4ff", "#1c4f7a"] };
export const gemArt = (stat: Stat, points = 1) => { const [mid, light, dark] = GEM[stat]; return svg(`${points > 1 ? `<path d="M64 0v14M16 12l10 12M112 12L102 24M4 34l12 5M124 34l-12 5" stroke="#fff6c8" stroke-width="7"/>` : ""}<path d="M36 22h56l26 34-54 58L10 56z" fill="${mid}" stroke="${dark}" stroke-width="7"/><path d="M36 22l-6 34 34 58 34-58-6-34-28 34z" fill="${light}" fill-opacity=".55"/><path d="M10 56h108M36 22l-6 34 34 58 34-58-6-34M36 22l28 34 28-34" stroke="${dark}" stroke-width="4" fill="none"/>`); };
/** Objets de quête : une écaille, ou l'écrin volé. */
export const lootArt = (name: string) => name.startsWith("Écaille")
  ? svg(`<path d="M64 12c30 12 46 32 44 58-2 24-20 40-44 46-24-6-42-22-44-46-2-26 14-46 44-58z" fill="${name.includes("Joncaille") ? "#7db356" : name.includes("Vasille") ? "#c4734a" : "#4db6b4"}" stroke="#1f2b33" stroke-width="7"/><path d="M64 30v70M44 46c-2 20 4 36 14 48M84 46c2 20-4 36-14 48" stroke="#1f2b33" stroke-opacity=".45" stroke-width="5" fill="none"/><path d="M38 50c4-10 10-17 19-22" stroke="#fff" stroke-opacity=".7" stroke-width="7" fill="none"/>`)
  : svg(`<g stroke="#2a1a33" stroke-width="6"><path d="M16 58h96v50H16z" fill="#7a4f9c"/><path d="M16 58c0-26 18-38 48-38s48 12 48 38z" fill="#9a6cc0"/><path d="M52 50h24v24H52z" fill="#ffd35c"/></g><path d="M64 57v9" stroke="#2a1a33" stroke-width="6"/><path d="M30 46c4-8 10-12 18-14" stroke="#fff" stroke-opacity=".6" stroke-width="6" fill="none"/>`);
/** Minerais bruts. */
const ORE: Record<string, [string, string]> = { fer: ["#c9785a", "#f0b090"], cuivre: ["#4fae94", "#a8e4cf"], quartz: ["#bfe4fa", "#ffffff"], cristal: ["#8f6cf0", "#d9c8ff"] };
export const oreArt = (id: string) => { const [mid, light] = ORE[id] ?? ORE.fer!; return id === "quartz" || id === "cristal"
  ? svg(`<g stroke="#241c30" stroke-width="6"><path d="M22 112L12 68l18-22 18 24 4 42z" fill="${mid}"/><path d="M44 112L42 38l24-30 24 32-4 72z" fill="${mid}"/><path d="M84 112l4-48 16-16 14 24-10 40z" fill="${mid}"/><path d="M42 38l24-30-2 104H44z" fill="${light}"/></g><path d="M30 60l-4 30M100 62l-2 30" stroke="${light}" stroke-width="6"/>`)
  : svg(`<g stroke="#241c30" stroke-width="6"><path d="M10 84l16-42 34-24 40 14 20 42-20 34-60 6z" fill="#77727f"/><path d="M26 42l34-24 40 14-30 22z" fill="#9a95a3"/></g><path d="M34 74l14-14 12 12-10 16zM72 66l18-8 10 16-16 10zM60 98l12-8 12 8-10 10z" fill="${mid}" stroke="#241c30" stroke-width="4"/><path d="M42 72l6-6M82 68l8-4M66 97l6-3" stroke="${light}" stroke-width="5"/>`); };
/** Emblème d'un talent, à la couleur de son élément. */
const EMBLEM: Record<string, [string, string, string]> = {
  feu: ["#ff7a3c", "#ffe08a", "M64 14c20 18 34 34 34 56a34 34 0 0 1-68 0c0-14 8-22 14-32 4 8 8 10 12 10 4-10 2-22 8-34z"], eau: ["#4fb0e8", "#d6f3ff", "M64 14c18 24 34 42 34 60a34 34 0 0 1-68 0c0-18 16-36 34-60z"],
  plante: ["#6fba4e", "#dff5b8", "M104 20c6 46-14 84-52 84-18 0-30-12-30-28 0-34 40-46 82-56zM30 112c10-24 26-42 46-56"], roche: ["#b9a07c", "#f4e6d0", "M20 92l12-42 24-28 34 10 20 36-8 34-46 8z"],
};
export const talentArt = (element: string) => { const [mid, light, path] = EMBLEM[element]!; return svg(`<circle cx="64" cy="64" r="60" fill="#1a1224" stroke="${light}" stroke-width="5"/><g transform="translate(12 12) scale(.81)"><path d="${path}" fill="${mid}" stroke="${light}" stroke-width="7"/></g>`); };
