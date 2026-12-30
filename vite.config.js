import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// Duas páginas: o site (amigofreela.com.br) e o app (amigofreela.com.br/app).
export default defineConfig({
  plugins: [react()],
  define: { __VERSAO__: JSON.stringify(version) },
  build: {
    target: "esnext",
    rollupOptions: {
      input: {
        site: resolve(import.meta.dirname, "index.html"),
        app: resolve(import.meta.dirname, "app/index.html"),
        seguranca: resolve(import.meta.dirname, "seguranca/index.html"),
        demo: resolve(import.meta.dirname, "dev/demo.html"),
        gravar: resolve(import.meta.dirname, "dev/gravar.html"),
        celular: resolve(import.meta.dirname, "dev/celular.html"),
      },
    },
  },
  test: {
    environment: "jsdom",
  },
});
