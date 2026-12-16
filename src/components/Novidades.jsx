import { useEffect } from "react";
import { useTermos } from "../lib/profissoes.js";
import { marcarNovidades } from "../lib/novidades.js";
import { Folha } from "./ui.jsx";

// Conta, uma vez, o que mudou para quem já usava o app.
export default function JanelaNovidades({ regime, onVerEmails, onFeedback, onFechar }) {
  const T = useTermos();
  useEffect(() => { marcarNovidades(); }, []);
  return (
    <Folha titulo="Novidades no AmigoFreela" onFechar={onFechar}>
      <p>O app ganhou alguns ajustes nesta semana.</p>
      <ul className="lista-novidades">
        <li><b>E-mails:</b> um resumo a cada poucos dias e {T.agenda ? "lembretes da sua agenda" : "avisos de prazo"}. Você escolhe o que recebe no Perfil.</li>
        <li><b>MEI:</b> {regime ? "se você for MEI, o app avisa quando estiver perto do limite do ano." : "na aba Dinheiro, conte se você é MEI. Se for, o app avisa quando estiver perto do limite do ano."}</li>
        <li><b>Profissão:</b> cada profissão tem a sua própria lista, e nada se perde quando você troca.</li>
      </ul>
      <p>Conte o que achou. Sua opinião ajuda a decidir os próximos passos.</p>
      <div className="botoes pilha">
        <button type="button" className="botao" onClick={() => { onFechar(); onVerEmails(); }}>Escolher meus e-mails</button>
        <button type="button" className="botao fantasma" onClick={() => { onFechar(); onFeedback(); }}>Dar feedback</button>
        <button type="button" className="ligacao" data-fechar onClick={onFechar}>Agora não</button>
      </div>
    </Folha>
  );
}
