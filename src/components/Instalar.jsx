import { useEffect, useState } from "react";
import { adiar, aoMudarConvite, instalar, janelaJaMostrada, marcarJanela, modoInstalar } from "../lib/instalar.js";
import { Folha } from "./ui.jsx";

// Passo a passo para cada caso em que o navegador não oferece o botão de instalar.
function Passos({ modo }) {
  if (modo === "iphone") return (
    <ol className="passos-instalar">
      <li>Toque em <b>Compartilhar</b> (o quadrado com a seta, embaixo no Safari).</li>
      <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
      <li>Toque em <b>Adicionar</b>.</li>
    </ol>
  );
  if (modo === "outro-app") return (
    <ol className="passos-instalar">
      <li>Toque nos <b>três pontinhos</b> no canto da tela.</li>
      <li>Escolha <b>Abrir no navegador</b> (Chrome ou Safari).</li>
      <li>Lá, entre no AmigoFreela e siga o aviso para instalar.</li>
    </ol>
  );
  return (
    <ol className="passos-instalar">
      <li>Toque nos <b>três pontinhos</b> do navegador, no canto de cima.</li>
      <li>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
      <li>Confirme em <b>Instalar</b>.</li>
    </ol>
  );
}

const TEXTO = {
  "outro-app": "Você abriu o AmigoFreela dentro de outro app. Para instalar no celular, abra o link no navegador primeiro.",
  padrao: "Instale o AmigoFreela no celular: ele abre direto da tela inicial, como um app.",
};

function useModo() {
  const [modo, setModo] = useState(() => modoInstalar());
  useEffect(() => aoMudarConvite(() => setModo(modoInstalar())), []);
  return [modo, setModo];
}

// Cartão em Hoje.
export default function CartaoInstalar() {
  const [modo, setModo] = useModo();
  const [passos, setPassos] = useState(false);
  if (!modo) return null;
  const fechar = () => { adiar(); setModo(null); };
  return (
    <section className="cartao-pesquisa cartao-instalar" aria-label="Instalar o app">
      <div>
        <p className="rotulo-pequeno">Dica</p>
        <p>{TEXTO[modo] || TEXTO.padrao}</p>
        {passos && <Passos modo={modo} />}
      </div>
      <div className="botoes">
        {modo === "android"
          ? <button type="button" className="botao pequeno" onClick={async () => { await instalar(); setModo(modoInstalar()); }}>Instalar</button>
          : !passos && <button type="button" className="botao pequeno" onClick={() => setPassos(true)}>{modo === "outro-app" ? "Como abrir" : "Como instalar"}</button>}
        <button type="button" className="ligacao" onClick={fechar}>Agora não</button>
      </div>
    </section>
  );
}

// Janela que aparece sozinha, uma vez por aparelho, pouco depois de abrir o app no celular.
export function JanelaInstalar() {
  const [modo, setModo] = useModo();
  const [aberta, setAberta] = useState(false);
  useEffect(() => {
    if (janelaJaMostrada()) return;
    const t = setTimeout(() => { if (modoInstalar()) { setAberta(true); marcarJanela(); } }, 1500);
    return () => clearTimeout(t);
  }, []);
  if (!aberta || !modo) return null;
  const fechar = () => setAberta(false);
  return (
    <Folha titulo={modo === "outro-app" ? "Abra no navegador" : "Instale o AmigoFreela"} onFechar={fechar}>
      <p>{TEXTO[modo] || TEXTO.padrao}</p>
      {modo !== "android" && <Passos modo={modo} />}
      <div className="botoes pilha">
        {modo === "android" && <button type="button" className="botao" onClick={async () => { await instalar(); setModo(modoInstalar()); fechar(); }}>Instalar</button>}
        <button type="button" className={`botao${modo === "android" ? " fantasma" : ""}`} data-fechar onClick={fechar}>{modo === "android" ? "Agora não" : "Entendi"}</button>
      </div>
    </Folha>
  );
}
