// Onde o app está rodando: no navegador (site) ou dentro do app de celular (Capacitor).
export const SITE = "https://www.amigofreela.com.br";
export const noCelular = () => typeof window !== "undefined" && !!window.Capacitor?.isNativePlatform?.();
// Links para páginas do site: no app de celular, precisam do endereço completo.
export const doSite = (caminho) => (noCelular() ? SITE + caminho : caminho);
