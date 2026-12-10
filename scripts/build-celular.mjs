// Monta a versão do app para o celular (Capacitor) na pasta dist-celular/.
// Mesmo app do site; a página principal vira index.html na raiz.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { copyFileSync, renameSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const raiz = resolve(import.meta.dirname, "..");
const temp = resolve(raiz, "celular.html");
copyFileSync(resolve(raiz, "app/index.html"), temp);
try {
  await build({
    root: raiz,
    configFile: false,
    plugins: [react()],
    define: { __VERSAO__: JSON.stringify(JSON.parse(readFileSync(resolve(raiz, "package.json"), "utf8")).version) },
    build: { outDir: "dist-celular", emptyOutDir: true, rollupOptions: { input: { celular: temp } } },
  });
  renameSync(resolve(raiz, "dist-celular/celular.html"), resolve(raiz, "dist-celular/index.html"));
  rmSync(resolve(raiz, "dist-celular/app"), { recursive: true, force: true }); // service worker é só do site
} finally {
  rmSync(temp, { force: true });
}
