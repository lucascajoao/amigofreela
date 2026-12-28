// Beta: botão "Dar feedback" e a pesquisa curta de 7 e 21 dias.
import { useEffect, useState } from "react";
import * as api from "../lib/api.js";
import { Campo, Chip, Folha, Girando, Icone } from "../components/ui.jsx";
import { PRECOS } from "../lib/precos.js";

export const TIPOS_FEEDBACK = [
  ["problema", "Algo deu errado", "O que aconteceu? O que você esperava que acontecesse?"],
  ["ideia", "Tenho uma ideia", "O que ajudaria no seu dia a dia?"],
  ["duvida", "Fiquei com dúvida", "Onde você travou? O que não ficou claro?"],
  ["elogio", "Gostei de algo", "O que está funcionando bem para você?"],
];
const STATUS_FEEDBACK = { novo: "Enviado", lido: "Lido", resolvido: "Resolvido" };

export function FolhaFeedback({ sb, userId, tela, onFechar, onAviso }) {
  const [tipo, setTipo] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [envios, setEnvios] = useState([]);

  useEffect(() => { api.meusFeedbacks(sb, userId).then((l) => setEnvios(l.slice(0, 5))).catch(() => {}); }, [sb, userId]);

  async function enviar(e) {
    e.preventDefault();
    if (!tipo) return setErro("Escolha um dos tipos acima.");
    if (!texto.trim()) return setErro("Escreva uma frase, pelo menos.");
    setEnviando(true); setErro("");
    try {
      await api.enviarFeedback(sb, { tipo, texto, tela });
      onAviso("Recebido! Obrigado por ajudar a melhorar o AmigoFreela.");
      onFechar();
    } catch (err) {
      setErro(api.traduzErro(err));
      setEnviando(false);
    }
  }

  const dica = TIPOS_FEEDBACK.find(([k]) => k === tipo)?.[2] || "Conte com suas palavras. Pode ser curto.";
  return (
    <Folha titulo="Dar feedback" onFechar={onFechar}>
      <p>Estamos em beta: cada mensagem é lida e ajuda a decidir o que vem a seguir.</p>
      <form className="form" onSubmit={enviar} noValidate>
        <div className="campo">
          <span>Sobre o quê?</span>
          <div className="chips" role="group" aria-label="Tipo de feedback">
            {TIPOS_FEEDBACK.map(([k, rotulo]) => <Chip key={k} ativo={tipo === k} onClick={() => setTipo(k)}>{rotulo}</Chip>)}
          </div>
        </div>
        <Campo rotulo="Sua mensagem">
          <textarea rows={5} maxLength={4000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={dica} />
        </Campo>
        <p className="dica-pequena">Vai junto: a tela em que você está, a versão do app e o modelo do aparelho. Nada dos seus projetos.</p>
        {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
        <div className="botoes">
          <button type="submit" className="botao" disabled={enviando}>{enviando ? <><Girando /> Enviando…</> : <><Icone nome="balao" /> Enviar</>}</button>
          <button type="button" className="ligacao" data-fechar onClick={onFechar}>Cancelar</button>
        </div>
      </form>
      {envios.length > 0 && (
        <div className="meus-envios">
          <span className="rotulo-pequeno">Seus últimos envios</span>
          <ul>
            {envios.map((f) => (
              <li key={f.id}>
                <span>{f.texto.length > 80 ? `${f.texto.slice(0, 80)}…` : f.texto}</span>
                <b className={`st-${f.status}`}>{STATUS_FEEDBACK[f.status] || f.status}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Folha>
  );
}

// ── Pesquisa curta ───────────────────────────────────────────────────────────
const CHAVE_ADIADA = "amigofreela-pesquisa-adiada";
const DIA = 86400000;

// Qual rodada está valendo agora (ou null). A de 21 dias substitui a de 7
// para quem só abriu o app depois de três semanas.
export function rodadaPendente(perfil, feitas = [], agora = Date.now()) {
  if (!perfil?.created_at) return null;
  const dias = (agora - new Date(perfil.created_at).getTime()) / DIA;
  if (dias >= 21 && !feitas.includes("d21")) return "d21";
  if (dias >= 7 && dias < 21 && !feitas.includes("d7")) return "d7";
  return null;
}

export function pesquisaAdiada(agora = Date.now()) {
  try { return agora - Number(localStorage.getItem(CHAVE_ADIADA) || 0) < 3 * DIA; } catch { return false; }
}
export function adiarPesquisa() {
  try { localStorage.setItem(CHAVE_ADIADA, String(Date.now())); } catch { /* ok */ }
}

export function CartaoPesquisa({ dias, onResponder, onAdiar }) {
  return (
    <section className="cartao-pesquisa" aria-label="Pesquisa rápida">
      <div>
        <p className="rotulo-pequeno">Pesquisa rápida · 1 minuto</p>
        <p>Você usa o AmigoFreela há {dias} dias. Conta para a gente como está sendo?</p>
      </div>
      <div className="botoes">
        <button type="button" className="botao pequeno" onClick={onResponder}>Responder</button>
        <button type="button" className="ligacao" onClick={onAdiar}>Agora não</button>
      </div>
    </section>
  );
}

export function FolhaPesquisa({ sb, rodada, onFechar, onPronto, onAviso }) {
  const [r, setR] = useState({ desapontado: "", beneficio: "", melhorar: "", recomenda: "", pagaria: "" });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const muda = (k, v) => setR((x) => ({ ...x, [k]: v }));

  async function enviar(e) {
    e.preventDefault();
    if (!r.desapontado) return setErro("Responda pelo menos a primeira pergunta.");
    setEnviando(true); setErro("");
    try {
      await api.responderPesquisa(sb, { ...r, rodada });
      onAviso("Obrigado! Suas respostas ajudam muito.");
      onPronto();
    } catch (err) {
      setErro(api.traduzErro(err));
      setEnviando(false);
    }
  }

  return (
    <Folha titulo="Pesquisa rápida" onFechar={onFechar}>
      <form className="form" onSubmit={enviar} noValidate>
        <div className="campo">
          <span>Se você não pudesse mais usar o AmigoFreela, como se sentiria?</span>
          <div className="chips" role="group" aria-label="Se não pudesse mais usar">
            {[["muito", "Muito desapontado"], ["pouco", "Um pouco desapontado"], ["nada", "Tanto faz"]].map(([k, t]) => (
              <Chip key={k} ativo={r.desapontado === k} onClick={() => muda("desapontado", k)}>{t}</Chip>
            ))}
          </div>
        </div>
        <Campo rotulo="O que de melhor ele faz por você?">
          <textarea rows={2} maxLength={1500} value={r.beneficio} onChange={(e) => muda("beneficio", e.target.value)} placeholder="Ex.: não esqueço mais de cobrar" />
        </Campo>
        <Campo rotulo="O que faria ele ser muito melhor para você?">
          <textarea rows={2} maxLength={1500} value={r.melhorar} onChange={(e) => muda("melhorar", e.target.value)} />
        </Campo>
        <div className="campo">
          <span>De 0 a 10, qual a chance de você indicar a um colega?</span>
          <div className="nota-0-10" role="group" aria-label="Chance de indicar, de 0 a 10">
            {Array.from({ length: 11 }, (_, i) => (
              <button key={i} type="button" aria-pressed={r.recomenda === i} onClick={() => muda("recomenda", i)}>{i}</button>
            ))}
          </div>
        </div>
        {rodada === "d21" && (
          <div className="campo">
            <span>Depois do beta, se custasse {PRECOS.mensal} por mês, você assinaria?</span>
            <div className="chips" role="group" aria-label={`Assinaria por ${PRECOS.mensal} por mês`}>
              {[["sim", "Sim"], ["talvez", "Talvez"], ["nao", "Não"]].map(([k, t]) => (
                <Chip key={k} ativo={r.pagaria === k} onClick={() => muda("pagaria", k)}>{t}</Chip>
              ))}
            </div>
          </div>
        )}
        {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
        <div className="botoes">
          <button type="submit" className="botao" disabled={enviando}>{enviando ? <><Girando /> Enviando…</> : "Enviar respostas"}</button>
          <button type="button" className="ligacao" data-fechar onClick={onFechar}>Depois</button>
        </div>
      </form>
    </Folha>
  );
}
