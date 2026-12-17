// "Seu ano no AmigoFreela": quanto entrou, o melhor mês, quem mais pagou e
// quantos trabalhos foram entregues. Uma tela por vez, como um pequeno filme,
// e no fim uma imagem de story pronta para compartilhar.
import { useEffect, useState } from "react";
import { brlCurto } from "../lib/prazos.js";
import { retrospectiva } from "../lib/insights.js";
import { gerarStory } from "../lib/story.js";
import { useTermos } from "../lib/profissoes.js";
import { Contador, Folha, Icone, Simbolo } from "./ui.jsx";

export function FolhaRetrospectiva({ ano, freelas, clientesPorId, perfil, onFechar, onAviso }) {
  const T = useTermos();
  const r = retrospectiva(freelas, clientesPorId, ano);
  const [i, setI] = useState(0);
  const maior = Math.max(1, ...r.meses);

  const telas = [
    <div key="total" className="retro-tela">
      <p className="olho">em {r.ano} entraram</p>
      <strong className="retro-numero"><Contador valor={r.total} formatar={brlCurto} duracao={1200} /></strong>
      <div className="retro-meses" aria-hidden="true">{r.meses.map((v, k) => <i key={k} style={{ "--h": `${(v / maior) * 100}%`, "--k": k }} />)}</div>
    </div>,
    r.melhorMes && (
      <div key="mes" className="retro-tela">
        <p className="olho">seu melhor mês foi</p>
        <strong className="retro-numero">{r.melhorMes.nome}</strong>
        <p className="lead">com {brlCurto(r.melhorMes.valor)} recebidos.</p>
      </div>
    ),
    r.topCliente && (
      <div key="cliente" className="retro-tela">
        <p className="olho">{T.id === "saude" ? "quem mais acompanhou você" : `o ${T.cliente} que mais pagou`}</p>
        <strong className="retro-numero">{T.id === "saude" ? `${r.clientes} ${r.clientes === 1 ? T.cliente : T.clientes}` : r.topCliente.nome}</strong>
        {T.id !== "saude" && <p className="lead">{brlCurto(r.topCliente.valor)} no ano.</p>}
      </div>
    ),
    <div key="entregas" className="retro-tela">
      <p className="olho">você {T.agenda ? "concluiu" : "entregou"}</p>
      <strong className="retro-numero"><Contador valor={r.entregues} duracao={900} /></strong>
      <p className="lead">{r.entregues === 1 ? T.item : T.itens}{r.clientes ? ` para ${r.clientes} ${r.clientes === 1 ? T.cliente : T.clientes}` : ""}.</p>
    </div>,
  ].filter(Boolean);

  const ultima = i === telas.length - 1;
  const textoCompartilhar = `Meu ${r.ano} no AmigoFreela: ${r.entregues} ${r.entregues === 1 ? T.item : T.itens}${r.melhorMes ? `, melhor mês em ${r.melhorMes.nome}` : ""}. Bora pra ${Number(r.ano) + 1}!`;

  // A imagem do story fica pronta assim que a última tela aparece, para o
  // toque em Compartilhar abrir o menu do celular na hora.
  const [imagem, setImagem] = useState(null);
  useEffect(() => {
    if (!ultima || imagem) return;
    let vivo = true;
    gerarStory(r, T).then((blob) => {
      if (vivo && blob) setImagem({ blob, url: URL.createObjectURL(blob) });
    });
    return () => { vivo = false; };
  }, [ultima]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (imagem) URL.revokeObjectURL(imagem.url); }, [imagem]);

  const nomeArquivo = `meu-${r.ano}-amigofreela.png`;

  function baixar() {
    const a = document.createElement("a");
    a.href = imagem.url; a.download = nomeArquivo; a.click();
    onAviso?.("Imagem salva. É só postar no story ou mandar no WhatsApp.");
  }

  async function compartilhar() {
    try {
      if (imagem) {
        const arquivo = new File([imagem.blob], nomeArquivo, { type: "image/png" });
        if (navigator.canShare?.({ files: [arquivo] })) {
          await navigator.share({ files: [arquivo], text: textoCompartilhar });
          return;
        }
        return baixar();
      }
      if (navigator.share) await navigator.share({ text: textoCompartilhar });
      else { await navigator.clipboard.writeText(textoCompartilhar); onAviso?.("Texto copiado"); }
    } catch { /* a pessoa desistiu de compartilhar */ }
  }

  return (
    <Folha titulo={`Seu ${r.ano}${perfil?.nome ? `, ${perfil.nome.split(" ")[0]}` : ""}`} onFechar={onFechar} className="folha-retro">
      <div className="retro-progresso" aria-hidden="true">{telas.map((_, k) => <i key={k} className={k <= i ? "on" : ""} />)}</div>
      <div className="retro-palco" aria-live="polite">{telas[i]}</div>
      {ultima && imagem && <img className="retro-story" src={imagem.url} alt={`Imagem do seu ${r.ano} para o story`} />}
      {ultima && <p className="painel-dica">Os valores em reais não aparecem na imagem: eles ficam só com você.</p>}
      <div className="botoes">
        {i > 0 && <button type="button" className="botao linha" onClick={() => setI(i - 1)}><Icone nome="voltar" /> Voltar</button>}
        {ultima
          ? <button type="button" className="botao" onClick={compartilhar}><Icone nome="seta" /> {imagem ? "Compartilhar imagem" : "Compartilhar"}</button>
          : <button type="button" className="botao" onClick={() => setI(i + 1)}>Próximo <Icone nome="seta" /></button>}
      </div>
      {ultima && <button type="button" className="ligacao" data-fechar onClick={onFechar}>Fechar</button>}
      <div className="retro-marca" aria-hidden="true"><Simbolo /></div>
    </Folha>
  );
}

// Cartão em Hoje, no fim do ano, chamando para a retrospectiva.
export function CartaoRetrospectiva({ ano, onAbrir, onDispensar }) {
  return (
    <section className="cartao-retro">
      <div>
        <p className="olho">fechou o ano</p>
        <h2>Seu {ano} no AmigoFreela</h2>
        <p>Quanto entrou, seu melhor mês e quantos trabalhos você entregou.</p>
      </div>
      <div className="botoes">
        <button type="button" className="botao" onClick={onAbrir}>Ver meu ano</button>
        <button type="button" className="botao fantasma" onClick={onDispensar}>Agora não</button>
      </div>
    </section>
  );
}
