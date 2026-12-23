import { useEffect, useState } from "react";
import { doSite, noCelular } from "../lib/plataforma.js";
import { cadastrar, entrar, entrarComGoogle, enviarRedefinicao, traduzErro } from "../lib/api.js";
import { problemaSenha } from "../lib/validacao.js";
import { Girando, Simbolo } from "./ui.jsx";

function LogoGoogle() {
  return (
    <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

// Quando o Google volta com erro (ex.: email sem convite do beta), o motivo
// vem no endereço. Lê, traduz e limpa o endereço.
function erroNaVolta() {
  if (typeof window === "undefined") return "";
  const busca = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#\/?/, ""));
  const desc = busca.get("error_description") || hash.get("error_description");
  if (!desc && !busca.get("error") && !hash.get("error")) return "";
  window.history.replaceState(null, "", window.location.pathname);
  return traduzErro({ message: desc || "Não foi possível entrar." });
}

export default function Auth({ sb }) {
  const [modo, setModo] = useState("entrar"); // entrar | cadastrar | esqueci
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  useEffect(() => { const e = erroNaVolta(); if (e) setErro(e); }, []);

  function trocar(m) { setModo(m); setErro(""); setAviso(""); }

  async function enviar(e) {
    e.preventDefault();
    setErro(""); setAviso("");
    const mail = email.trim();
    if (!mail) return setErro("Informe seu email.");
    if (modo === "entrar" && !senha) return setErro("Informe sua senha.");
    if (modo === "cadastrar" && problemaSenha(senha)) return setErro(problemaSenha(senha));
    setCarregando(true);
    try {
      if (modo === "entrar") {
        await entrar(sb, mail, senha);
      } else if (modo === "cadastrar") {
        const data = await cadastrar(sb, mail, senha);
        if (!data?.session) setAviso("Conta criada! Enviamos um link para o seu email. Confirme e depois entre.");
      } else {
        await enviarRedefinicao(sb, mail);
        setAviso("Se esse email tiver conta, você vai receber um link para criar uma nova senha.");
      }
    } catch (err) {
      setErro(traduzErro(err));
    } finally {
      setCarregando(false);
    }
  }

  async function google() {
    setErro(""); setAviso(""); setCarregando(true);
    try { await entrarComGoogle(sb); } // o navegador sai para o Google e volta logado
    catch (err) { setErro(traduzErro(err)); setCarregando(false); }
  }

  const botao = { entrar: "Entrar", cadastrar: "Criar conta grátis", esqueci: "Enviar link" }[modo];

  return (
    <div className="entrada-tela">
      <section className="vitrine">
        <div className="marca"><Simbolo /> <span>Amigo<b>Freela</b></span></div>
        <h1>Seus freelas<br /><em className="carimbo">em dia.</em></h1>
        <p className="lead">Prazos, clientes e pagamentos num lugar só. Para quem trabalha por conta própria: freelas, aulas, atendimentos, serviços.</p>
        <ul>
          <li><b>Prazos</b>Quando o trabalho está com o cliente, o prazo pausa. Quando volta com ajustes, você define o novo.</li>
          <li><b>Dinheiro</b>Quanto falta receber, de quem, e quanto já entrou no mês.</li>
          <li><b>Planilha</b>Traga sua planilha antiga e leve seus dados quando quiser.</li>
        </ul>
        <p className="convite-beta">Estamos em beta fechado. <a href={doSite("/#beta")}>Ainda não tem convite? Peça o seu.</a></p>
      </section>

      <form className="cartao-entrada" onSubmit={enviar} noValidate>
        {modo === "esqueci" ? (
          <h2 style={{ fontSize: "2.4rem" }}>Recuperar senha</h2>
        ) : (
          <div className="abas-entrada" role="group" aria-label="Entrar ou criar conta">
            <button type="button" aria-pressed={modo === "entrar"} onClick={() => trocar("entrar")}>Entrar</button>
            <button type="button" aria-pressed={modo === "cadastrar"} onClick={() => trocar("cadastrar")}>Criar conta</button>
          </div>
        )}
        {modo === "cadastrar" && <p className="olho">Beta fechado: use o email que recebeu o convite. <a href={doSite("/#beta")}>Pedir convite</a></p>}

        {modo !== "esqueci" && !noCelular() && <>
          <button type="button" className="botao linha cheio botao-google" onClick={google} disabled={carregando}>
            <LogoGoogle /> {modo === "cadastrar" ? "Criar conta com Google" : "Entrar com Google"}
          </button>
          <div className="ou"><span>ou com email</span></div>
        </>}

        <label className="campo"><span>Email</span>
          <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {modo !== "esqueci" && (
          <label className="campo"><span>Senha</span>
            <input type="password" autoComplete={modo === "cadastrar" ? "new-password" : "current-password"}
              placeholder={modo === "cadastrar" ? "8 ou mais, com letras e números" : ""} value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>
        )}

        {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
        {aviso && <div role="status" className="aviso ok">{aviso}</div>}

        <button type="submit" className="botao cheio" disabled={carregando}>{carregando ? <><Girando /> Aguarde…</> : botao}</button>

        {modo === "entrar" && <button type="button" className="ligacao" onClick={() => trocar("esqueci")}>Esqueci minha senha</button>}
        {modo === "esqueci" && <button type="button" className="ligacao" onClick={() => trocar("entrar")}>Voltar para entrar</button>}
      </form>
    </div>
  );
}
