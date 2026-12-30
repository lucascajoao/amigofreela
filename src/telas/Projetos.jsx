import { useState } from "react";
import { brlCurto, compararPorPrazo, ehOrcamento, isAtrasado, isConcluido, somaCheia, valorCheio } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { CartaoProjeto, Chip, Icone, STATUS_COR } from "../components/ui.jsx";
import { cap, etapasEmUso, novo, useTermos } from "../lib/profissoes.js";
import { aindaVem, soProxima } from "../lib/serie.js";
import Semana from "./Semana.jsx";

const CHAVE_VISTA = "amigofreela-vista";

export default function Projetos({ freelas, clientes, clientesPorId, filtroInicial, onPago, onDuplicar }) {
  const T = useTermos();
  const STATUSES = etapasEmUso(T, freelas);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState(filtroInicial || "andamento");
  const [cliente, setCliente] = useState("");
  const [ordem, setOrdem] = useState("prazo");
  const [vistaSalva, setVista] = useState(() => { try { return localStorage.getItem(CHAVE_VISTA) || ""; } catch { return ""; } });
  // Quem trabalha com horário marcado começa na semana; os outros, na lista.
  const vista = vistaSalva === "semana" && !T.agenda ? "lista" : vistaSalva || (T.agenda ? "semana" : "lista");
  const [verConcluidos, setVerConcluidos] = useState(false);
  const abrir = (f) => ir(`/projeto/${f.id}`);

  function mudarVista(v) { setVista(v); try { localStorage.setItem(CHAVE_VISTA, v); } catch { /* ok */ } }

  const filtros = [
    ["andamento", "Em andamento", (f) => !isConcluido(f)],
    ["atrasados", T.agenda ? "Para confirmar" : "Atrasados", (f) => isAtrasado(f)],
    ...STATUSES.map((s) => [s, T.status[s], (f) => f.status === s]),
    ["receber", "A receber", (f) => !f.pago && !aindaVem(f) && !ehOrcamento(f) && !f.noPacote],
    ["nf", `${T.nota} a emitir`, (f) => f.nf === "A emitir"],
    ["todos", "Todos", () => true],
  ];
  const regra = (filtros.find((x) => x[0] === filtro) || filtros[0])[2];

  const q = busca.trim().toLowerCase();
  const todasDaBusca = freelas
    .filter((f) => !cliente || f.client_id === cliente)
    .filter((f) => !q || f.projeto.toLowerCase().includes(q) || (clientesPorId[f.client_id]?.nome || "").toLowerCase().includes(q))
    .sort((a, b) => {
      if (ordem === "valor") return valorCheio(b) - valorCheio(a);
      if (ordem === "recentes") return (b.inicio || "").localeCompare(a.inicio || "");
      return compararPorPrazo(a, b);
    });
  // Lista e quadro mostram só a próxima de cada horário fixo; a semana mostra todas.
  const base = soProxima(todasDaBusca);
  const visiveis = base.filter(regra);
  const conta = (r) => base.filter(r).length;

  // No filtro "Em andamento", os concluídos ficam guardados embaixo.
  const concluidos = filtro === "andamento" ? base.filter(isConcluido) : [];

  return (
    <>
      <header className="cabeca">
        <p className="olho">{soProxima(freelas).length} {soProxima(freelas).length === 1 ? T.item : T.itens} no total</p>
        <h1 className="titulo">{cap(T.itens)}</h1>
      </header>

      <div className="ferramentas">
        <div className="linha-ferr">
          <label className="busca">
            <span className="sr">Buscar</span>
            <Icone nome="busca" />
            <input className="entrada" type="search" placeholder={`Buscar ${T.item} ou ${T.cliente}`} value={busca} onChange={(e) => setBusca(e.target.value)} />
          </label>
          <div className="alternar" role="group" aria-label="Forma de ver">
            <button type="button" aria-pressed={vista === "lista"} aria-label="Ver em lista" onClick={() => mudarVista("lista")}><Icone nome="lista" /></button>
            <button type="button" aria-pressed={vista === "quadro"} aria-label="Ver em quadro" onClick={() => mudarVista("quadro")}><Icone nome="quadro" /></button>
            {T.agenda && <button type="button" aria-pressed={vista === "semana"} aria-label="Ver a semana" onClick={() => mudarVista("semana")}><Icone nome="semana" /></button>}
          </div>
        </div>
        {vista === "lista" && (
          <div className="chips rolar" role="group" aria-label="Filtrar">
            {filtros.map(([k, rotulo, r]) => (
              <Chip key={k} ativo={filtro === k} cor={STATUS_COR[k]} onClick={() => setFiltro(k)}>{rotulo} <b>{conta(r)}</b></Chip>
            ))}
          </div>
        )}
        <div className="linha-ferr">
          <select className="seletor" value={cliente} onChange={(e) => setCliente(e.target.value)} aria-label="Cliente">
            <option value="">Todos os {T.clientes}</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <select className="seletor" value={ordem} onChange={(e) => setOrdem(e.target.value)} aria-label="Ordem">
            <option value="prazo">{T.agenda ? "Por data" : "Por prazo"}</option>
            <option value="valor">Por valor</option>
            <option value="recentes">Mais recentes</option>
          </select>
        </div>
      </div>

      {vista === "semana" ? (
        <Semana freelas={todasDaBusca} clientesPorId={clientesPorId} />
      ) : vista === "quadro" ? (
        <div className="quadro">
          {STATUSES.map((s) => {
            const itens = base.filter((f) => f.status === s && !(s === "Finalizado" && f.pago && !verConcluidos));
            const pagosEscondidos = s === "Finalizado" ? base.filter((f) => f.status === s && f.pago).length : 0;
            return (
              <section key={s} className="coluna" style={{ "--cor": STATUS_COR[s] }} aria-label={s}>
                <h3>{T.status[s]} <small>{itens.length}</small></h3>
                <p className="total">{brlCurto(somaCheia(itens))}{s === "Validação" ? " · prazo suspenso" : ""}</p>
                {itens.length === 0 && <p className="vazia">{s === "Finalizado" ? "Quando terminar, arraste ou marque aqui." : s === "Validação" || s === "Orçamento" ? "Nada esperando resposta." : "Nada nesta etapa."}</p>}
                {itens.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} onDuplicar={onDuplicar} semSelo onPago={s === "Finalizado" ? onPago : undefined} />)}
                {pagosEscondidos > 0 && (
                  <button type="button" className="ligacao" onClick={() => setVerConcluidos(!verConcluidos)}>
                    {verConcluidos ? "Esconder os pagos" : `Mostrar ${pagosEscondidos} já pagos`}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <>
          {visiveis.length === 0
            ? (freelas.length
              ? <p className="vazio">Nada com esse filtro. Tente outro, ou veja tod{T.g}s.</p>
              : (
                <section className="vazio-guia">
                  <h2>Sua lista começa aqui</h2>
                  <p>Cadastre {T.g === "a" ? "uma" : "um"} {T.item} com a data e o valor. O app avisa quando o prazo chegar perto e soma o que falta receber.</p>
                  <div className="botoes"><button type="button" className="botao" onClick={() => ir("/novo")}><Icone nome="mais" /> {novo(T)}</button></div>
                </section>
              ))
            : <div className="lista-projetos" style={{ borderTop: "2px solid var(--linha-forte)" }}>
                {visiveis.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} onDuplicar={onDuplicar} onPago={f.status === "Finalizado" ? onPago : undefined} />)}
              </div>}
          {base.length < todasDaBusca.length && (
            <p className="painel-dica">Do que se repete, aqui aparece só {T.g === "a" ? "a próxima" : "o próximo"} de cada horário. <button type="button" className="ligacao" onClick={() => mudarVista("semana")}>Ver a semana</button></p>
          )}
          {concluidos.length > 0 && (
            <section className="secao">
              <button type="button" className="botao fantasma cheio" onClick={() => setVerConcluidos(!verConcluidos)}>
                {verConcluidos ? "Esconder" : "Mostrar"} {concluidos.length} {concluidos.length === 1 ? "concluído e pago" : "concluídos e pagos"}
              </button>
              {verConcluidos && <div className="lista-projetos">{concluidos.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} onDuplicar={onDuplicar} esmaecido />)}</div>}
            </section>
          )}
        </>
      )}
    </>
  );
}
