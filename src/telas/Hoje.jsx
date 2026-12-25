import { compararPorNome, brlCurto, dataLonga, diasRestantes, isAtrasado, primeiroNome, saudacao, soma } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { CartaoProjeto, Contador, Icone } from "../components/ui.jsx";
import { novo, retornoGratis, useTermos } from "../lib/profissoes.js";
import { paraConfirmar, semFuturas } from "../lib/serie.js";
import Agenda from "../components/Agenda.jsx";

const MOSTRAR = 5; // aulas passadas sem marcar: as mais antigas primeiro

const n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;

export default function Hoje({ perfil, freelas, clientesPorId, onPago, onStatus, onConfirmarTodas, onImportar, destaque, semanas, diaAgenda }) {
  const T = useTermos();
  const comValidacao = T.etapas.includes("Validação");
  const nome = primeiroNome(perfil.nome);
  const abrir = (f) => ir(`/projeto/${f.id}`);

  const atrasados = T.agenda ? paraConfirmar(freelas) : freelas.filter((f) => isAtrasado(f));
  // Quem marca horário: 7 dias contando hoje, senão a aula fixa de hoje entra duas vezes.
  const ate = T.agenda ? 6 : 7;
  const proximos = freelas
    .filter((f) => { const d = diasRestantes(f); return d !== null && d >= 0 && d <= ate; })
    .sort((a, b) => diasRestantes(a) - diasRestantes(b) || compararPorNome(a, b));
  const comCliente = freelas.filter((f) => f.status === "Validação");
  const cobrar = freelas.filter((f) => f.status === "Finalizado" && !f.pago && !retornoGratis(T, f));
  // Serviços: orçamentos esperando resposta (o mais antigo primeiro) e o que leva mais de um dia.
  const orcamentos = T.comOrcamento ? freelas.filter((f) => f.status === "Orçamento").sort((a, b) => (a.status_desde || "").localeCompare(b.status_desde || "")) : [];
  const fazendo = T.comOrcamento ? freelas.filter((f) => f.status === "Em processo" && !isAtrasado(f)) : [];
  const nf = freelas.filter((f) => f.nf === "A emitir");
  const aReceber = soma(semFuturas(freelas).filter((f) => !f.pago));
  const agora = [...atrasados, ...proximos];

  // Resumo em uma frase, como um amigo contaria.
  const partes = [];
  if (atrasados.length) partes.push(<strong key="a" className="tom-atraso">{T.agenda ? `${n(atrasados.length, T.item, T.itens)} para confirmar` : n(atrasados.length, `${T.item} atrasad${T.g}`, `${T.itens} atrasad${T.g}s`)}</strong>);
  if (proximos.length) partes.push(<strong key="s">{n(proximos.length, T.item, T.itens)} nos próximos 7 dias</strong>);
  if (cobrar.length) partes.push(<strong key="c">{n(cobrar.length, T.item, T.itens)} para cobrar</strong>);
  const frase = partes.length
    ? <>Você tem {partes.reduce((acc, p, i) => [...acc, i === 0 ? "" : i === partes.length - 1 ? " e " : ", ", p], [])}.</>
    : <>Nada apertando. Bom momento para respirar.</>;

  return (
    <>
      <header className="cabeca">
        <p className="olho">{dataLonga()}</p>
        <h1 className="titulo">{saudacao().texto},<br /><em>{nome}</em></h1>
        {freelas.length > 0 && <p className="lead">{frase}</p>}
        {semanas || null}
      </header>
      {freelas.length > 0 && <Agenda freelas={freelas} clientesPorId={clientesPorId} diaInicial={diaAgenda} onStatus={onStatus} onPago={onPago} />}
      {destaque}

      {freelas.length === 0 ? (
        <section className="boas-vindas">
          <h2>Vamos começar?</h2>
          <ol>
            <li>Cadastre {T.g === "a" ? "uma" : "um"} {T.item} {T.g === "a" ? "marcada" : T.comOrcamento ? "marcado, ou um orçamento," : "que está em andamento"}, com a data e o valor.</li>
            {comValidacao
              ? <li>Quando mandar para o {T.cliente} revisar, avise o app: o prazo fica suspenso enquanto ele não responde.</li>
              : <li>Depois {T.g === "a" ? "da" : "do"} {T.item}, marque como {T.status.Finalizado.toLowerCase()}.</li>}
            <li>Quando o dinheiro cair, toque em “Recebi”. O app soma tudo para você.</li>
          </ol>
          <div className="botoes">
            <button type="button" className="botao" onClick={() => ir("/novo")}><Icone nome="mais" /> {novo(T)}</button>
            <button type="button" className="botao linha" onClick={onImportar}><Icone nome="subir" /> Importar planilha</button>
          </div>
        </section>
      ) : (
        <>
          <div className="placar">
            <button type="button" onClick={() => ir("/dinheiro")}><strong className="tom-cobrar"><Contador valor={aReceber} formatar={brlCurto} /></strong><span>A receber</span></button>
            <button type="button" onClick={() => ir("/projetos?f=atrasados")}><strong className={atrasados.length ? "tom-atraso" : ""}>{atrasados.length}</strong><span>{T.agenda ? "Para confirmar" : "Atrasados"}</span></button>
            {comValidacao
              ? <button type="button" onClick={() => ir("/projetos?f=Validação")}><strong className="tom-suspenso">{comCliente.length}</strong><span>Com o cliente</span></button>
              : T.comOrcamento
              ? <button type="button" onClick={() => ir("/projetos?f=Orçamento")}><strong className="tom-suspenso">{orcamentos.length}</strong><span>{orcamentos.length === 1 ? "Orçamento" : "Orçamentos"}</span></button>
              : <button type="button" onClick={() => ir("/projetos")}><strong>{proximos.length}</strong><span>Em 7 dias</span></button>}
          </div>

          <div className="duas-colunas">
            <div>
              {T.agenda ? (
                <section className="secao">
                  <div className="secao-cabeca">
                    <h2>Para confirmar</h2>
                    {atrasados.length > MOSTRAR && <button type="button" className="ligacao" onClick={() => ir("/projetos?f=atrasados")}>ver tod{T.g}s</button>}
                  </div>
                  {atrasados.length === 0
                    ? <p className="vazio">Tudo que já passou está marcado.</p>
                    : (
                      <>
                        <p className="dica">{atrasados.length === 1 ? `Já passou da data. ${T.aconteceu ? T.aconteceu[0] : T.g === "a" ? "Foi dada" : "Aconteceu"}?` : `Já passaram da data. ${T.aconteceu ? T.aconteceu[1] : T.g === "a" ? "Foram dadas" : "Aconteceram"}?`} Marque para o app saber o que cobrar.</p>
                        <div className="lista-projetos">{atrasados.slice(0, MOSTRAR).map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} semSelo />)}</div>
                        <button type="button" className="botao linha pequeno confirmar-todas" onClick={() => onConfirmarTodas(atrasados)}>
                          <Icone nome="check" /> {atrasados.length === 1 ? `Marcar como ${T.status.Finalizado.toLowerCase()}` : `Marcar ${atrasados.length} como ${T.status.Finalizado.toLowerCase()}s`}
                        </button>
                      </>
                    )}
                </section>
              ) : <section className="secao">
                <div className="secao-cabeca"><h2>{T.secaoAgora}</h2><button type="button" className="ligacao" onClick={() => ir("/projetos")}>ver tod{T.g}s</button></div>
                {agora.length === 0
                  ? <p className="vazio">{T.vazioAgora}</p>
                  : <div className="lista-projetos">{agora.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} />)}</div>}
              </section>}

              {fazendo.length > 0 && (
                <section className="secao">
                  <div className="secao-cabeca"><h2>{T.status["Em processo"]}</h2></div>
                  <div className="lista-projetos">{fazendo.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} semSelo />)}</div>
                </section>
              )}
              {orcamentos.length > 0 && (
                <section className="secao">
                  <div className="secao-cabeca"><h2>Orçamentos</h2><small>{brlCurto(soma(orcamentos))} se fechar{orcamentos.length === 1 ? "" : "em"}</small></div>
                  <div className="lista-projetos">{orcamentos.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} semSelo />)}</div>
                </section>
              )}
              {comCliente.length > 0 && (
                <section className="secao">
                  <div className="secao-cabeca"><h2>Com o cliente</h2><small>prazo suspenso</small></div>
                  <div className="lista-projetos">{comCliente.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} semSelo />)}</div>
                </section>
              )}
            </div>

            <div>
              <section className="secao">
                <div className="secao-cabeca"><h2>Para cobrar</h2><small>{brlCurto(soma(cobrar))}</small></div>
                {cobrar.length === 0
                  ? <p className="vazio">Tudo que você {T.entregou} já foi pago.</p>
                  : <div className="lista-projetos">{cobrar.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} onPago={onPago} semSelo />)}</div>}
              </section>

              {nf.length > 0 && (
                <section className="secao">
                  <div className="secao-cabeca"><h2>{T.nota}</h2><button type="button" className="ligacao" onClick={() => ir("/nota/nova")}>cadastrar</button></div>
                  <div className="lista-projetos">{nf.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} />)}</div>
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
