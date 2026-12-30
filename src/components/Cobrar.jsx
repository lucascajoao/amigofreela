// Cobrar com um toque: uma mensagem educada já escrita, que a pessoa revisa
// e manda pelo WhatsApp, por e-mail ou copia. O app não manda nada sozinho.
import { useState } from "react";
import { brlCurto } from "../lib/prazos.js";
import { comoPaga, mensagemCobranca } from "../lib/insights.js";
import { nomeDe } from "../lib/pacote.js";
import { useTermos } from "../lib/profissoes.js";
import { Folha, Icone, querMovimento } from "./ui.jsx";

export function FolhaCobrar({ f, cliente, perfil, freelas = [], onFechar, onAviso, onPago }) {
  const T = useTermos();
  const [texto, setTexto] = useState(() => mensagemCobranca(f, { cliente, perfil, T }));
  const paga = cliente ? comoPaga(freelas, cliente.id) : null;
  const assunto = `Pagamento: ${nomeDe(f)}`;

  const [copiada, setCopiada] = useState(false);
  async function copiar() {
    if (copiada) return;
    try { await navigator.clipboard.writeText(texto); }
    catch { return onAviso?.("Não deu para copiar. Selecione o texto e copie.", true); }
    // O botão vira "Copiada" com um ✓ e só então a janela fecha.
    setCopiada(true);
    setTimeout(() => { onAviso?.("Mensagem copiada. Agora é só colar na conversa."); onFechar(); }, querMovimento() ? 750 : 0);
  }
  // O link abre o WhatsApp ou o e-mail; a janela fecha logo depois, com um aviso.
  const depoisDeAbrir = (onde) => () => {
    onAviso?.(`Mensagem pronta no ${onde}. Quando o pagamento cair, toque em Recebi.`);
    setTimeout(onFechar, 150);
  };

  return (
    <Folha titulo={`Cobrar ${cliente?.nome || "o pagamento"}`} onFechar={onFechar}>
      <p>
        <b>{nomeDe(f)}</b>{Number(f.valor) > 0 ? <> · {brlCurto(f.valor)}</> : null}
        {paga?.diasTipicos != null && <><br /><small>{cliente.nome} costuma pagar {paga.diasTipicos === 0 ? `no dia ${paga.porPacote ? "do vencimento" : "da entrega"}` : `uns ${paga.diasTipicos} dias depois ${paga.porPacote ? "do vencimento" : "da entrega"}`}.</small></>}
      </p>
      <label className="campo">
        <span>Mensagem (dá para mudar antes de mandar)</span>
        <textarea className="mensagem" rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      <div className="botoes pilha">
        <a className="botao" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" onClick={depoisDeAbrir("WhatsApp")}><Icone nome="balao" /> Mandar pelo WhatsApp</a>
        <a className="botao linha" href={`mailto:?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`} onClick={depoisDeAbrir("e-mail")}><Icone nome="email" /> Mandar por e-mail</a>
        <button type="button" className={`botao linha botao-copiar${copiada ? " copiada" : ""}`} onClick={copiar} aria-label={copiada ? "Mensagem copiada" : "Copiar mensagem"}>
          <span className="copiar-troca" key={copiada ? "sim" : "nao"}>{copiada ? <><Icone nome="check" /> Copiada</> : <><Icone nome="copiar" /> Copiar mensagem</>}</span>
        </button>
        {onPago && !f.pago && <button type="button" className="botao fantasma" onClick={() => { onPago(f); onFechar(); }}><Icone nome="check" /> Já recebi</button>}
      </div>
      <p className="painel-dica">No WhatsApp, você escolhe a conversa {T.id === "saude" ? "com a pessoa" : `com o ${T.cliente}`}. Nada é enviado sem você tocar em enviar.</p>
    </Folha>
  );
}
