// Perfil → Lembretes: liga/desliga, horário e quais avisos receber.
// Só aparece no app de celular (no navegador as notificações não são agendadas).
import { useEffect, useState } from "react";
import { cap, useTermos } from "../lib/profissoes.js";
import { noCelular } from "../lib/plataforma.js";
import { permissaoLembretes } from "../lib/lembretesCelular.js";

export const mostrarLembretes = () => noCelular() || new URLSearchParams(window.location.search).has("lembretes");

export default function CartaoLembretes({ prefs, onMudar, regime }) {
  const T = useTermos();
  const [permissao, setPermissao] = useState("granted");
  useEffect(() => { permissaoLembretes(false).then((p) => setPermissao(p === "indisponivel" ? "granted" : p)); }, []);
  const u = (campo, valor) => onMudar({ ...prefs, [campo]: valor });

  async function ligar(valor) {
    if (valor) {
      const p = await permissaoLembretes(true);
      if (p !== "indisponivel") setPermissao(p);
    }
    u("ativo", valor);
  }

  const tipos = [
    ["prazos", T.agenda ? `${cap(T.itens)}: na véspera e 1 hora antes` : "Prazos: na véspera e no dia da entrega"],
    ["cobrancas", "Cobranças: depois de 7, 15 e 30 dias sem pagamento"],
    ["notas", `${T.notas}: no dia 1º, o que falta emitir`],
    ["resumo", "Resumo da semana, toda segunda"],
    ["mei", "Limite do MEI: quando passar de 80% e de 100%"],
  ].filter(([k]) => k !== "mei" || !regime || regime === "mei");

  return (
    <section className="secao lembretes" aria-labelledby="lembretes-titulo">
      <div className="secao-cabeca"><h2 id="lembretes-titulo">Lembretes</h2></div>
      <label className="lembrete-linha principal-linha">
        <input type="checkbox" role="switch" className="interruptor" checked={prefs.ativo} onChange={(e) => ligar(e.target.checked)} />
        <span>Receber lembretes neste celular</span>
      </label>
      {prefs.ativo && permissao === "denied" && (
        <p className="aviso">As notificações do AmigoFreela estão bloqueadas. Libere em Ajustes do celular → Apps → AmigoFreela → Notificações.</p>
      )}
      {prefs.ativo && <>
        <label className="lembrete-hora">
          <span>Horário dos avisos</span>
          <select className="seletor" value={prefs.hora} onChange={(e) => u("hora", Number(e.target.value))}>
            {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{h}h</option>)}
          </select>
        </label>
        {tipos.map(([campo, rotulo]) => (
          <label key={campo} className="lembrete-linha">
            <input type="checkbox" role="switch" className="interruptor" checked={!!prefs[campo]} onChange={(e) => u(campo, e.target.checked)} />
            <span>{rotulo}</span>
          </label>
        ))}
        <p className="letras-pequenas">
          Os lembretes são preparados no próprio celular, a partir dos seus dados: nada disso passa por servidor.
          {T.id === "saude" && " Por sigilo, eles não mostram nomes de pacientes."}
        </p>
      </>}
    </section>
  );
}
