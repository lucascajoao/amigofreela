import { useEffect, useState } from "react";
import { adiar, aoMudarConvite, instalar, modoInstalar } from "../lib/instalar.js";

export default function CartaoInstalar() {
  const [modo, setModo] = useState(() => modoInstalar());
  const [passos, setPassos] = useState(false);
  useEffect(() => aoMudarConvite(() => setModo(modoInstalar())), []);
  if (!modo) return null;
  const fechar = () => { adiar(); setModo(null); };
  return (
    <section className="cartao-pesquisa cartao-instalar" aria-label="Instalar o app">
      <div>
        <p className="rotulo-pequeno">Dica</p>
        <p>Instale o AmigoFreela no celular: ele abre direto da tela inicial, como um app.</p>
        {passos && (
          <ol className="passos-instalar">
            <li>Toque em <b>Compartilhar</b> (o quadrado com a seta, embaixo no Safari).</li>
            <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
            <li>Toque em <b>Adicionar</b>.</li>
          </ol>
        )}
      </div>
      <div className="botoes">
        {modo === "android"
          ? <button type="button" className="botao pequeno" onClick={async () => { await instalar(); setModo(modoInstalar()); }}>Instalar</button>
          : !passos && <button type="button" className="botao pequeno" onClick={() => setPassos(true)}>Como instalar</button>}
        <button type="button" className="ligacao" onClick={fechar}>Agora não</button>
      </div>
    </section>
  );
}
