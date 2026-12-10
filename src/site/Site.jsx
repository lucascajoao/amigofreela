// Site público (amigofreela.com.br): apresentação e formulário do beta.
import { useEffect, useState } from "react";
import { Simbolo } from "../components/ui.jsx";
import { formatarWhatsapp, soDigitos, whatsappValido } from "../lib/validacao.js";
import { registrarDeVerdade } from "./metricas.js";

const PROFISSOES = [
  ["freela", "Freelancer", "Design, texto, vídeo, foto, programação…"],
  ["saude", "Profissional da saúde", "Psicologia, medicina, odontologia, nutrição…"],
  ["aulas", "Aulas particulares", "Reforço, idiomas, música, esportes…"],
  ["servicos", "Prestador de serviços", "Consultoria, manutenção, eventos…"],
  ["outra", "Outra", "Conta pra gente qual"],
];
const ORGANIZA = ["Planilha", "Caderno ou papel", "Notas do celular", "Outro app", "De cabeça"];

// Já entrou no app neste aparelho? (o login fica guardado no navegador)
function temLogin() {
  try { return Object.keys(localStorage).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token")); } catch { return false; }
}

async function levaDeVerdade() {
  const [{ supabase }, { levaAtual }] = await Promise.all([import("../lib/supabase.js"), import("../lib/api.js")]);
  return levaAtual(supabase);
}

// "26 vagas disponíveis" / "1 vaga disponível"
export function textoVagas(l) {
  return l.restantes === 1 ? "1 vaga disponível" : `${l.restantes} vagas disponíveis`;
}

export default function Site({ enviar, carregarLeva = levaDeVerdade, registrar = registrarDeVerdade }) {
  const logado = temLogin();
  const [leva, setLeva] = useState(null);
  useEffect(() => { registrar("visita"); }, [registrar]);
  useEffect(() => {
    let vivo = true;
    carregarLeva().then((l) => { if (vivo) setLeva(l); }).catch(() => {});
    return () => { vivo = false; };
  }, [carregarLeva]);
  return (
    <div className="site">
      <header className="site-topo">
        <a className="marca" href="#inicio" aria-label="AmigoFreela, início"><Simbolo /> <span>Amigo<b>Freela</b></span></a>
        <nav aria-label="Atalhos">
          <a href="#beta" className="so-largo">Beta</a>
          <a href="#perguntas" className="so-largo">Perguntas</a>
          <a href="/app/" className="botao pequeno linha">{logado ? "Abrir o app" : "Entrar"}</a>
        </nav>
      </header>

      <main id="inicio">
        <section className="site-heroi">
          <p className="olho">
            {!leva ? "Beta fechado · vagas limitadas"
              : leva.cheia ? "Beta fechado · vagas esgotadas por enquanto"
                : <>Beta fechado · <b className="site-restam">{textoVagas(leva)}</b></>}
          </p>
          <h1>Seu trabalho<br /><em className="carimbo">em dia.</em></h1>
          <p className="lead">Prazos, clientes, pagamentos e notas fiscais num lugar só. Feito para quem trabalha por conta própria.</p>
          <ol className="site-mini-passos" aria-label="Como entrar">
            <li><b>1.</b> Preencha nome, email e o que você faz <small>(1 minuto)</small></li>
            <li><b>2.</b> A gente libera seu acesso e avisa</li>
            <li><b>3.</b> Você usa de graça durante o beta</li>
          </ol>
          <div className="botoes">
            <a href="#beta" className="botao" onClick={() => registrar("clicou_participar")}>{leva?.cheia ? "Entrar na lista da próxima leva" : "Quero participar do beta"}</a>
            <a href="/app/" className="ligacao">Já tenho convite: entrar</a>
          </div>
        </section>

        <section className="site-secao" aria-labelledby="para-quem">
          <h2 id="para-quem">Para quem é</h2>
          <p className="site-sub">Você escolhe a sua profissão e o app fala a sua língua: projeto, atendimento, aula ou serviço.</p>
          <ul className="site-grade">
            <li><b>Freelancers</b><span>Projetos, prazos de entrega e o vai e volta com o cliente.</span></li>
            <li><b>Profissionais da saúde</b><span>Psicologia, medicina, odontologia, nutrição: agenda da semana, pacientes por iniciais, recibos e Receita Saúde.</span></li>
            <li><b>Aulas particulares</b><span>Aulas marcadas e dadas, alunos e o que falta receber.</span></li>
            <li><b>Prestadores de serviço</b><span>Serviços, clientes e cobranças, sem planilha.</span></li>
          </ul>
        </section>

        <section className="site-secao" aria-labelledby="o-que-faz">
          <h2 id="o-que-faz">O que ele faz por você</h2>
          <ol className="site-lista">
            <li><b>Prazos que entendem o seu trabalho</b><span>Quando o trabalho está com o cliente, o prazo pausa. Voltou com ajustes? Você define o novo.</span></li>
            <li><b>Quem te deve, e quanto</b><span>O que falta receber, de quem, e o que já entrou no mês. Um toque marca como recebido.</span></li>
            <li><b>Notas e recibos organizados</b><span>Junte os pagamentos em cada nota fiscal ou recibo. Para a saúde, Receita Saúde.</span></li>
            <li><b>Pronto para a contabilidade</b><span>Planilhas por período e um resumo para mandar por email.</span></li>
            <li><b>Seus dados são seus</b><span>Traga sua planilha antiga e leve tudo quando quiser.</span></li>
          </ol>
        </section>

        <section className="site-secao" aria-labelledby="como-beta">
          <h2 id="como-beta">Como funciona o beta</h2>
          <ol className="site-passos">
            <li><i>1</i><span><b>Você pede o convite</b> no formulário abaixo. Só nome, email e o que você faz.</span></li>
            <li><i>2</i><span><b>Liberamos aos poucos</b>, para acompanhar cada pessoa de perto, e avisamos pelo WhatsApp ou email.</span></li>
            <li><i>3</i><span><b>Você usa de graça</b> e conta o que achou. É isso que vai decidir o que o AmigoFreela vira.</span></li>
          </ol>
        </section>

        <FormBeta enviar={enviar} leva={leva} registrar={registrar} />

        <section className="site-secao" id="perguntas" aria-labelledby="perguntas-titulo">
          <h2 id="perguntas-titulo">Perguntas</h2>
          <div className="site-perguntas">
            <details><summary>Quanto custa?</summary><p>Durante o beta, nada. Antes de começar a cobrar, avisamos com antecedência, e você decide se continua.</p></details>
            <details><summary>Funciona no celular?</summary><p>Sim. Roda no navegador do celular e do computador, e dá para instalar na tela inicial como um app.</p></details>
            <details><summary>Meus dados ficam seguros?</summary><p>Sim. Tudo o que você cadastra é criptografado no seu aparelho antes de ir para o servidor, com uma senha que só você tem. Nem a equipe do AmigoFreela consegue ler. Você exporta tudo em planilha e pode apagar a conta quando quiser. <a href="#privacidade">Ver os detalhes</a></p></details>
            <details><summary>Por que beta fechado?</summary><p>Para acompanhar de perto cada pessoa que entra e ajustar o app ao que vocês realmente precisam, antes de abrir para todo mundo.</p></details>
          </div>
        </section>

        <section className="site-secao site-privacidade" id="privacidade" aria-labelledby="privacidade-titulo">
          <h2 id="privacidade-titulo">Privacidade e segurança</h2>
          <p className="lead">Seus dados de trabalho são criptografados no seu aparelho. <b>Nem a equipe do AmigoFreela consegue ler.</b></p>
          <div className="site-privacidade-grade">
            <div><h3>Criptografia de ponta a ponta</h3>
              <p>Nomes de clientes e pacientes, descrições dos trabalhos, valores, números de notas e observações são trancados no seu celular ou computador <b>antes</b> de ir para a internet, com uma chave que só você tem: a senha do cofre.</p>
              <p className="letras-pequenas">Usamos AES-256-GCM, padrão de mercado para dados sigilosos, e a chave é protegida por PBKDF2 com 600 mil rodadas. O servidor recebe só texto embaralhado. Nem quem administra o sistema, nem a empresa de hospedagem, nem alguém que invadisse o banco conseguiria ler. Se a Justiça exigir dados, só existe para entregar o que está fora do cofre: o conteúdo trancado não abre sem a sua senha.</p>
            </div>
            <div><h3>Guardados no Supabase, com camadas de proteção</h3>
              <p>Os dados ficam no Supabase, um banco de dados profissional, com conexão criptografada (HTTPS) e criptografia do disco.</p>
              <p className="letras-pequenas">Além do cofre, cada conta só acessa as próprias linhas do banco: essa trava fica no próprio banco de dados, não só na tela. A senha de login é guardada cifrada pelo sistema de autenticação, nunca em texto. O site é servido pela Vercel, também com HTTPS.</p>
            </div>
            <div><h3>O que fica fora do cofre</h3>
              <p>Só o necessário para a sua conta funcionar e para a gente falar com você.</p>
              <ul className="letras-pequenas">
                <li>Email de login.</li>
                <li>Do perfil: nome, WhatsApp, foto e profissão.</li>
                <li>Datas, horários e situação dos trabalhos (em aberto, pago), sem nomes nem valores.</li>
                <li>O que você nos manda por feedback e pesquisas.</li>
                <li>Do formulário do beta: nome, email, WhatsApp e respostas, usados para liberar seu acesso.</li>
                <li>No site, só contamos visitas e cliques como números por dia, sem cookies de rastreamento e sem saber quem é quem.</li>
              </ul>
              <p className="letras-pequenas">Essas informações têm acesso restrito e são usadas só para o funcionamento do app e o suporte.</p>
            </div>
            <div><h3>Se você esquecer a senha do cofre</h3>
              <p>Crie uma nova com o <b>código de recuperação</b>, ou pelo Perfil, num aparelho onde o cofre já está aberto.</p>
              <p className="letras-pequenas">Como só você tem a chave, se perder a senha, o código e todos os aparelhos com o cofre aberto, ninguém consegue recuperar os dados trancados, nem nós. Por isso pedimos para guardar o código num lugar seguro.</p>
            </div>
            <div><h3>Para que usamos</h3>
              <p>Para o app funcionar, liberar os convites, falar com você sobre o beta e melhorar o produto. <b>Não vendemos, não alugamos e não repassamos seus dados</b>, e não usamos para anúncios.</p>
            </div>
            <div><h3>Pacientes e dados de saúde</h3>
              <p>O AmigoFreela <b>não é prontuário</b>.</p>
              <p className="letras-pequenas">Mesmo com o cofre, use iniciais ou apelidos para pacientes e anote só o administrativo (horário, pagamento). Informações clínicas devem ficar no seu prontuário oficial.</p>
            </div>
            <div><h3>Seus direitos (LGPD)</h3>
              <p>Você pode ver, corrigir, levar e apagar seus dados quando quiser.</p>
              <p className="letras-pequenas">No app: Perfil → Exportar tudo baixa seus dados em planilha, e Excluir minha conta apaga tudo de vez. Para qualquer outro pedido, use o botão “Dar feedback” no app ou responda à mensagem do convite.</p>
            </div>
          </div>
          <p className="letras-pequenas site-aceite-nota">Ao pedir o convite e ao criar o seu cofre no app, você confirma que leu e aceita estas regras. O AmigoFreela é um projeto independente em fase beta; este texto descreve exatamente o que fazemos hoje e pode mudar conforme o produto evolui. Mudanças importantes serão avisadas no app antes de valerem. Última atualização: dezembro de 2026.</p>
        </section>
      </main>

      <footer className="site-rodape">
        <span className="marca"><Simbolo /> <span>Amigo<b>Freela</b></span></span>
        <span>© {new Date().getFullYear()} AmigoFreela</span>
        <a href="/app/">Entrar</a>
        <a href="#privacidade">Privacidade</a>
      </footer>
    </div>
  );
}

// Envia de verdade para o Supabase (carregado só na hora, para o site abrir leve).
async function enviarDeVerdade(dados) {
  const [{ supabase }, { pedirAcessoBeta }] = await Promise.all([import("../lib/supabase.js"), import("../lib/api.js")]);
  if (!supabase) throw new Error("O formulário está fora do ar agora. Tente de novo mais tarde.");
  return pedirAcessoBeta(supabase, dados);
}

function traduz(err) {
  const msg = err?.message || "";
  if (/failed to fetch|network/i.test(msg)) return "Sem conexão. Confira a internet e tente de novo.";
  if (/muitos pedidos/i.test(msg)) return "Muita gente pedindo agora. Tente de novo em alguns minutos.";
  if (/email_check/.test(msg)) return "Esse email não parece válido.";
  return "Não foi possível enviar agora. Tente de novo em instantes.";
}

function BarraLeva({ leva }) {
  const usadas = Math.min(leva.vagas, leva.aprovados);
  return (
    <div className="site-leva">
      <div className="site-leva-texto">
        <b>{leva.cheia ? "Vagas esgotadas por enquanto" : textoVagas(leva)}</b>
      </div>
      <div className="site-leva-barra" role="meter" aria-label="Vagas preenchidas"
        aria-valuemin={0} aria-valuemax={leva.vagas} aria-valuenow={usadas} aria-valuetext={`${usadas} de ${leva.vagas} vagas preenchidas`}>
        <i style={{ width: `${(usadas / leva.vagas) * 100}%` }} />
      </div>
    </div>
  );
}

export function FormBeta({ enviar = enviarDeVerdade, leva = null, registrar = () => {} }) {
  const cheia = !!leva?.cheia;
  const [f, setF] = useState({ nome: "", email: "", whatsapp: "", profissao: "", profissao_detalhe: "", organiza: [], maior_dor: "", origem: "", aceite: false, site: "" });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [pronto, setPronto] = useState(null);
  const muda = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const alterna = (o) => setF((x) => ({ ...x, organiza: x.organiza.includes(o) ? x.organiza.filter((y) => y !== o) : [...x.organiza, o] }));

  async function submeter(e) {
    e.preventDefault();
    setErro("");
    if (f.site) return setPronto({ nome: f.nome, canal: "email" }); // robô preencheu o campo escondido
    if (f.nome.trim().length < 2) return setErro("Diga seu nome.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return setErro("Confira o email.");
    if (f.whatsapp && !whatsappValido(f.whatsapp)) return setErro("Esse WhatsApp não parece certo. Use o DDD, por exemplo (11) 91234-5678.");
    if (!f.profissao) return setErro("Escolha o que você faz.");
    if (f.profissao === "outra" && !f.profissao_detalhe.trim()) return setErro("Conte qual é a sua profissão.");
    if (!f.aceite) return setErro("Para entrar na lista, marque que leu e aceita a política de privacidade.");
    setEnviando(true);
    try {
      await enviar({ ...f, whatsapp: soDigitos(f.whatsapp), como_organiza: f.organiza.join(", ") });
      setPronto({ nome: f.nome.trim().split(/\s+/)[0], canal: f.whatsapp ? "WhatsApp" : "email" });
      registrar("enviou");
    } catch (err) {
      setErro(traduz(err));
    } finally {
      setEnviando(false);
    }
  }

  async function compartilhar() {
    const dados = { title: "AmigoFreela", text: "Achei um app para organizar prazos, clientes e pagamentos de quem trabalha por conta própria. Está em beta:", url: "https://amigofreela.com.br" };
    try {
      if (navigator.share) await navigator.share(dados);
      else { await navigator.clipboard.writeText(`${dados.text} ${dados.url}`); setPronto((p) => ({ ...p, copiado: true })); }
    } catch { /* a pessoa cancelou */ }
  }

  if (pronto) {
    return (
      <section className="site-secao site-form pronto" id="beta" aria-live="polite">
        <h2>Pedido recebido{pronto.nome ? `, ${pronto.nome}` : ""}!</h2>
        <p className="lead">{cheia
          ? `Você está na lista da próxima leva. Quando ela abrir e a sua vaga for liberada, avisamos pelo ${pronto.canal}.`
          : `Você está na lista. Quando a sua vaga for liberada, avisamos pelo ${pronto.canal}.`}</p>
        <p>Conhece alguém que também trabalha por conta própria? Mande o convite:</p>
        <div className="botoes">
          <button type="button" className="botao linha" onClick={compartilhar}>{pronto.copiado ? "Link copiado" : "Compartilhar o AmigoFreela"}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="site-secao site-form" id="beta" aria-labelledby="beta-titulo">
      <h2 id="beta-titulo">{cheia ? "Entre na lista da próxima leva" : "Peça seu convite"}</h2>
      <p className="site-sub">{cheia
        ? "As vagas desta rodada acabaram. Deixe seu pedido agora e você entra na próxima. Grátis durante o beta."
        : "Grátis durante o beta. Quanto mais você contar, melhor a gente entende como ajudar."}</p>
      {leva && <BarraLeva leva={leva} />}
      <form className="form" onSubmit={submeter} noValidate onFocus={() => registrar("comecou_form")}>
        <div className="duas">
          <label className="campo"><span>Seu nome</span>
            <input autoComplete="name" value={f.nome} maxLength={120} onChange={(e) => muda("nome", e.target.value)} />
          </label>
          <label className="campo"><span>Email</span>
            <input type="email" inputMode="email" autoComplete="email" value={f.email} maxLength={200} onChange={(e) => muda("email", e.target.value)} />
          </label>
        </div>
        <label className="campo"><span>WhatsApp <small>(opcional, é por onde avisamos mais rápido)</small></span>
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 91234-5678" value={f.whatsapp} onChange={(e) => muda("whatsapp", formatarWhatsapp(e.target.value))} />
        </label>

        <div className="campo">
          <span>O que você faz?</span>
          <div className="profissoes" role="radiogroup" aria-label="O que você faz">
            {PROFISSOES.map(([k, nome, desc]) => (
              <button key={k} type="button" role="radio" aria-checked={f.profissao === k} onClick={() => muda("profissao", k)}>
                <b>{nome}</b><small>{desc}</small>
              </button>
            ))}
          </div>
        </div>
        {(f.profissao === "outra" || f.profissao === "saude") && (
          <label className="campo"><span>{f.profissao === "saude" ? <>Qual área? <small>(opcional)</small></> : "Qual?"}</span>
            <input value={f.profissao_detalhe} maxLength={120} onChange={(e) => muda("profissao_detalhe", e.target.value)} />
          </label>
        )}

        <details className="site-mais">
        <summary>Quer contar mais sobre o seu trabalho? <small>(opcional, ajuda muito)</small></summary>
        <div className="campo">
          <span>Como você organiza o trabalho hoje? <small>(pode marcar mais de um)</small></span>
          <div className="chips" role="group" aria-label="Como organiza hoje">
            {ORGANIZA.map((o) => (
              <button key={o} type="button" className="chip" aria-pressed={f.organiza.includes(o)} onClick={() => alterna(o)}>{o}</button>
            ))}
          </div>
        </div>
        <label className="campo"><span>Qual a sua maior dificuldade hoje?</span>
          <textarea rows={3} maxLength={1500} value={f.maior_dor} onChange={(e) => muda("maior_dor", e.target.value)} placeholder="Ex.: esqueço de cobrar, perco prazo, a nota fiscal vira bagunça no fim do mês…" />
        </label>
        <label className="campo"><span>Como conheceu o AmigoFreela? <small>(opcional)</small></span>
          <input value={f.origem} maxLength={200} onChange={(e) => muda("origem", e.target.value)} />
        </label>
        </details>
        <label className="site-escondido" aria-hidden="true">Não preencha<input tabIndex={-1} autoComplete="off" value={f.site} onChange={(e) => muda("site", e.target.value)} /></label>

        <label className="site-aceite">
          <input type="checkbox" checked={f.aceite} onChange={(e) => muda("aceite", e.target.checked)} />
          <span>Li e aceito a <a href="#privacidade">política de privacidade e segurança</a> e concordo em receber contato sobre o beta.</span>
        </label>

        {erro && <div role="alert" className="aviso">{erro}</div>}
        <button type="submit" className="botao cheio" disabled={enviando}>{enviando ? "Enviando…" : cheia ? "Entrar na lista da próxima leva" : "Quero meu convite"}</button>
      </form>
    </section>
  );
}
