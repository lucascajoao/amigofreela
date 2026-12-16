// Janela "Novidades": aparece uma vez por aparelho para quem já usava o app antes
// desta versão. Quem acabou de criar a conta não precisa dela.
const CHAVE = "amigofreela-novidades-2026-12";
// Contas criadas até aqui já existiam quando estas novidades saíram.
export const CORTE_NOVIDADES = new Date("2026-12-18T03:00:00Z");
const MEIO_DIA = 12 * 3600 * 1000;

export function novidadesVistas() { try { return !!localStorage.getItem(CHAVE); } catch { return true; } }
export function marcarNovidades() { try { localStorage.setItem(CHAVE, String(Date.now())); } catch { /* ok */ } }

export function mostrarNovidades(perfil, agora = Date.now()) {
  if (!perfil?.nome || !perfil.created_at || novidadesVistas()) return false;
  const criada = new Date(perfil.created_at).getTime();
  if (Number.isNaN(criada)) return false;
  return criada < CORTE_NOVIDADES.getTime() && agora - criada > MEIO_DIA;
}
