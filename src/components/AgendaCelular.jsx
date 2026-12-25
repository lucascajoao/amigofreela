// Perfil → Agenda no celular: um endereço secreto que o Calendário do iPhone ou o Google
// Agenda assina. Começa desligada; dá para desligar ou trocar o endereço quando quiser.
//
// Não usamos link "webcal://": o iPhone abre esse tipo de link sem conexão segura, e o
// endereço secreto passaria aberto pela rede. Copiar e colar o endereço https evita isso.
import { useEffect, useState } from "react";
import * as api from "../lib/api.js";
import { useTermos } from "../lib/profissoes.js";
import { nomeDoItem } from "../../supabase/functions/_shared/agenda.js";
import { ehIphone } from "../lib/instalar.js";
import { Girando, Icone } from "./ui.jsx";

const DURACOES = [[30, "30 min"], [45, "45 min"], [50, "50 min"], [60, "1 hora"], [90, "1h30"], [120, "2 horas"]];
const ADICIONAR_GOOGLE = "https://calendar.google.com/calendar/u/0/r/settings/addbyurl";

function PassosIphone() {
  return (
    <ol className="passos-instalar">
      <li>Toque em <b>Copiar endereço</b>, aqui em cima.</li>
      <li>Abra o app <b>Calendário</b> do iPhone e toque em <b>Calendários</b>.</li>
      <li>Toque em <b>Adicionar Calendário</b> e em <b>Adicionar Assinatura de Calendário</b>.</li>
      <li>Cole o endereço, toque em <b>Buscar</b> (ou <b>Assinar</b>) e confirme.</li>
      <li>Para o widget: segure a tela de início, toque em <b>Editar</b>, <b>Adicionar Widget</b> e escolha <b>Calendário</b>.</li>
    </ol>
  );
}
function PassosGoogle() {
  return (
    <ol className="passos-instalar">
      <li>Abra o AmigoFreela num <b>computador</b> e copie o endereço. O app do Google Agenda no celular não aceita endereços.</li>
      <li>Abra o <a href={ADICIONAR_GOOGLE} target="_blank" rel="noopener noreferrer">Google Agenda</a>. Ao lado de <b>Outras agendas</b>, clique em <b>+</b> e em <b>Do URL</b>.</li>
      <li>Cole e clique em <b>Adicionar agenda</b>. Depois ela aparece também no celular, com a mesma conta do Google.</li>
    </ol>
  );
}

export default function CartaoAgendaCelular({ sb, userId, nomes, onAviso, confirmar }) {
  const T = useTermos();
  const [agenda, setAgenda] = useState(null); // null = desligada
  const [estado, setEstado] = useState("carregando"); // carregando | pronto | falhou
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [mostrarEndereco, setMostrarEndereco] = useState(false);
  const [onde, setOnde] = useState(() => (/android/i.test(navigator.userAgent) || !ehIphone() ? "google" : "iphone"));

  useEffect(() => {
    let vivo = true;
    api.carregarAgenda(sb)
      .then((a) => { if (vivo) { setAgenda(a); setEstado("pronto"); } })
      .catch(() => { if (vivo) setEstado("falhou"); });
    return () => { vivo = false; };
  }, [sb]);

  async function fazer(acao, aviso) {
    setOcupado(true);
    try { setAgenda(await acao()); if (aviso) onAviso?.(aviso); }
    catch (err) {
      onAviso?.(api.traduzErro(err), true);
      // Uma troca pode ter parado no meio: mostra o que vale de verdade no servidor.
      await api.carregarAgenda(sb).then(setAgenda).catch(() => {});
    }
    finally { setOcupado(false); }
  }

  const saude = T.id === "saude";
  const discreta = agenda?.discreta ?? saude;
  const [nome] = nomeDoItem({ profissao: T.id, nomes });
  const endereco = agenda ? api.enderecoAgenda(agenda.token) : "";

  async function copiar() {
    try { await navigator.clipboard.writeText(endereco); }
    catch { setMostrarEndereco(true); return onAviso?.("Não deu para copiar. Selecione o endereço e copie.", true); }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
    onAviso?.("Endereço copiado. Agora é só colar no calendário.");
  }
  const ajustar = (muda) => fazer(async () => {
    const nova = { ...agenda, ...muda };
    await api.ajustarAgenda(sb, userId, nova);
    return nova;
  });
  async function trocar() {
    const sim = await confirmar({ titulo: "Trocar o endereço?", texto: "O endereço atual para de mostrar seus horários em todos os calendários, inclusive no seu. Depois, coloque o novo no lugar.", sim: "Trocar endereço" });
    if (sim) fazer(() => api.trocarEnderecoAgenda(sb, userId, agenda), "Endereço novo pronto. Copie e coloque no calendário.");
  }
  async function desligar() {
    const sim = await confirmar({ titulo: "Desligar a agenda no celular?", texto: "O endereço para de funcionar agora, e os horários somem do calendário quando ele se atualizar. No AmigoFreela, nada muda.", sim: "Desligar" });
    if (sim) fazer(async () => { await api.desligarAgenda(sb, userId); return null; }, "Agenda no celular desligada");
  }

  if (estado === "carregando") return null;
  const cabeca = <div className="secao-cabeca"><h2 id="agenda-celular-titulo">Agenda no celular</h2></div>;
  if (estado === "falhou") return (
    <section className="secao lembretes" aria-labelledby="agenda-celular-titulo">
      {cabeca}
      <p className="letras-pequenas">Não foi possível carregar este ajuste agora. Tente de novo com internet.</p>
    </section>
  );

  return (
    <section className="secao lembretes" aria-labelledby="agenda-celular-titulo">
      {cabeca}
      {!agenda ? <>
        <p>Veja {T.agenda ? "seus horários" : "seus prazos"} no Calendário do iPhone ou no Google Agenda, e no widget deles.</p>
        <p className="letras-pequenas">
          Você recebe um endereço secreto para colar no calendário. Quem tiver esse endereço vê {T.agenda ? "seus dias e horários" : "os dias das suas entregas"}, então não mande para ninguém.
          Nomes, valores e observações nunca aparecem{saude ? ", e no lugar de cada atendimento vai só “Ocupado”" : `: só “${nome}”`}.
        </p>
        <div><button type="button" className="botao" disabled={ocupado} onClick={() => fazer(() => api.ligarAgenda(sb), "Agenda ligada. Falta colocar no calendário.")}>{ocupado ? <><Girando /> Ligando…</> : <><Icone nome="semana" /> Ligar</>}</button></div>
      </> : <>
        <div className="botoes">
          <button type="button" className={`botao botao-copiar${copiado ? " copiada" : ""}`} onClick={copiar} disabled={ocupado}><Icone nome={copiado ? "check" : "copiar"} /> {copiado ? "Copiado" : "Copiar endereço"}</button>
        </div>
        {mostrarEndereco && <input readOnly aria-label="Endereço da agenda" className="agenda-endereco" value={endereco} onFocus={(e) => e.target.select()} />}
        <div className="alternar" role="group" aria-label="Onde colocar">
          <button type="button" aria-pressed={onde === "iphone"} onClick={() => setOnde("iphone")}>iPhone</button>
          <button type="button" aria-pressed={onde === "google"} onClick={() => setOnde("google")}>Google Agenda</button>
        </div>
        {onde === "iphone" ? <PassosIphone /> : <PassosGoogle />}
        <label className="lembrete-linha">
          <input type="checkbox" role="switch" className="interruptor" checked={discreta} disabled={ocupado} onChange={(e) => ajustar({ discreta: e.target.checked })} />
          <span>Mostrar só “Ocupado” no lugar de “{nome}”</span>
        </label>
        {T.agenda && (
          <label className="lembrete-hora">
            <span>Duração de cada {T.item}</span>
            <select className="seletor" value={agenda.duracao} disabled={ocupado} onChange={(e) => ajustar({ duracao: Number(e.target.value) })}>
              {DURACOES.map(([m, r]) => <option key={m} value={m}>{r}</option>)}
            </select>
          </label>
        )}
        <p className="letras-pequenas">
          Quem tiver o endereço vê seus dias e horários. Nomes, valores e observações nunca aparecem. Se ele vazar, troque.
          O calendário busca as mudanças sozinho, mas não na hora: o iPhone pode levar algumas horas, e o Google, um dia ou mais. O mais atual está sempre aqui no app.
        </p>
        <div className="botoes">
          <button type="button" className="botao pequeno linha" disabled={ocupado} onClick={trocar}><Icone nome="repetir" /> Trocar endereço</button>
          <button type="button" className="botao pequeno fantasma" disabled={ocupado} onClick={desligar}>Desligar</button>
        </div>
      </>}
    </section>
  );
}
