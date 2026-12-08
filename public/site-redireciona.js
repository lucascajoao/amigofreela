// Roda antes de tudo no site (amigofreela.com.br).
// Leva para o app (/app/) quem chegou num endereço que é do app:
// links antigos (#/hoje), volta do login com Google, link de senha,
// ou o app instalado na tela inicial antes da mudança de endereço.
(function () {
  try {
    var h = location.hash, s = location.search;
    var doApp = /^#\/|access_token=|error_description=|type=recovery/.test(h) || /[?&](code|error)=/.test(s);
    var instalado = window.matchMedia && matchMedia("(display-mode: standalone)").matches;
    if (doApp || instalado) location.replace("/app/" + s + h);
  } catch (e) {}
})();
