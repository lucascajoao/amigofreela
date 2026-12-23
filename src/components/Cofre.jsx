// Proteção dos dados: antes de mostrar o app, garante a chave da conta (que abre
// com o próprio login) e o aceite da política de privacidade. Sem senha extra.
import { useEffect, useState } from "react";
import { doSite } from "../lib/plataforma.js";
import * as api from "../lib/api.js";
import * as cofre from "../lib/cofre.js";
import { Carregando, Girando, Icone } from "./ui.jsx";

export const SAIBA_MAIS = doSite("/seguranca/");

// Busca a chave da conta no servidor; se ainda não existe, cria uma.
// Sem internet, usa a cópia guardada neste aparelho.
async function chaveDaConta(sb, userId) {
  const local = await cofre.lembrarDoAparelho(userId);
  let doServidor;
  try { doServidor = await api.minhaChave(sb); }
  catch (err) { if (local) return local; throw err; }
  if (doServidor) {
    const k = await cofre.chaveDeB64(doServidor);
    await cofre.guardarNoAparelho(userId, k);
    return k;
  }
  // Conta que criou o cofre antigo (com senha) neste aparelho: a chave dela passa a valer.
  if (local) {
    const k = await cofre.chaveDeB64(await api.guardarMinhaChave(sb, await cofre.chaveParaB64(local)));
    await cofre.guardarNoAparelho(userId, k);
    return k;
  }
  if (await api.carregarCofre(sb, userId).catch(() => null)) return { precisaSenhaAntiga: true };
  const k = await cofre.chaveDeB64(await api.guardarMinhaChave(sb, await cofre.novaChaveB64()));
  await cofre.guardarNoAparelho(userId, k);
  return k;
}

function Aceite({ sb, userId, onPronto }) {
  const [aceite, setAceite] = useState(false);
  const [erro, setErro] = useState("");
  async function continuar(e) {
    e.preventDefault();
    if (!aceite) return setErro("Para continuar, marque que leu e aceita a política de privacidade.");
    try { await api.aceitarPrivacidade(sb, userId); onPronto(); }
    catch (err) { setErro(api.traduzErro(err)); }
  }
  return (
    <form className="passos-tela cofre-tela" onSubmit={continuar}>
      <p className="olho">antes de começar</p>
      <h1>Seus dados protegidos</h1>
      <p className="lead">Seus dados são protegidos por criptografia e só você, com o seu login, tem acesso a eles. <a href={SAIBA_MAIS} target="_blank" rel="noreferrer">Saiba mais</a></p>
      <label className="cofre-aceite">
        <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
        <span>Li e aceito a <a href={SAIBA_MAIS} target="_blank" rel="noreferrer">política de privacidade e segurança</a>.</span>
      </label>
      {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
      <button type="submit" className="botao cheio">Continuar</button>
    </form>
  );
}

// Só para quem chegou a criar o cofre com senha na versão anterior, em outro aparelho.
function SenhaAntiga({ sb, userId, onAberto }) {
  const [modo, setModo] = useState("senha");
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  async function abrir(e) {
    e.preventDefault();
    setAbrindo(true); setErro("");
    try {
      const registro = await api.carregarCofre(sb, userId);
      const k = modo === "senha" ? await cofre.abrirComSenha(registro, valor) : await cofre.abrirComCodigo(registro, valor);
      const valendo = await cofre.chaveDeB64(await api.guardarMinhaChave(sb, await cofre.chaveParaB64(k)));
      await cofre.guardarNoAparelho(userId, valendo);
      onAberto(valendo);
    } catch (err) {
      setErro(/COFRE_SENHA_ERRADA/.test(err.message) ? (modo === "senha" ? "Senha do cofre incorreta." : "Código incorreto.") : api.traduzErro(err));
      setAbrindo(false);
    }
  }
  return (
    <form className="passos-tela cofre-tela" onSubmit={abrir}>
      <p className="olho">só desta vez</p>
      <h1>Abrir seus dados</h1>
      <p>Você criou uma senha do cofre na versão anterior. Digite-a uma última vez: depois disso, seus dados abrem só com o login.</p>
      <label className="campo"><span>{modo === "senha" ? "Senha do cofre" : "Código de recuperação"}</span>
        <input type={modo === "senha" ? "password" : "text"} value={valor} onChange={(e) => setValor(e.target.value)} autoFocus />
      </label>
      {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
      <button type="submit" className="botao cheio" disabled={abrindo}>{abrindo ? <><Girando /> Abrindo…</> : "Abrir"}</button>
      <button type="button" className="ligacao" onClick={() => { setModo(modo === "senha" ? "codigo" : "senha"); setValor(""); setErro(""); }}>
        {modo === "senha" ? "Usar o código de recuperação" : "Usar a senha do cofre"}
      </button>
    </form>
  );
}

export default function PortaoCofre({ sb, userId, children }) {
  const [estado, setEstado] = useState({ fase: "carregando" });
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [k, aceite] = await Promise.all([chaveDaConta(sb, userId), api.aceitePrivacidade(sb, userId).catch(() => "?")]);
        if (!vivo) return;
        if (k.precisaSenhaAntiga) return setEstado({ fase: "senha-antiga", aceite });
        cofre.definirChave(k);
        setEstado({ fase: aceite ? "aberto" : "aceite" });
      } catch (err) {
        if (vivo) setEstado({ fase: "erro", erro: api.traduzErro(err) });
      }
    })();
    return () => { vivo = false; };
  }, [sb, userId]);

  if (estado.fase === "aberto") return children;
  if (estado.fase === "aceite") return <Aceite sb={sb} userId={userId} onPronto={() => setEstado({ fase: "aberto" })} />;
  if (estado.fase === "senha-antiga") {
    return <SenhaAntiga sb={sb} userId={userId} onAberto={(k) => { cofre.definirChave(k); setEstado({ fase: estado.aceite ? "aberto" : "aceite" }); }} />;
  }
  if (estado.fase === "erro") {
    return (
      <div className="carregando">
        <h1 style={{ fontSize: "2.2rem" }}>Não deu para abrir seus dados</h1>
        <p>{estado.erro}</p>
        <button type="button" className="botao" onClick={() => location.reload()}>Tentar de novo</button>
      </div>
    );
  }
  return <Carregando />;
}

// Perfil: aviso curto, com o link para a explicação completa.
export function CartaoSeguranca() {
  return (
    <section className="secao">
      <div className="secao-cabeca"><h2>Segurança</h2></div>
      <p className="seguranca-curta"><Icone nome="check" /> Seus dados são protegidos por criptografia. <a href={SAIBA_MAIS} target="_blank" rel="noreferrer">Saiba mais</a></p>
    </section>
  );
}
