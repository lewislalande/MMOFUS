/** Dessins provisoires originaux. Pour les remplacer, il suffit de changer l'image associée à l'identifiant. */
const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 128 128" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

const eye = (x: number, y: number, iris: string, r = 6) =>
  `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.25}" fill="#fff" stroke="#1d1a2b" stroke-width="2.5"/><ellipse cx="${x + 1}" cy="${y + 1}" rx="${r * 0.62}" ry="${r * 0.9}" fill="${iris}"/><circle cx="${x + 2.4}" cy="${y - 2}" r="${r * 0.28}" fill="#fff"/>`;

export const SPRITES: Record<string, string> = {
  // Petit singe de feu, redessiné d'après le croquis du créateur du jeu
  cendrel: svg(`
    <g transform="translate(11 -10.6) scale(.067)" stroke="#3a1420" stroke-width="28">
      <path d="M1000 1445C1100 1415 1180 1420 1230 1470S1290 1560 1295 1620" fill="none" stroke-width="82"/><path d="M990 1448C1100 1415 1180 1420 1230 1470S1290 1560 1295 1625" fill="none" stroke="#c9432f" stroke-width="32"/>
      <path d="M1280 1590C1240 1640 1230 1700 1265 1745 1310 1790 1380 1790 1430 1745 1460 1700 1490 1680 1515 1695L1525 1765 1600 1755 1552 1738 1570 1660C1540 1620 1510 1620 1495 1580 1460 1530 1400 1530 1370 1580 1350 1600 1330 1605 1305 1600z" fill="#ff8a2e"/>
      <path d="M640 1755L638 1835 610 1840C570 1810 550 1840 540 1850 500 1850 470 1900 490 1920L560 1920C650 1910 710 1910 730 1870L738 1810 725 1800 725 1740zM865 1750C850 1800 830 1845 800 1850 785 1880 800 1915 830 1915L930 1915C970 1910 975 1880 970 1850L960 1740z" fill="#c9432f"/>
      <path d="M515 1915C510 1890 525 1878 542 1885M548 1915C542 1895 550 1880 565 1882M838 1910C825 1870 845 1850 870 1852M910 1855C925 1870 925 1895 912 1912" fill="none" stroke-width="18"/>
      <path d="M640 1145L490 1290 540 1330 625 1240zM925 1135L1085 1285 1040 1335 920 1215z" fill="#c9432f"/>
      <path d="M670 1130C620 1160 605 1190 615 1230L645 1330C630 1380 590 1430 595 1500L640 1600C740 1640 830 1640 930 1600L1002 1470C985 1400 930 1370 910 1330L905 1200 925 1130z" fill="#c9432f"/>
      <circle cx="783" cy="1525" r="92" fill="#ffe3b8"/>
      <path d="M772 1508C780 1490 805 1500 800 1520 792 1545 755 1540 752 1510 752 1470 810 1465 825 1500 840 1560 780 1575 740 1555" fill="none" stroke="#c9432f" stroke-width="18"/>
      <path d="M598 1530L552 1440 545 1590 525 1570C530 1660 580 1740 680 1775 740 1740 765 1690 765 1622L700 1590 692 1555 650 1550 655 1590zM820 1615C830 1690 860 1740 890 1765 960 1760 1030 1720 1055 1650L1022 1648 1058 1460 944 1580 940 1522 870 1580z" fill="#ff8a2e"/>
      <path d="M670 1130C600 1160 600 1200 620 1250L660 1325 682 1270 785 1395 835 1258 868 1315 905 1200 932 1225 940 1180 910 1130z" fill="#ff8a2e"/>
      <path d="M420 1335L320 1328C280 1350 240 1420 243 1470 250 1510 290 1510 315 1490 350 1450 390 1440 408 1450L412 1520C425 1545 440 1530 450 1505L487 1410zM1130 1250C1200 1250 1290 1260 1308 1290L1325 1335C1370 1365 1375 1390 1345 1400 1280 1395 1200 1370 1170 1410 1165 1460 1160 1490 1145 1480 1120 1460 1110 1410 1085 1380z" fill="#ffe3b8"/>
      <path d="M318 1368C290 1385 275 1410 268 1440M318 1415C295 1430 280 1455 272 1485M1210 1298L1300 1305M1225 1345L1320 1350" fill="none" stroke-width="16"/>
      <circle cx="492" cy="1340" r="72" fill="#ffc83d"/><circle cx="1075" cy="1312" r="68" fill="#ffc83d"/>
      <path d="M540 870L525 820 498 718 545 750 500 640 465 545 510 575 690 560 845 440 850 495 905 480 1060 470 1135 405C1165 500 1160 590 1145 670L1197 615C1195 700 1180 740 1155 775L1180 778 1085 880z" fill="#e85a2a"/>
      <path d="M545 870C510 795 460 790 450 850 440 930 490 1040 560 1062L620 1060zM1075 870C1110 805 1190 770 1215 830 1240 930 1180 1060 1080 1070 1040 1070 1015 1045 1000 1030z" fill="#c9432f"/>
      <path d="M555 760C540 850 540 1000 575 1065 640 1130 730 1152 810 1150 900 1145 970 1090 1015 1045 1070 1000 1100 880 1085 790L1010 650 600 640z" fill="#c9432f"/>
      <path d="M556 942C595 930 605 960 612 990L680 968 685 900C715 835 795 835 822 900L830 985C880 1010 940 1010 945 930 990 915 1022 950 1018 1000L1015 1045C970 1090 900 1145 810 1150 730 1152 640 1130 575 1065z" fill="#ffe3b8" stroke-width="20"/>
      <path d="M690 560L845 440 850 495 905 480 860 560 825 690 790 560 712 665z" fill="#ff8a2e"/>
      <path d="M605 745C540 710 500 640 480 575L505 580C540 520 580 470 632 420L640 340C660 300 700 285 772 253L695 325C710 380 715 420 700 442L648 475C700 540 710 620 685 680zM925 748C850 720 815 670 802 590 820 540 850 500 905 480L905 440 980 410 988 350C1010 320 1050 320 1105 297L1030 345 1060 470 1010 490C1070 540 1090 600 1050 670z" fill="#ff8a2e"/>
      <g fill="#ffd94a" stroke="none">
        <path d="M605 512C560 560 562 600 565 640L542 660C570 705 620 712 655 680 682 640 660 590 605 512zM960 528C988 580 990 620 955 660L972 690C940 712 910 712 888 685L910 650C880 610 900 590 935 580zM650 1718C615 1705 608 1660 625 1618L655 1665 690 1630C722 1670 710 1710 650 1718zM880 1655L892 1602 930 1625 988 1605 975 1660 992 1682 910 1718zM1462 1648C1380 1630 1310 1650 1310 1700 1320 1745 1380 1750 1410 1700z"/>
      </g>
      <g fill="#f08a6a" stroke="none"><ellipse cx="522" cy="945" rx="24" ry="54" transform="rotate(-14 522 945)"/><ellipse cx="1112" cy="950" rx="38" ry="66" transform="rotate(24 1112 950)"/></g>
      <g stroke-width="18">
        <path d="M612 996C585 930 620 845 652 845 692 860 682 930 676 970zM825 985C812 880 850 838 882 840 932 850 942 950 930 1002 900 1012 860 1000 825 985z" fill="#fff"/>
        <g fill="#3a1420" stroke="none"><ellipse cx="652" cy="918" rx="27" ry="48"/><ellipse cx="870" cy="920" rx="42" ry="62"/></g>
        <path d="M637 945q14 18 28 0M845 955q25 26 48 0" stroke="#ff8a2e" stroke-width="16" fill="none"/>
        <g fill="#fff" stroke="none"><circle cx="661" cy="893" r="11"/><circle cx="890" cy="892" r="17"/></g>
        <g fill="#ffd94a" stroke-width="14"><ellipse cx="683" cy="815" rx="22" ry="31" transform="rotate(-28 683 815)"/><ellipse cx="835" cy="808" rx="22" ry="32" transform="rotate(28 835 808)"/></g>
        <path d="M680 1000C700 960 720 950 740 955 775 970 788 980 780 1008 760 1020 750 1003 735 1015 720 1003 700 1022 680 1000z" fill="#a3303a"/>
        <path d="M700 1088C700 1140 764 1140 764 1090z" fill="#ff8fa0" stroke-width="12"/>
        <path d="M645 1062C690 1108 760 1090 800 1092 840 1090 865 1080 873 1060" fill="none"/>
      </g>
    </g>`),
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

export const spriteUrl = (id: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SPRITES[id] ?? SPRITES.epineux!)}`;
