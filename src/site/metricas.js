// Números do site: só conta quantas vezes cada passo aconteceu, por dia.
// Sem cookies e sem nada que identifique a pessoa. "origem" vem de links como
// amigofreela.com.br/?ref=linkedin (ou ?utm_source=…), para saber de onde as visitas vieram.
const VISTOS = "amigofreela-site-eventos";
const ORIGEM = "amigofreela-site-origem";

export function origemDaUrl(busca = location.search) {
  const p = new URLSearchParams(busca);
  return (p.get("ref") || p.get("utm_source") || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
}

function origem() {
  try {
    const daUrl = origemDaUrl();
    if (daUrl) sessionStorage.setItem(ORIGEM, daUrl);
    return sessionStorage.getItem(ORIGEM) || "";
  } catch { return origemDaUrl(); }
}

// Cada passo conta uma vez por visita (aba aberta), para recarregar a página não inflar os números.
export async function registrarDeVerdade(evento) {
  try {
    const vistos = JSON.parse(sessionStorage.getItem(VISTOS) || "[]");
    if (vistos.includes(evento)) return;
    sessionStorage.setItem(VISTOS, JSON.stringify([...vistos, evento]));
  } catch { /* sem sessionStorage: conta mesmo assim */ }
  try {
    const { supabase } = await import("../lib/supabase.js");
    await supabase.rpc("registrar_evento", { p_evento: evento, p_origem: origem() });
  } catch { /* medir nunca pode atrapalhar o site */ }
}
