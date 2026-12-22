// Contagem de visitas da Vercel (Web Analytics): sem cookies e sem identificar ninguém.
// O script vem do próprio domínio (/_vercel/insights), então a política de segurança continua igual.
// Só roda no site publicado; no app de celular e nos testes, não faz nada.
import { inject } from "@vercel/analytics";
import { noCelular } from "./plataforma.js";

const PARAMS_DE_ORIGEM = /^(ref|utm_[a-z]+)$/;

// Tira do endereço tudo que possa apontar para alguém: IDs de projeto, cliente ou nota
// nas telas do app (#/projeto/ID vira #/projeto) e parâmetros que não sejam de origem.
export function enderecoSemDetalhes(url) {
  try {
    const u = new URL(url);
    const busca = new URLSearchParams();
    for (const [k, v] of u.searchParams) if (PARAMS_DE_ORIGEM.test(k)) busca.set(k, v);
    const tela = u.hash.replace(/^#\/?/, "").split(/[/?]/)[0];
    u.search = busca.toString();
    u.hash = tela ? `/${tela}` : "";
    return u.toString();
  } catch {
    return null;
  }
}

export function ligarContagemDeVisitas() {
  if (!import.meta.env.PROD || noCelular()) return;
  try {
    inject({
      mode: "production",
      beforeSend: (evento) => {
        const url = enderecoSemDetalhes(evento.url);
        return url ? { ...evento, url } : null;
      },
    });
  } catch { /* contar visitas nunca pode atrapalhar o app */ }
}
