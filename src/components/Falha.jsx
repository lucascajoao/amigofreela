import { Component } from "react";
import { relatar } from "../lib/erros.js";

// Se uma tela quebrar, mostra uma saída em vez de uma página em branco,
// e avisa o erro sozinho.
export default class Falha extends Component {
  constructor(props) { super(props); this.state = { quebrou: false }; }
  static getDerivedStateFromError() { return { quebrou: true }; }
  componentDidCatch(erro, info) { relatar(erro, info?.componentStack?.slice(0, 1500)); }
  render() {
    if (!this.state.quebrou) return this.props.children;
    return (
      <div className="carregando">
        <h1 style={{ fontSize: "2.4rem" }}>Algo deu errado aqui</h1>
        <p style={{ maxWidth: "36ch" }}>O erro já foi avisado automaticamente. Seus dados estão salvos. Tente recarregar a página.</p>
        <button type="button" className="botao" onClick={() => { window.location.hash = "#/hoje"; window.location.reload(); }}>Recarregar</button>
      </div>
    );
  }
}
