// Navegação por endereço (#/projetos, #/projeto/ID...). Assim o botão "voltar"
// do celular funciona dentro do app, e cada tela tem seu próprio link.
import { useEffect, useState } from "react";

export function lerRota(hash = window.location.hash) {
  const [caminho, busca = ""] = hash.replace(/^#\/?/, "").split("?");
  const partes = caminho.split("/").filter(Boolean).map(decodeURIComponent);
  return { partes, params: Object.fromEntries(new URLSearchParams(busca)) };
}

export function ir(caminho, { substituir = false } = {}) {
  const i = window.history.state?.af ?? 0;
  const url = "#" + caminho;
  if (substituir) window.history.replaceState({ af: i }, "", url);
  else window.history.pushState({ af: i + 1 }, "", url);
  window.dispatchEvent(new Event("af-rota"));
  window.scrollTo(0, 0);
}

// Volta uma tela; se a pessoa abriu o app direto nesta tela, vai para `reserva`.
export function voltar(reserva = "/hoje") {
  if ((window.history.state?.af ?? 0) > 0) window.history.back();
  else ir(reserva, { substituir: true });
}

export function useRota() {
  const [rota, setRota] = useState(() => lerRota());
  useEffect(() => {
    const atualizar = () => setRota(lerRota());
    window.addEventListener("popstate", atualizar);
    window.addEventListener("af-rota", atualizar);
    return () => {
      window.removeEventListener("popstate", atualizar);
      window.removeEventListener("af-rota", atualizar);
    };
  }, []);
  return rota;
}
