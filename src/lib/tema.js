// Tema "noite" (escuro) ou "papel" (claro). "auto" segue o celular.
import { useEffect, useState } from "react";

const CHAVE = "amigofreela-tema";

function aplicar(escolha) {
  const escuro = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;
  const tema = escolha === "auto" ? (escuro ? "noite" : "papel") : escolha;
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema === "noite" ? "#15110d" : "#f4ecdf");
}

export function useTema() {
  const [escolha, setEscolha] = useState(() => {
    try { return localStorage.getItem(CHAVE) || "auto"; } catch { return "auto"; }
  });
  useEffect(() => {
    aplicar(escolha);
    try { localStorage.setItem(CHAVE, escolha); } catch { /* modo anônimo */ }
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const mudou = () => escolha === "auto" && aplicar("auto");
    mq?.addEventListener?.("change", mudou);
    return () => mq?.removeEventListener?.("change", mudou);
  }, [escolha]);
  return [escolha, setEscolha];
}
