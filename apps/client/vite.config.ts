import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Une seule page HTML autonome : elle s'ouvre et se partage sans serveur.
export default defineConfig({ plugins: [viteSingleFile()], build: { chunkSizeWarningLimit: 4000 } });
