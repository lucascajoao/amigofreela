// Agenda da semana em colunas (segunda a domingo), para quem trabalha com horário marcado.
import { useState } from "react";
import { brlCurto, prazoEfetivo, semOrcamentos, somaCheia } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { Icone, STATUS_COR } from "../components/ui.jsx";
import { ondeEstaPago } from "../lib/pacote.js";
import { useTermos } from "../lib/profissoes.js";

const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");

// Segunda-feira da semana de `data`, deslocada `semanas` para frente/trás.
export function diasDaSemana(data = new Date(), semanas = 0) {
  const d = new Date(data.getFullYear(), data.getMonth(), data.getDate() + semanas * 7);
  const seg = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => iso(new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + i)));
}

// Itens de um dia, em ordem de horário (sem horário vão para o fim).
export function doDia(freelas, dia) {
  return freelas.filter((f) => prazoEfetivo(f) === dia).sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99") || a.projeto.localeCompare(b.projeto));
}

const fmt = (dia) => { const [, m, d] = dia.split("-"); return `${d}/${m}`; };

export default function Semana({ freelas, clientesPorId }) {
  const T = useTermos();
  const [semanas, setSemanas] = useState(0);
  const dias = diasDaSemana(new Date(), semanas);
  const hoje = iso(new Date());
  const daSemana = freelas.filter((f) => prazoEfetivo(f) >= dias[0] && prazoEfetivo(f) <= dias[6]);

  return (
    <section className="semana-agenda" aria-label="Agenda da semana">
      <div className="semana-topo">
        <button type="button" className="botao-icone" aria-label="Semana anterior" onClick={() => setSemanas(semanas - 1)}><Icone nome="voltar" /></button>
        <div className="semana-titulo">
          <b>{fmt(dias[0])} a {fmt(dias[6])}</b>
          <small>{daSemana.length} {daSemana.length === 1 ? T.item : T.itens}{daSemana.some((f) => f.noPacote) && !somaCheia(semOrcamentos(daSemana)) ? ` ${ondeEstaPago(daSemana.find((f) => f.noPacote))}` : ` · ${brlCurto(somaCheia(semOrcamentos(daSemana)))}`}</small>
        </div>
        <button type="button" className="botao-icone" aria-label="Próxima semana" onClick={() => setSemanas(semanas + 1)}><Icone nome="seta" /></button>
        {semanas !== 0 && <button type="button" className="ligacao" onClick={() => setSemanas(0)}>Esta semana</button>}
      </div>
      <div className="semana-colunas">
        {dias.map((dia, i) => {
          const itens = doDia(freelas, dia);
          return (
            <div key={dia} className={`semana-dia${dia === hoje ? " hoje" : ""}`} aria-label={`${DIAS[i]} ${fmt(dia)}`} role="group">
              <h3>{DIAS[i]} <span>{fmt(dia)}</span></h3>
              {itens.length === 0 && <p className="vazia">—</p>}
              {itens.map((f) => {
                const c = clientesPorId[f.client_id];
                return (
                  <button key={f.id} type="button" className={`semana-item${f.status === "Finalizado" ? " feito" : ""}`}
                    style={{ "--cor": c?.cor || STATUS_COR[f.status] }} onClick={() => ir(`/projeto/${f.id}`)}>
                    <b>{f.hora || "sem horário"}</b>
                    <span>{c?.nome || `Sem ${T.cliente}`}</span>
                    <small>{f.serie_id ? "↻ " : ""}{f.projeto}{f.status === "Finalizado" && !f.pago && !f.noPacote ? " · a receber" : f.status === "Orçamento" || f.status === "Ajustes" ? ` · ${T.status[f.status].toLowerCase()}` : ""}</small>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <button type="button" className="botao linha pequeno" onClick={() => ir("/novo")}><Icone nome="mais" /> Marcar {T.item}</button>
    </section>
  );
}
