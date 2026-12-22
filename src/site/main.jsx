import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/bebas-neue";
import "@fontsource-variable/archivo";
import "../styles.css";
import "./site.css";
import Site from "./Site.jsx";
import { ligarContagemDeVisitas } from "../lib/visitas.js";

ligarContagemDeVisitas();

ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><Site /></React.StrictMode>);
