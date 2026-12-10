import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/bebas-neue";
import "@fontsource-variable/archivo";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "./styles.css";
import App from "./App.jsx";
import { instalarRelatoErros } from "./lib/erros.js";
import { prepararInstalacao } from "./lib/instalar.js";

instalarRelatoErros();
prepararInstalacao();

ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
