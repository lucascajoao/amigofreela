import { compararPorNome, brlCurto, dataLonga, diasRestantes, isAtrasado, primeiroNome, saudacao, soma } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { CartaoProjeto, Contador, Icone } from "../components/ui.jsx";
import { novo, useTermos } from "../lib/profissoes.js";
import { semCobranca, venceu } from "../lib/pacote.js";
import { paraConfirmar, semFuturas } from "../lib/serie.js";
import Agenda from "../components/Agenda.jsx";

const MOSTRAR = 5; // aulas passadas sem marcar: as mais antigas primeiro

const n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;

export default function Hoje({ perfil, freelas, pagamentos = [], clientesPorId, onPago, onStatus, onConfirmarTodas, onImportar, destaque, semanas }) {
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
  // Mês do pacote ou parcela que já venceu entra na cobrança; antes do dia, ainda não é dívida.
  const cobrar = [...pagamentos.filter((f) => venceu(f)), ...freelas.filter((f) => f.status === "Finalizado" && !f.pago && !semCobranca(T, f))];
  const vazio = !freelas.length && !pagamentos.length;
  // Serviços: orçamentos esperando resposta (o mais antigo primeiro) e o que leva mais de um dia.
  const orcamentos = T.comOrcamento ? freelas.filter((f) => f.status === "Orçamento").sort((a, b) => (a.status_desde || "").localeCompare(b.status_desde || "")) : [];
  const fazendo = T.comOrcamento ? freelas.filter((f) => f.status === "Em processo" && !isAtrasado(f)) : [];
  const nf = [...freelas, ...pagamentos.filter((f) => f.pago || venceu(f))].filter((f) => f.nf === "A emitir");
  const aReceber = soma(semFuturas([...freelas, ...pagamentos]).filter((f) => !f.pago));
  const agora = [...atrasados, ...proximos];

  // No topo, só o que pede ação. O resto a semana e as listas abaixo já mostram.
  const aviso = atrasados.length > 0 && (T.agenda ? `${n(atrasados.length, T.item, T.itens)} para confirmar` : n(atrasados.length, `${T.item} atrasad${T.g}`, `${T.itens} atrasad${T.g}s`));
  const livre = ![agora, comCliente, cobrar, orcamentos, fazendo].some((l) => l.length);

  return (
    <>
      <header className="cabeca inicio">
        <div className="inicio-topo"><p className="olho">{dataLonga().replace("-feira", "")}</p>{semanas || null}</div>
        <h1 className="titulo">{saudacao().texto}, <em>{nome}</em></h1>
        {aviso && <button type="button" className="inicio-aviso" onClick={() => ir("/projetos?f=atrasados")}>{aviso} <Icone nome="seta" /></button>}
        {freelas.length > 0 && livre && <p className="lead">Nada apertando. Bom momento para respirar.</p>}
      </header>
      {freelas.length > 0 && <Agenda compacta freelas={freelas} clientesPorId={clientesPorId} onStatus={onStatus} onPago={onPago} />}
      {destaque}

      {vazio ? (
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
          <button type="button" className="inicio-receber" onClick={() => ir("/dinheiro")}>
            <span>A receber</span><strong><Contador valor={aReceber} formatar={brlCurto} /></strong><Icone nome="seta" />
          </button>

          <div className="duas-colunas">
            <div>
              {T.agenda ? atrasados.length > 0 && (
                <section className="secao">
                  <div className="secao-cabeca">
                    <h2>Para confirmar</h2>
                    {atrasados.length > MOSTRAR && <button type="button" className="ligacao" onClick={() => ir("/projetos?f=atrasados")}>ver tod{T.g}s</button>}
                  </div>
                  <p className="dica">{atrasados.length === 1 ? `Já passou da data. ${T.aconteceu ? T.aconteceu[0] : T.g === "a" ? "Foi dada" : "Aconteceu"}?` : `Já passaram da data. ${T.aconteceu ? T.aconteceu[1] : T.g === "a" ? "Foram dadas" : "Aconteceram"}?`} Marque para o app saber o que cobrar.</p>
                  <div className="lista-projetos">{atrasados.slice(0, MOSTRAR).map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} semSelo />)}</div>
                  <button type="button" className="botao linha pequeno confirmar-todas" onClick={() => onConfirmarTodas(atrasados)}>
                    <Icone nome="check" /> {atrasados.length === 1 ? `Marcar como ${T.status.Finalizado.toLowerCase()}` : `Marcar ${atrasados.length} como ${T.status.Finalizado.toLowerCase()}s`}
                  </button>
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
              {cobrar.length > 0 && <section className="secao">
                <div className="secao-cabeca"><h2>Para cobrar</h2><small>{brlCurto(soma(cobrar))}</small></div>
                <div className="lista-projetos">{cobrar.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} onPago={onPago} semSelo />)}</div>
              </section>}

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
