import { exec } from "node:child_process";
import { networkInterfaces } from "node:os";
import { PORT } from "@mmo/protocol";
import { createGameServer, servedVersion } from "./app.ts";
import { storeFromEnv } from "./store.ts";

const port = Number(process.env.PORT ?? PORT);
const store = storeFromEnv();
await createGameServer(undefined, undefined, servedVersion(), store).listen(port);
const local = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === "IPv4" && !n.internal).map((n) => n!.address);
console.log(`\nMMOFUS est lancé. Garde cette fenêtre ouverte.\n\n  Sur cet ordinateur :   http://localhost:${port}`);
for (const ip of local) console.log(`  Sur le même réseau :   http://${ip}:${port}`);
console.log(store.durable ? "\nSauvegarde : Supabase." : "\nSauvegarde : aucune. Les personnages seront perdus à l'arrêt du serveur.");
console.log("\nPour arrêter : Ctrl + C\n");

// jouer.bat demande d'ouvrir la page dès que le serveur répond.
if (process.env.MMOFUS_OUVRIR && process.platform === "win32") exec(`start "" "http://localhost:${port}"`);
