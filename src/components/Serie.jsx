// Horários que se repetem: a escolha no formulário, a pergunta "só esta ou as
// próximas?" e o quadro na tela da aula. As contas ficam em lib/serie.js.
import { CADA, DIAS, MAX_AULAS, diaDaSemana, montarRepeticao, proximas, repeteAinda, textoFim, textoRepete } from "../lib/serie.js";
import { fmtCurto } from "../lib/prazos.js";
import { cap, useTermos } from "../lib/profissoes.js";
import { Chip, Folha, Icone } from "./ui.jsx";

export const SEM_REPETIR = { cada: "", dias: {}, fim: "sem", ate: "", vezes: 10 };
const SEMANA = [1, 2, 3, 4, 5, 6, 0]; // segunda primeiro, como na agenda
const lista = (xs) => xs.reduce((a, x, i) => a + (i === 0 ? "" : i === xs.length - 1 ? " e " : ", ") + x, "");

// O que falta para a repetição valer ("" = nada).
export function faltaNaRepeticao(r, prazo, T) {
  if (!r.cada) return "";
  if (!prazo) return `Escolha a data ${T.g === "a" ? "da primeira" : "do primeiro"} ${T.item}.`;
  if (r.fim === "data" && !r.ate) return "Escolha até que dia repete.";
  if (r.fim === "data" && r.ate < prazo) return `O último dia precisa ser depois ${T.g === "a" ? "da primeira" : "do primeiro"} ${T.item}.`;
  return "";
}

// "Toda terça às 14:00 e toda quinta às 16:00, sem data para acabar."
export function fraseRepeticao(r, prazo, hora) {
  const horarios = montarRepeticao(prazo, hora, r);
  if (!horarios.length) return "";
  const partes = horarios.map(({ regra, datas }) => `${textoRepete({ serie_id: "x", serie_dia: datas[0], serie_regra: regra })}${regra.hora ? ` às ${regra.hora}` : ""}`);
  return `${cap(lista(partes))}, ${textoFim(horarios[0].regra)}.`;
}

export function EscolherRepeticao({ r, prazo, hora, onMudar }) {
  const T = useTermos();
  const u = (campos) => onMudar({ ...r, ...campos });
  const base = prazo ? diaDaSemana(prazo) : null;
  const porSemana = r.cada === "semana" || r.cada === "quinzena";
  const extras = SEMANA.filter((d) => d !== base && d in r.dias);
  function alternarDia(d) {
    if (d === base) return;
    const dias = { ...r.dias };
    if (d in dias) delete dias[d]; else dias[d] = "";
    u({ dias });
  }
  return (
    <div className="repetir">
      <div className="campo" role="group" aria-label="Repetir">
        <span>Repetir</span>
        <div className="chips">
          <Chip ativo={!r.cada} onClick={() => u({ cada: "" })}>Não repete</Chip>
          {CADA.map(([k, rotulo]) => <Chip key={k} ativo={r.cada === k} onClick={() => u({ cada: k })}>{rotulo}</Chip>)}
        </div>
        {!r.cada && <small>Para horário fixo: você marca uma vez e o app marca {T.g === "a" ? "as outras" : "os outros"}.</small>}
      </div>

      {porSemana && prazo && (
        <div className="campo" role="group" aria-label="Dias da semana">
          <span>Em quais dias</span>
          <div className="dias-semana">
            {SEMANA.map((d) => <button key={d} type="button" className="chip" aria-pressed={d === base || d in r.dias} aria-disabled={d === base || undefined} onClick={() => alternarDia(d)}>{DIAS[d]}</button>)}
          </div>
          {extras.map((d) => (
            <label key={d} className="hora-do-dia">
              <span>Horário de {DIAS[d]}</span>
              <input type="time" value={r.dias[d] || hora || ""} onChange={(e) => u({ dias: { ...r.dias, [d]: e.target.value } })} />
            </label>
          ))}
        </div>
      )}

      {r.cada && (
        <div className="campo" role="group" aria-label="Até quando">
          <span>Até quando</span>
          <div className="chips">
            <Chip ativo={r.fim === "sem"} onClick={() => u({ fim: "sem" })}>Sem data para acabar</Chip>
            <Chip ativo={r.fim === "data"} onClick={() => u({ fim: "data" })}>Até um dia</Chip>
            <Chip ativo={r.fim === "vezes"} onClick={() => u({ fim: "vezes" })}>Número de {T.itens}</Chip>
          </div>
          {r.fim === "data" && <input id="repetir-ate" type="date" aria-label="Repetir até" min={prazo || undefined} value={r.ate} onChange={(e) => u({ ate: e.target.value })} />}
          {r.fim === "vezes" && (
            <div className="quantas" role="group" aria-label={`Número de ${T.itens}`}>
              <button type="button" aria-label="Menos" disabled={r.vezes <= 2} onClick={() => u({ vezes: r.vezes - 1 })}>−</button>
              <output aria-live="polite">{r.vezes}</output>
              <button type="button" aria-label="Mais" disabled={r.vezes >= MAX_AULAS} onClick={() => u({ vezes: r.vezes + 1 })}>+</button>
            </div>
          )}
        </div>
      )}

      {r.cada && (
        <p className="repetir-resumo" role="status">
          <Icone nome="repetir" />
          <span>{faltaNaRepeticao(r, prazo, T) || fraseRepeticao(r, prazo, hora)}</span>
        </p>
      )}
    </div>
  );
}

// "Só esta" ou "esta e as próximas". Devolve a escolha por onEscolher("uma" | "proximas" | "todas").
export function FolhaEscolha({ titulo, texto, opcoes, perigo, onEscolher, onFechar }) {
  return (
    <Folha titulo={titulo} onFechar={onFechar}>
      {texto && <p>{texto}</p>}
      <div className="escolhas">
        {opcoes.map(({ id, rotulo, dica }) => (
          <button key={id} type="button" className={`escolha${perigo ? " perigo" : ""}`} onClick={() => onEscolher(id)}>
            <b>{rotulo}</b>
            {dica && <small>{dica}</small>}
          </button>
        ))}
      </div>
      <div className="botoes pilha"><button type="button" className="botao fantasma" data-fechar onClick={onFechar}>Cancelar</button></div>
    </Folha>
  );
}

// Na tela da aula: como ela se repete e como parar.
export function QuadroRepeticao({ f, freelas, onParar }) {
  const T = useTermos();
  const frente = proximas(freelas, f);
  const a = T.g === "a";
  const ativa = repeteAinda(freelas, f);
  return (
    <section className="passo-box repete-box">
      <h2>{ativa ? `Repete ${textoRepete(f)}` : "Não repete mais"}</h2>
      <p>
        {ativa ? `${cap(textoFim(f.serie_regra))}.` : `Era ${textoRepete(f)}, até ${fmtCurto(f.serie_regra.ate)}.`}
        {frente.length > 0 && ` ${a ? "A próxima é" : "O próximo é"} ${fmtCurto(frente[0].prazo)}${frente[0].hora ? ` às ${frente[0].hora}` : ""}.`}
      </p>
      {f.prazo !== f.serie_dia && <p>Est{a ? "a" : "e"} foi remarcad{T.g}: seria em {fmtCurto(f.serie_dia)}.</p>}
      {ativa && <button type="button" className="botao linha" onClick={() => onParar(f)}>Parar de repetir</button>}
    </section>
  );
}
