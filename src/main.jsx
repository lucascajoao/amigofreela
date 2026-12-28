import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/bebas-neue";
import "@fontsource-variable/archivo";
import "./styles.css";
import "./acabamento.css";
import App from "./App.jsx";
import { instalarRelatoErros } from "./lib/erros.js";
import { prepararInstalacao } from "./lib/instalar.js";
import { ligarContagemDeVisitas } from "./lib/visitas.js";

instalarRelatoErros();
prepararInstalacao();
ligarContagemDeVisitas();

ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
