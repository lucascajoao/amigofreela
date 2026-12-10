// Telas do cofre: criar, abrir num aparelho novo, recuperar com o código,
// e o cartão do Perfil para trocar a senha ou gerar um código novo.
import { useEffect, useState } from "react";
import * as api from "../lib/api.js";
import * as cofre from "../lib/cofre.js";
import { Carregando, Folha, Icone } from "./ui.jsx";

const POLITICA = "https://www.amigofreela.com.br/#privacidade";

function CamposSenha({ senha, repete, onSenha, onRepete, rotulo = "Senha do cofre" }) {
  return (
    <>
      <label className="campo"><span>{rotulo}</span>
        <input type="password" autoComplete="new-password" value={senha} onChange={(e) => onSenha(e.target.value)} placeholder="8 ou mais, com letras e números" />
      </label>
      <label className="campo"><span>Repita a senha</span>
        <input type="password" autoComplete="new-password" value={repete} onChange={(e) => onRepete(e.target.value)} />
      </label>
    </>
  );
}

const conferir = (senha, repete) => cofre.problemaSenhaCofre(senha) || (senha !== repete ? "As duas senhas não estão iguais." : "");

function baixarCodigo(codigo) {
  const texto = `AmigoFreela: código de recuperação do cofre\n\n${codigo}\n\nGuarde em lugar seguro. Com ele você cria uma nova senha do cofre se esquecer a atual.\nQuem tiver este código e o acesso à sua conta consegue abrir seus dados.\n`;
  const url = URL.createObjectURL(new Blob([texto], { type: "text/plain;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "amigofreela-codigo-de-recuperacao.txt" });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MostrarCodigo({ codigo, onPronto, botao = "Continuar" }) {
  const [guardou, setGuardou] = useState(false);
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="cofre-codigo">
      <p>Este é o seu <b>código de recuperação</b>. Se esquecer a senha do cofre, é com ele que você cria uma nova. Ele aparece só agora.</p>
      <p className="codigo" aria-label="Código de recuperação">{codigo}</p>
      <div className="botoes">
        <button type="button" className="botao linha pequeno" onClick={async () => { try { await navigator.clipboard.writeText(codigo); setCopiado(true); } catch { /* ok */ } }}>
          <Icone nome="copiar" /> {copiado ? "Copiado" : "Copiar"}
        </button>
        <button type="button" className="botao linha pequeno" onClick={() => baixarCodigo(codigo)}><Icone nome="baixar" /> Baixar arquivo</button>
      </div>
      <p className="letras-pequenas">Dica: guarde num gerenciador de senhas, num papel em casa ou num arquivo fora do celular. Não mande por mensagem para ninguém.</p>
      <label className="cofre-aceite">
        <input type="checkbox" checked={guardou} onChange={(e) => setGuardou(e.target.checked)} />
        <span>Guardei meu código num lugar seguro.</span>
      </label>
      <button type="button" className="botao cheio" disabled={!guardou} onClick={onPronto}>{botao}</button>
    </div>
  );
}

function Criar({ sb, userId, onAberto }) {
  const [senha, setSenha] = useState("");
  const [repete, setRepete] = useState("");
  const [aceite, setAceite] = useState(false);
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);
  const [pronto, setPronto] = useState(null);

  async function criar(e) {
    e.preventDefault();
    const p = conferir(senha, repete);
    if (p) return setErro(p);
    if (!aceite) return setErro("Para continuar, marque que leu e aceita a política de privacidade.");
    setErro(""); setCriando(true);
    try {
      const c = await cofre.criarCofre(senha);
      await api.salvarCofre(sb, userId, c.registro, true);
      await api.aceitarPrivacidade(sb, userId).catch(() => {});
      await cofre.guardarNoAparelho(userId, c.chave);
      setPronto(c);
    } catch (err) {
      setErro(api.traduzErro(err));
      setCriando(false);
    }
  }

  if (pronto) {
    return (
      <div className="passos-tela cofre-tela">
        <p className="olho">cofre criado</p>
        <h1>Guarde seu código</h1>
        <MostrarCodigo codigo={pronto.codigo} onPronto={() => onAberto(pronto.chave)} />
      </div>
    );
  }

  return (
    <form className="passos-tela cofre-tela" onSubmit={criar}>
      <p className="olho">antes de começar</p>
      <h1>Seu cofre</h1>
      <ul className="cofre-pontos">
        <li><b>Seus dados ficam trancados.</b> Nomes de clientes e pacientes, trabalhos, valores e observações são criptografados aqui no seu aparelho antes de ir para a internet.</li>
        <li><b>Nem nós conseguimos ler.</b> A chave fica só com você: a equipe do AmigoFreela, o servidor e qualquer pessoa sem a sua senha veem só um texto embaralhado.</li>
        <li><b>Você digita essa senha pouco.</b> Só ao entrar num aparelho novo. Pode ser diferente da senha de login.</li>
      </ul>
      <CamposSenha senha={senha} repete={repete} onSenha={setSenha} onRepete={setRepete} />
      <div className="letras-pequenas">
        <p>O que isso implica:</p>
        <ul>
          <li>Se você esquecer a senha do cofre, cria uma nova com o código de recuperação (mostrado no próximo passo) ou pelo Perfil, em um aparelho onde o cofre já esteja aberto.</li>
          <li>Se perder a senha, o código e todos os aparelhos com o cofre aberto, os dados trancados não podem ser recuperados por ninguém, nem por nós.</li>
          <li>Ficam fora do cofre, porque precisamos deles para a conta funcionar: email de login, nome e WhatsApp do perfil, profissão, datas e situação dos trabalhos (pago, em aberto), e o que você nos manda por feedback.</li>
        </ul>
      </div>
      <label className="cofre-aceite">
        <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
        <span>Li e aceito a <a href={POLITICA} target="_blank" rel="noreferrer">política de privacidade e os termos de uso</a>.</span>
      </label>
      {erro && <div role="alert" className="aviso">{erro}</div>}
      <button type="submit" className="botao cheio" disabled={criando}>{criando ? "Trancando…" : "Criar meu cofre"}</button>
    </form>
  );
}

function Abrir({ sb, userId, registro, onAberto }) {
  const [modo, setModo] = useState("senha");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");
  const [nova, setNova] = useState("");
  const [repete, setRepete] = useState("");
  const [erro, setErro] = useState("");
  const [abrindo, setAbrindo] = useState(false);

  async function abrir(e) {
    e.preventDefault();
    setErro("");
    if (modo === "codigo") { const p = conferir(nova, repete); if (p) return setErro(p); }
    setAbrindo(true);
    try {
      let chave;
      if (modo === "senha") chave = await cofre.abrirComSenha(registro, senha);
      else {
        chave = await cofre.abrirComCodigo(registro, codigo);
        await api.salvarCofre(sb, userId, await cofre.trancarComNovaSenha(chave, nova));
      }
      await cofre.guardarNoAparelho(userId, chave);
      onAberto(chave);
    } catch (err) {
      setErro(/COFRE_SENHA_ERRADA/.test(err.message) ? (modo === "senha" ? "Senha do cofre incorreta." : "Código de recuperação incorreto.") : api.traduzErro(err));
      setAbrindo(false);
    }
  }

  return (
    <form className="passos-tela cofre-tela" onSubmit={abrir}>
      <p className="olho">aparelho novo</p>
      <h1>{modo === "senha" ? "Abrir seu cofre" : "Nova senha do cofre"}</h1>
      {modo === "senha" ? (
        <>
          <p>Seus dados estão trancados. Digite a senha do cofre para abri-los neste aparelho.</p>
          <label className="campo"><span>Senha do cofre</span>
            <input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} autoFocus />
          </label>
        </>
      ) : (
        <>
          <p>Use o código de recuperação que você guardou ao criar o cofre e escolha uma senha nova.</p>
          <label className="campo"><span>Código de recuperação</span>
            <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          </label>
          <CamposSenha senha={nova} repete={repete} onSenha={setNova} onRepete={setRepete} rotulo="Nova senha do cofre" />
        </>
      )}
      {erro && <div role="alert" className="aviso">{erro}</div>}
      <button type="submit" className="botao cheio" disabled={abrindo}>{abrindo ? "Abrindo…" : modo === "senha" ? "Abrir" : "Salvar nova senha e abrir"}</button>
      <div className="botoes">
        <button type="button" className="ligacao" onClick={() => { setModo(modo === "senha" ? "codigo" : "senha"); setErro(""); }}>
          {modo === "senha" ? "Esqueci a senha do cofre" : "Lembrei a senha"}
        </button>
        <button type="button" className="ligacao" onClick={() => api.sair(sb)}>Sair da conta</button>
      </div>
      {modo === "codigo" && <p className="letras-pequenas">Sem a senha e sem o código? Se o cofre estiver aberto em outro aparelho seu, troque a senha por lá, no Perfil. Se não, os dados trancados não podem ser recuperados por ninguém.</p>}
    </form>
  );
}

// Só mostra o app depois que o cofre estiver aberto neste aparelho.
export default function PortaoCofre({ sb, userId, children }) {
  const [estado, setEstado] = useState({ fase: "carregando" });
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [registro, guardada] = await Promise.all([api.carregarCofre(sb, userId), cofre.lembrarDoAparelho(userId)]);
        if (!vivo) return;
        if (registro && guardada) { cofre.definirChave(guardada); setEstado({ fase: "aberto" }); }
        else if (registro) setEstado({ fase: "abrir", registro });
        else setEstado({ fase: "criar" });
      } catch (err) {
        if (vivo) setEstado({ fase: "erro", erro: api.traduzErro(err) });
      }
    })();
    return () => { vivo = false; };
  }, [sb, userId]);

  const aberto = (chave) => { cofre.definirChave(chave); setEstado({ fase: "aberto" }); };
  if (estado.fase === "aberto") return children;
  if (estado.fase === "criar") return <Criar sb={sb} userId={userId} onAberto={aberto} />;
  if (estado.fase === "abrir") return <Abrir sb={sb} userId={userId} registro={estado.registro} onAberto={aberto} />;
  if (estado.fase === "erro") {
    return (
      <div className="carregando">
        <h1 style={{ fontSize: "2.2rem" }}>Não deu para abrir o cofre</h1>
        <p>{estado.erro}</p>
        <button type="button" className="botao" onClick={() => location.reload()}>Tentar de novo</button>
      </div>
    );
  }
  return <Carregando />;
}

// Perfil: trocar a senha do cofre ou gerar um código novo (o cofre já está aberto aqui).
export function CartaoCofre({ sb, userId, onAviso }) {
  const [folha, setFolha] = useState(null); // "senha" | "codigo"
  const [senha, setSenha] = useState("");
  const [repete, setRepete] = useState("");
  const [erro, setErro] = useState("");
  const [codigo, setCodigo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const fechar = () => { setFolha(null); setSenha(""); setRepete(""); setErro(""); setCodigo(""); setSalvando(false); };

  async function trocarSenha(e) {
    e.preventDefault();
    const p = conferir(senha, repete);
    if (p) return setErro(p);
    setSalvando(true);
    try {
      await api.salvarCofre(sb, userId, await cofre.trancarComNovaSenha(cofre.chaveAtual(), senha));
      onAviso("Senha do cofre trocada");
      fechar();
    } catch (err) { setErro(api.traduzErro(err)); setSalvando(false); }
  }

  async function novoCodigo() {
    setSalvando(true);
    try {
      const r = await cofre.trancarComNovoCodigo(cofre.chaveAtual());
      await api.salvarCofre(sb, userId, r.campos);
      setCodigo(r.codigo);
    } catch (err) { setErro(api.traduzErro(err)); }
    setSalvando(false);
  }

  return (
    <section className="secao">
      <div className="secao-cabeca"><h2>Cofre</h2></div>
      <p className="olho" style={{ fontSize: ".95rem" }}>Seus clientes, trabalhos, valores e observações são criptografados neste aparelho. Só você tem a chave.</p>
      <div className="botoes" style={{ marginTop: ".8rem" }}>
        <button type="button" className="botao linha" onClick={() => setFolha("senha")}>Trocar senha do cofre</button>
        <button type="button" className="botao linha" onClick={() => setFolha("codigo")}>Gerar novo código de recuperação</button>
      </div>
      {folha === "senha" && (
        <Folha titulo="Trocar senha do cofre" onFechar={fechar}>
          <form className="form" onSubmit={trocarSenha}>
            <p>Não precisa da senha antiga: o cofre já está aberto neste aparelho. Nos outros aparelhos, use a nova a partir de agora.</p>
            <CamposSenha senha={senha} repete={repete} onSenha={setSenha} onRepete={setRepete} rotulo="Nova senha do cofre" />
            {erro && <div role="alert" className="aviso">{erro}</div>}
            <div className="botoes pilha">
              <button type="submit" className="botao" disabled={salvando}>{salvando ? "Salvando…" : "Salvar nova senha"}</button>
              <button type="button" className="botao fantasma" data-fechar onClick={fechar}>Cancelar</button>
            </div>
          </form>
        </Folha>
      )}
      {folha === "codigo" && (
        <Folha titulo="Novo código de recuperação" onFechar={fechar}>
          {codigo
            ? <MostrarCodigo codigo={codigo} onPronto={() => { onAviso("Novo código guardado"); fechar(); }} botao="Pronto" />
            : (
              <div className="form">
                <p>O código antigo para de funcionar e um novo aparece na tela. Faça isso se perdeu o código ou acha que alguém o viu.</p>
                {erro && <div role="alert" className="aviso">{erro}</div>}
                <div className="botoes pilha">
                  <button type="button" className="botao" disabled={salvando} onClick={novoCodigo}>{salvando ? "Gerando…" : "Gerar novo código"}</button>
                  <button type="button" className="botao fantasma" data-fechar onClick={fechar}>Cancelar</button>
                </div>
              </div>
            )}
        </Folha>
      )}
    </section>
  );
}
