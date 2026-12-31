// Agenda (#/agenda): a semana ou o mês, com uma marca para cada coisa marcada, e embaixo
// o dia escolhido. Quem marca horário vê aulas ou atendimentos; os outros, prazos.
// Com `compacta` é a faixa da tela inicial: a semana, o que há hoje e o botão da agenda.
import { useState } from "react";
import { fmtCurto, hojeISO, isoDe, nomeMes, parseISODate, prazoEfetivo } from "../lib/prazos.js";
import { diaDaSemana, etiquetaRepete, maisDias } from "../lib/serie.js";
import { ir } from "../lib/rota.js";
import { cap, useTermos } from "../lib/profissoes.js";
import { semCobranca } from "../lib/pacote.js";
import { Icone, STATUS_COR } from "./ui.jsx";

const CHAVE = "amigofreela-agenda";
const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const segundaDe = (iso) => maisDias(iso, -((diaDaSemana(iso) + 6) % 7));

// Dias que aparecem: a semana de `dia` (7) ou as semanas inteiras do mês dele.
export function diasVisiveis(dia, vista) {
  if (vista === "semana") { const s = segundaDe(dia); return Array.from({ length: 7 }, (_, i) => maisDias(s, i)); }
  const d = parseISODate(dia);
  const de = segundaDe(isoDe(new Date(d.getFullYear(), d.getMonth(), 1)));
  const ate = isoDe(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const dias = [];
  for (let x = de; x <= ate || dias.length % 7; x = maisDias(x, 1)) dias.push(x);
  return dias;
}

// Tudo por dia, em ordem de horário; o que não tem horário vai para o fim.
export function porDia(freelas) {
  const dias = {};
  for (const f of freelas) { const p = prazoEfetivo(f); if (p) (dias[p] ||= []).push(f); }
  for (const l of Object.values(dias)) l.sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99") || a.projeto.localeCompare(b.projeto, "pt-BR", { numeric: true }));
  return dias;
}

function lerVista() {
  try { const v = localStorage.getItem(CHAVE); if (v === "semana" || v === "mes") return v; } catch { /* segue */ }
  return "mes"; // a semana já aparece na tela inicial
}

// Títulos curtos, para caber no celular: "21 a 27 dez", "Dezembro" (com o ano só se for outro).
export function tituloDaAgenda(dias, vista, mes, hoje) {
  if (vista === "mes") { const [nome, ano] = nomeMes(mes).split(" de "); return ano === hoje.slice(0, 4) ? nome : `${nome} ${ano}`; }
  const [a, b] = [dias[0], dias[6]];
  return a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))} a ${fmtCurto(b)}` : `${fmtCurto(a)} a ${fmtCurto(b)}`;
}

export default function Agenda({ freelas, clientesPorId, diaInicial, onStatus, onPago, compacta = false }) {
  const T = useTermos();
  const hoje = hojeISO();
  const [vista, setVista] = useState(() => (compacta ? "semana" : lerVista()));
  const [dia, mudarDia] = useState(() => (parseISODate(diaInicial) ? diaInicial : hoje));
  // O dia escolhido fica no endereço: voltar de uma aula cai no mesmo dia, e o + já leva a data.
  function setDia(d) {
    if (compacta) return ir(`/agenda?dia=${d}`);
    mudarDia(d);
    window.history.replaceState(window.history.state, "", `#/agenda?dia=${d}`);
  }
  const dias = diasVisiveis(dia, vista);
  const itens = porDia(freelas);
  const doDia = itens[dia] || [];
  const conta = (n) => (T.agenda ? `${n} ${n === 1 ? T.item : T.itens}` : `${n} ${n === 1 ? "prazo" : "prazos"}`);
  const mes = dia.slice(0, 7);

  function mudarVista(v) { setVista(v); try { localStorage.setItem(CHAVE, v); } catch { /* ok */ } }
  function andar(n) {
    if (vista === "semana") return setDia(maisDias(dia, 7 * n));
    const d = parseISODate(dia);
    const alvo = isoDe(new Date(d.getFullYear(), d.getMonth() + n, 1));
    setDia(alvo.slice(0, 7) === hoje.slice(0, 7) ? hoje : alvo);
  }

  const nomeDoDia = (d) => `${LONGOS[diaDaSemana(d)]}, ${fmtCurto(d)}`;
  const proxima = Object.keys(itens).filter((d) => d > dia && itens[d].some((f) => f.status !== "Finalizado")).sort()[0];
  const seguinte = proxima && itens[proxima].find((f) => f.status !== "Finalizado");

  return (
    <section className={`agenda ${compacta ? "compacta" : vista}`} aria-label="Agenda">
      <div className="agenda-topo">
        <h2>{tituloDaAgenda(dias, vista, mes, hoje)}</h2>
        {compacta ? <button type="button" className="botao pequeno linha" onClick={() => setDia(hoje)}><Icone nome="semana" /> Ver agenda</button> : <div className="agenda-botoes">
          <button type="button" className="botao-icone" aria-label={vista === "mes" ? "Mês anterior" : "Semana anterior"} onClick={() => andar(-1)}><Icone nome="voltar" /></button>
          <button type="button" className="botao-icone" aria-label={vista === "mes" ? "Próximo mês" : "Próxima semana"} onClick={() => andar(1)}><Icone nome="seta" /></button>
          <div className="alternar" role="group" aria-label="Ver a agenda por">
            <button type="button" aria-pressed={vista === "semana"} onClick={() => mudarVista("semana")}>Semana</button>
            <button type="button" aria-pressed={vista === "mes"} onClick={() => mudarVista("mes")}>Mês</button>
          </div>
        </div>}
      </div>

      <div className="agenda-grade">
        {DIAS.map((d) => <span key={d} className="agenda-cab" aria-hidden="true">{d}</span>)}
        {dias.map((d) => {
          const l = itens[d] || [];
          return (
            <button key={d} type="button" aria-pressed={compacta ? undefined : d === dia} aria-current={d === hoje ? "date" : undefined}
              aria-label={`${d === hoje ? "hoje, " : ""}${nomeDoDia(d)}: ${l.length ? conta(l.length) : "nada marcado"}`}
              className={`agenda-dia${d === hoje ? " hoje" : ""}${vista === "mes" && !d.startsWith(mes) ? " fora" : ""}`} onClick={() => setDia(d)}>
              <b>{Number(d.slice(8))}</b>
              <span className="agenda-marcas">
                {l.slice(0, 4).map((f) => {
                  const c = clientesPorId[f.client_id];
                  return <i key={f.id} className={f.status === "Finalizado" ? "feito" : f.status === "Validação" || f.status === "Orçamento" ? "suspenso" : ""} style={{ "--cor": c?.cor || STATUS_COR[f.status] }}><em>{f.hora ? `${f.hora} ` : ""}{T.agenda ? c?.nome || f.projeto : f.projeto}</em></i>;
                })}
                {l.length > 4 && <small>+{l.length - 4}</small>}
              </span>
            </button>
          );
        })}
      </div>

      {(!compacta || T.agenda) && <div className="agenda-lista">
        <div className="agenda-lista-cabeca">
          <h3>{dia === hoje ? "Hoje" : dia === maisDias(hoje, 1) ? "Amanhã" : cap(LONGOS[diaDaSemana(dia)])}<span>{fmtCurto(dia)}</span></h3>
          {dia !== hoje && <button type="button" className="ligacao" onClick={() => setDia(hoje)}>Ir para hoje</button>}
        </div>
        {doDia.length === 0 && (
          <p className="agenda-vazia">
            {T.agenda ? "Nada marcado." : "Nenhum prazo neste dia."}
            {seguinte && <> <button type="button" className="ligacao" onClick={() => setDia(proxima)}>{T.agenda ? (T.g === "a" ? "A próxima é" : "O próximo é") : "O próximo é"} {nomeDoDia(proxima)}{seguinte.hora ? ` às ${seguinte.hora}` : ""}</button></>}
          </p>
        )}
        {doDia.map((f) => {
          const c = clientesPorId[f.client_id];
          const feito = f.status === "Finalizado";
          return (
            <div key={f.id} className={`agenda-item${feito ? " feito" : ""}`} style={{ "--cor": c?.cor || STATUS_COR[f.status] }}>
              <button type="button" className="agenda-abrir" onClick={() => ir(`/projeto/${f.id}`)}>
                {T.agenda && <span className="agenda-hora">{f.hora || "—"}</span>}
                <span className="agenda-quem">
                  <b>{T.agenda ? c?.nome || `Sem ${T.cliente}` : f.projeto}</b>
                  <small>{[T.agenda ? f.projeto : c?.nome || `Sem ${T.cliente}`, !T.agenda || feito || f.status !== (T.inicial || "Em processo") ? T.status[f.status] : "", etiquetaRepete(f)].filter(Boolean).join(" · ")}</small>
                </span>
              </button>
              {T.agenda && !feito && f.status !== "Orçamento" && prazoEfetivo(f) <= hoje && (
                <button type="button" className="rapido" aria-label={`${T.status.Finalizado}: ${c?.nome || f.projeto}`} onClick={() => onStatus(f, "Finalizado")}><Icone nome="check" /> {T.status.Finalizado}</button>
              )}
              {T.agenda && feito && !f.pago && !semCobranca(T, f) && <button type="button" className="rapido" aria-label={`Recebi: ${c?.nome || f.projeto}`} onClick={() => onPago(f)}>Recebi</button>}
              {f.pago && !semCobranca(T, f) && <span className="agenda-pago"><Icone nome="check" /> Pago</span>}
            </div>
          );
        })}
      </div>}
    </section>
  );
}
