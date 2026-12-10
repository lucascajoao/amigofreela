// Tema "papel" (claro, o padrão para todos) ou "noite" (escuro, se a pessoa escolher).
import { useEffect, useState } from "react";

const CHAVE = "amigofreela-tema";

function aplicar(escolha) {
  const tema = escolha === "noite" ? "noite" : "papel";
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema === "noite" ? "#15110d" : "#f4ecdf");
}

export function useTema() {
  const [escolha, setEscolha] = useState(() => {
    try { return localStorage.getItem(CHAVE) === "noite" ? "noite" : "papel"; } catch { return "papel"; }
  });
  useEffect(() => {
    aplicar(escolha);
    try { localStorage.setItem(CHAVE, escolha); } catch { /* modo anônimo */ }
  }, [escolha]);
  return [escolha, setEscolha];
}
