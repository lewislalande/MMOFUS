import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));

/** Chaque construction porte un numéro. Le serveur refuse une page restée ouverte avec un ancien numéro. */
const version = {
  name: "mmofus-version",
  transformIndexHtml: (html: string) => html.replace("</title>", `</title>\n<meta name="mmofus-version" content="${Date.now().toString(36)}">`),
};

// `build` : le jeu en ligne, servi par le serveur. `build --mode demo` : le combat solo en une page autonome.
export default defineConfig(({ mode }) => mode === "demo"
  ? { plugins: [viteSingleFile()], build: { outDir: "dist-demo", chunkSizeWarningLimit: 4000, rollupOptions: { input: page("combat.html") } } }
  : { plugins: [version], build: { chunkSizeWarningLimit: 4000, rollupOptions: { input: [page("index.html"), page("combat.html"), page("essai.html")] } } });
