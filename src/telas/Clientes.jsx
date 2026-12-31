import { useState } from "react";
import { brlCurto, isConcluido, prazoEfetivo, soma } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { BotaoQueExplica, CartaoProjeto, Folha, Girando, Icone } from "../components/ui.jsx";
import { cap, novo, useTermos } from "../lib/profissoes.js";
import { comoPaga } from "../lib/insights.js";
import { QuadroPacote } from "../components/Pacote.jsx";
import { ehPacote, ehPagamento, pacoteAtual } from "../lib/pacote.js";
import { horariosFixos, semFuturas, soProxima } from "../lib/serie.js";
import { HoraDoCliente } from "../components/Hora.jsx";

export const CORES_CLIENTE = ["#F5A03A", "#5CCDC1", "#B9A2F2", "#FF7A66", "#84CC87", "#6FA8E8", "#E987C4", "#D9B44A"];

export function Clientes({ clientes, freelas, onNovo }) {
  const T = useTermos();
  return (
    <>
      <header className="cabeca">
        <p className="olho">{T.perguntaClientes.replace("?", "").toLowerCase()}</p>
        <h1 className="titulo">{cap(T.clientes)}</h1>
      </header>
      {clientes.length === 0 && (
        <section className="vazio-guia">
          <h2>Ninguém aqui ainda</h2>
          <p>Cadastre seus {T.clientes} para ver, de cada um, quanto já pagou, quanto falta e quanto tempo costuma levar para pagar.</p>
        </section>
      )}
      <div className="grade-clientes">
        {clientes.map((c) => {
          const dele = freelas.filter((f) => f.client_id === c.id);
          const itens = semFuturas(dele); // com os pagamentos do pacote, que não são aulas
          const aulas = itens.filter((f) => !ehPagamento(f));
          const fixos = horariosFixos(dele.filter((f) => !ehPagamento(f)));
          const pacote = pacoteAtual(dele, c.id);
          const abertos = aulas.filter((f) => !isConcluido(f)).length;
          const deve = soma(itens.filter((f) => !f.pago));
          return (
            <button key={c.id} type="button" className="cliente-cartao" style={{ "--cor": c.cor }} onClick={() => ir(`/cliente/${c.id}`)}>
              <h3>{c.nome}</h3>
              <p>{aulas.length} {aulas.length === 1 ? T.item : T.itens} · {abertos} em aberto</p>
              {fixos.length > 0 && <p className="repete-texto"><Icone nome="repetir" /> {fixos.join(", ")}</p>}
              {pacote && <p className="repete-texto"><Icone nome="dinheiro" /> pacote de {brlCurto(pacote.valor)} por mês</p>}
              <div className="numeros">
                <div><b>{brlCurto(soma(itens))}</b><span>Total</span></div>
                <div><b className={deve ? "tom-cobrar" : ""}>{brlCurto(deve)}</b><span>A receber</span></div>
              </div>
            </button>
          );
        })}
        <button type="button" className="cliente-novo" onClick={onNovo}><Icone nome="mais" width="28" height="28" />Novo {T.cliente}</button>
      </div>
    </>
  );
}

export function Cliente({ c, freelas, clientesPorId, onEditar, onPago, minimoHora, pacote }) {
  const T = useTermos();
  if (!c) {
    return (
      <div className="cabeca">
        <h1 className="titulo">Não encontrado</h1>
        <div><button type="button" className="botao" onClick={() => ir("/clientes", { substituir: true })}>Ver {T.clientes}</button></div>
      </div>
    );
  }
  const tudo = freelas.filter((f) => f.client_id === c.id);
  const contam = soProxima(tudo); // para os totais: aulas e pagamentos do pacote
  const dele = tudo.filter((f) => !ehPagamento(f));
  const fixos = horariosFixos(dele);
  const itens = soProxima(dele).sort((a, b) => (prazoEfetivo(b) || "").localeCompare(prazoEfetivo(a) || ""));
  const ehDePacote = contam.some(ehPacote);
  const abertos = itens.filter((f) => !isConcluido(f));
  const fechados = itens.filter(isConcluido);
  const abrir = (f) => ir(`/projeto/${f.id}`);
  const paga = comoPaga(freelas, c.id);
  const quando = paga.porPacote ? "do vencimento" : T.daEntrega;
  return (
    <>
      <header className="cabeca" style={{ borderTop: `6px solid ${c.cor}`, marginTop: "1rem", paddingTop: "1.2rem" }}>
        <p className="olho">{T.cliente}</p>
        <h1 className="titulo">{c.nome}</h1>
        {fixos.length > 0 && <p className="repete-texto"><Icone nome="repetir" /> {cap(fixos.join(", "))}</p>}
        {c.obs && <p className="cliente-obs">{c.obs}</p>}
        {(paga.diasTipicos != null || paga.devendoHa) && (
          <p className="como-paga">
            {paga.diasTipicos != null && <>Costuma pagar {paga.diasTipicos === 0 ? `no dia ${quando}` : <>uns <b>{paga.diasTipicos} dias</b> depois {quando}</>}. </>}
            {paga.devendoHa ? <>{paga.devendoTipo === "pacote" ? "O pacote venceu" : paga.devendoTipo === "parcela" ? "Tem parcela vencida" : <>Tem {T.item} {T.entregue}</>} há <b className="tom-cobrar">{paga.devendoHa} {paga.devendoHa === 1 ? "dia" : "dias"}</b>{paga.devendoTipo === "trabalho" ? " sem pagamento." : "."}</> : null}
          </p>
        )}
        {minimoHora > 0 && <HoraDoCliente freelas={itens} minimo={minimoHora} />}
        <div className="botoes" style={{ marginTop: ".6rem" }}>
          <button type="button" className="botao pequeno" onClick={() => ir(`/novo?cliente=${c.id}`)}><Icone nome="mais" /> {novo(T)}</button>
          <button type="button" className="botao pequeno linha" onClick={() => onEditar(c)}><Icone nome="editar" /> Editar</button>
        </div>
      </header>
      <div className="placar">
        <div><strong>{brlCurto(soma(semFuturas(contam)))}</strong><span>Total</span></div>
        <div><strong className="tom-feito">{brlCurto(soma(contam.filter((f) => f.pago)))}</strong><span>Recebido</span></div>
        <div><strong className="tom-cobrar">{brlCurto(soma(semFuturas(contam).filter((f) => !f.pago)))}</strong><span>A receber</span></div>
      </div>
      {T.pacote && pacote && <QuadroPacote cliente={c} freelas={freelas} onPago={onPago} {...pacote} />}
      <section className="secao">
        <div className="secao-cabeca"><h2>{ehDePacote ? `${cap(T.itens)} em aberto` : "Em aberto"}</h2><small>{abertos.length}</small></div>
        {abertos.length === 0
          ? <p className="vazio">Nada em aberto com {c.nome}.</p>
          : <div className="lista-projetos">{abertos.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} onPago={f.status === "Finalizado" ? onPago : undefined} />)}</div>}
      </section>
      {fechados.length > 0 && (
        <section className="secao">
          <div className="secao-cabeca"><h2>Histórico</h2><small>{fechados.length} concluíd{T.g}s e pag{T.g}s</small></div>
          <div className="lista-projetos">{fechados.map((f) => <CartaoProjeto key={f.id} f={f} cliente={c} onAbrir={abrir} semSelo />)}</div>
        </section>
      )}
    </>
  );
}

export function FolhaCliente({ inicial, onSalvar, onExcluir, onFechar }) {
  const T = useTermos();
  const [c, setC] = useState({ nome: "", cor: CORES_CLIENTE[0], obs: "", ...inicial });
  const [salvando, setSalvando] = useState(false);
  async function salvar(e) {
    e.preventDefault();
    if (!c.nome.trim()) return;
    setSalvando(true);
    const ok = await onSalvar(c);
    if (!ok) setSalvando(false);
  }
  return (
    <Folha titulo={c.id ? `Editar ${T.cliente}` : `Novo ${T.cliente}`} onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        <label className="campo"><span>Nome</span>
          <input id="nome-cliente" value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} placeholder={T.exCliente} />
        </label>
        <div className="campo">
          <span>Cor</span>
          <div className="cores">
            {CORES_CLIENTE.map((cor) => (
              <button key={cor} type="button" aria-label={`Cor ${cor}`} aria-pressed={c.cor === cor} style={{ "--c": cor }} onClick={() => setC({ ...c, cor })} />
            ))}
          </div>
        </div>
        <label className="campo"><span>Observações <small>(opcional)</small></span>
          <textarea rows={3} maxLength={1000} value={c.obs || ""} onChange={(e) => setC({ ...c, obs: e.target.value })} placeholder={T.exObsCliente} />
        </label>
        <div className="botoes pilha">
          <BotaoQueExplica type="submit" pronto={!!c.nome.trim()} ocupado={salvando} motivo="Escreva o nome primeiro."
            onExplicar={() => document.getElementById("nome-cliente")?.focus()}>{salvando ? <><Girando /> Salvando…</> : "Salvar"}</BotaoQueExplica>
          {c.id && <button type="button" className="botao perigo" onClick={() => onExcluir(c)}>Excluir</button>}
          <button type="button" className="botao fantasma" data-fechar onClick={onFechar}>Cancelar</button>
        </div>
      </form>
    </Folha>
  );
}
