// Cena parada do app em 2x, em duas colunas: ?cena=hoje|dinheiro|retro&alto=3000&o=0&passo=1&rolar=0
const q = new URLSearchParams(location.search);
const alto = Number(q.get("alto") || 736), o = Number(q.get("o") || 0), passo = Number(q.get("passo") || 0), rolar = Number(q.get("rolar") || 0);
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const texto = (d, t) => [...d.querySelectorAll("button")].find((b) => b.textContent.includes(t));
async function painel(el, desl) {
  const i = document.createElement("iframe");
  i.style.height = `${alto}px`; i.style.top = `${-desl * 2}px`;
  i.src = `./demo.html?retro&agora=2026-12-30T20:52#/${q.get("cena") === "hoje" ? "hoje" : "dinheiro"}`;
  i.setAttribute("aria-hidden", "true"); el.append(i);
  let d;
  for (let n = 0; n < 100; n++) { await espera(150); d = i.contentDocument; if (d?.querySelector("main .titulo")) break; }
  const s = d.createElement("style");
  s.textContent = "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important}:focus,:focus-visible{outline:none!important}::-webkit-scrollbar{display:none}" + (alto > 1000 ? ".navegacao{display:none!important}" : "");
  d.head.append(s);
  await d.fonts.ready; await espera(1200);
  if (q.get("cena") === "hoje") { for (let n = 0; n < 40 && !texto(d, "Agora não"); n++) await espera(150); texto(d, "Agora não")?.click(); await espera(900); } // convite do "quanto vale a sua hora"
  if (passo) {
    i.contentWindow.scrollTo(0, 99999); await espera(200);
    texto(d, "Ver a retrospectiva").click(); await espera(400);
    for (let n = 1; n < passo; n++) { texto(d, "Próximo").click(); await espera(300); }
    await espera(2000);
    const fl = d.querySelector(".folha"); fl.scrollTop = rolar; await espera(200);
  }
  return i;
}
await espera(2500);
const a = await painel(document.getElementById("a"), o);
const D = a.contentDocument;
if (q.has("story")) {
  const im = new Image(); im.src = D.querySelector(".retro-story").src; await im.decode();
  im.style.top = `${-o}px`; document.body.replaceChildren(im); document.title = "PRONTO";
} else {
  await painel(document.getElementById("b"), o + 385);
  const r = {};
  for (const s of [".topo", ".faixa-teste", ".navegacao", ".navegacao a:nth-of-type(3)", ".secao.fechamento", ".fechamento > .botao", ".folha", ".retro-progresso", ".retro-palco", ".retro-tela", ".retro-numero", ".contador", ".retro-meses", ".folha .botoes", ".folha .botoes .botao:last-child", ".retro-story", ".retro-marca", "main .titulo em"]) {
    const e = D.querySelector(s); if (e) { const b = e.getBoundingClientRect(); r[s] = [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 100) / 100); }
  }
  const E = D.scrollingElement, fl = D.querySelector(".folha");
  r.pagina = [E.scrollTop, E.scrollHeight, E.clientHeight]; if (fl) r.rolagemFolha = [fl.scrollTop, fl.scrollHeight, fl.clientHeight];
  document.getElementById("r").textContent = `PRONTO ${JSON.stringify(r, null, 0)}`;
}
