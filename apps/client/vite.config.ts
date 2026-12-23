import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));

// `build` : le jeu en ligne, servi par le serveur. `build --mode demo` : le combat solo en une page autonome.
export default defineConfig(({ mode }) => mode === "demo"
  ? { plugins: [viteSingleFile()], build: { outDir: "dist-demo", chunkSizeWarningLimit: 4000, rollupOptions: { input: page("combat.html") } } }
  : { build: { chunkSizeWarningLimit: 4000, rollupOptions: { input: [page("index.html"), page("combat.html")] } } });
