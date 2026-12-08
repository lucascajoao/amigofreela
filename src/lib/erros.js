// Aviso automático de erros: quando algo quebra no app, manda um registro curto
// para a tabela "erros" (só o administrador lê). Sem dados dos projetos:
// só a mensagem técnica, a tela, a versão e o aparelho.
import { relatarErro } from "./api.js";

let sbAtual = null;
const enviados = new Set();
const MAX_POR_SESSAO = 10;
// Erros que não são do app (internet caindo, extensões do navegador, etc.).
const IGNORAR = /ResizeObserver|^Script error\.?$|Load failed|Failed to fetch|NetworkError|network|Sem conexão|chrome-extension|moz-extension/i;

export function configurarRelatoErros(sb) { sbAtual = sb; }

export function relatar(erro, extra = "") {
  const mensagem = String(erro?.message || erro || "").slice(0, 500);
  if (!sbAtual || !mensagem || IGNORAR.test(mensagem) || IGNORAR.test(erro?.stack || "")) return;
  if (enviados.has(mensagem) || enviados.size >= MAX_POR_SESSAO) return;
  enviados.add(mensagem);
  const detalhe = [erro?.code && `código: ${erro.code}`, erro?.details, erro?.hint, extra, erro?.stack].filter(Boolean).join("\n");
  const tela = typeof window !== "undefined" ? window.location.hash || window.location.pathname : "";
  relatarErro(sbAtual, { mensagem, detalhe, tela }).catch(() => {});
}

let instalado = false;
export function instalarRelatoErros() {
  if (instalado || typeof window === "undefined") return;
  instalado = true;
  window.addEventListener("error", (e) => relatar(e.error || e.message));
  window.addEventListener("unhandledrejection", (e) => relatar(e.reason));
}

// Só para os testes.
export function _zerarRelatoErros() { enviados.clear(); sbAtual = null; }
