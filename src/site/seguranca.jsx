// Página "Saiba mais": como protegemos os dados, com todos os detalhes técnicos.
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/bebas-neue";
import "@fontsource-variable/archivo";
import "../styles.css";
import "./site.css";
import { Simbolo } from "../components/ui.jsx";
import { ligarContagemDeVisitas } from "../lib/visitas.js";

export function Seguranca() {
  return (
    <div className="site">
      <header className="site-topo">
        <a className="marca" href="/" aria-label="AmigoFreela, início"><Simbolo /> <span>Amigo<b>Freela</b></span></a>
        <nav aria-label="Atalhos"><a href="/app/" className="botao pequeno linha">Entrar</a></nav>
      </header>
      <main className="site-secao seguranca-pagina">
        <p className="olho">política de privacidade e segurança</p>
        <h1 className="titulo">Como protegemos seus dados</h1>
        <p className="lead">Seus dados são protegidos por criptografia e só você, com o seu login, tem acesso a eles. Abaixo, em detalhes, o que fazemos e o que isso significa.</p>

        <nav className="seguranca-indice" aria-label="Nesta página">
          <a href="#resumo">Resumo</a><a href="#criptografia">Criptografia</a><a href="#chaves">Chaves</a><a href="#infra">Infraestrutura</a>
          <a href="#acesso">Quem acessa</a><a href="#fora">O que não é cifrado</a><a href="#agenda">Agenda no celular</a><a href="#uso">Uso dos dados</a><a href="#saude">Saúde</a>
          <a href="#direitos">Seus direitos</a><a href="#incidentes">Incidentes</a><a href="#aceite">Aceite</a>
        </nav>

        <section id="resumo"><h2>Resumo</h2>
          <ul>
            <li>Nomes de clientes e pacientes, descrições dos trabalhos, valores, números de notas e observações são <b>criptografados no seu aparelho antes de sair dele</b>. No servidor, ficam como texto embaralhado.</li>
            <li>Cada conta tem a sua própria chave de 256 bits. Ela fica guardada separada dos dados, num cofre de chaves (Supabase Vault), e só é entregue à própria conta, depois do login.</li>
            <li>Toda comunicação usa HTTPS. O banco de dados e as cópias de segurança são criptografados em disco.</li>
            <li>Cada conta só consegue acessar as próprias informações: essa regra é aplicada pelo próprio banco de dados.</li>
            <li>Não vendemos, não alugamos e não compartilhamos seus dados. Não usamos para anúncios. Não usamos cookies de rastreamento nem nada que identifique você para contar visitas.</li>
          </ul>
        </section>

        <section id="criptografia"><h2>Criptografia dos seus dados</h2>
          <p>Usamos <b>AES-256-GCM</b>, padrão de mercado para dados sigilosos, pela API de criptografia nativa do navegador (Web Crypto). A cifragem acontece no seu celular ou computador, antes do envio.</p>
          <ul>
            <li><b>O que é cifrado:</b> nome e observações de clientes e pacientes; descrição, observações e valor de cada trabalho, atendimento ou aula; número e observações de notas fiscais e recibos; sua meta do mês e, se você usar “Quanto vale a sua hora?”, suas respostas e as horas de cada trabalho.</li>
            <li><b>Como:</b> cada informação recebe um vetor de inicialização aleatório de 96 bits, então o mesmo texto cifrado duas vezes nunca fica igual. O modo GCM também autentica o conteúdo: qualquer alteração no texto cifrado é detectada e recusada.</li>
            <li><b>No servidor:</b> o banco recebe e guarda apenas o resultado cifrado (por exemplo, <code>c1:Qm9h…</code>). Quem olhar as tabelas, numa cópia de segurança ou num vazamento, não lê nomes nem valores.</li>
          </ul>
        </section>

        <section id="chaves"><h2>As chaves</h2>
          <ul>
            <li>Cada conta tem uma chave de dados de 256 bits, sorteada com o gerador aleatório criptográfico do aparelho.</li>
            <li>A chave é guardada no <b>Supabase Vault</b>, um cofre de segredos que os cifra com uma chave raiz mantida pelo Supabase fora do banco de dados. Assim, nem uma cópia completa do banco revela as chaves.</li>
            <li>A chave só é entregue por uma função protegida que confere o login: cada conta recebe apenas a sua. Nenhuma outra conta, nem visitantes sem login, conseguem pedi-la.</li>
            <li>No seu aparelho, uma cópia fica guardada no armazenamento do navegador para o app abrir rápido. Ela é apagada quando você sai da conta.</li>
            <li>Se você esquecer a senha de login, é só redefinir pelo email, como em qualquer app: a chave continua ligada à sua conta e seus dados continuam lá.</li>
            <li>Ao excluir a conta, a chave é apagada junto, e o que restasse cifrado em qualquer lugar deixa de poder ser aberto.</li>
          </ul>
        </section>

        <section id="infra"><h2>Infraestrutura</h2>
          <ul>
            <li><b>Banco de dados e login:</b> Supabase (PostgreSQL gerenciado), com criptografia em disco (AES-256) e cópias de segurança cifradas.</li>
            <li><b>Site e app:</b> servidos pela Vercel, sempre por HTTPS. O navegador é instruído a nunca usar conexão sem criptografia (HSTS).</li>
            <li><b>Isolamento entre contas:</b> regras de segurança por linha (Row Level Security) em todas as tabelas. Mesmo que alguém tente pedir dados de outra conta direto ao banco, a resposta é vazia ou negada.</li>
            <li><b>Senhas de login:</b> guardadas pelo sistema de autenticação do Supabase em forma de hash (bcrypt), nunca em texto. Quem entra com o Google não tem senha guardada conosco.</li>
            <li><b>Proteções do navegador:</b> política de segurança de conteúdo rígida (só roda código servido pelo próprio endereço do AmigoFreela: o app e a contagem de visitas da Vercel, descrita abaixo), proibição de abrir o app dentro de outros sites e nenhum script de anúncio ou de rastreamento entre sites.</li>
            <li><b>Limites contra abuso:</b> tetos de cadastros por conta e validação de todos os campos também no banco.</li>
          </ul>
        </section>

        <section id="acesso"><h2>Quem acessa</h2>
          <p>Seus dados existem para você. Dentro do app, só a sua conta vê o que você cadastra. A única exceção é escolha sua: a <a href="#agenda">agenda no calendário do celular</a>.</p>
          <p>Como em qualquer serviço que permite recuperar o acesso pelo email, o sistema precisa conseguir entregar a chave à sua conta. Por isso o acesso administrativo à infraestrutura é restrito ao responsável pelo AmigoFreela, protegido por login próprio, e usado só para manter o serviço funcionando. Nunca abrimos dados de usuários para ler o conteúdo. Para suporte, pedimos que você nos mostre o que for preciso.</p>
          <p>Só fornecemos informações a autoridades diante de ordem judicial válida, nos limites da lei.</p>
        </section>

        <section id="fora"><h2>O que não é cifrado pelo aparelho</h2>
          <p>Algumas informações precisam ser legíveis pelo sistema para a conta funcionar. Elas continuam protegidas pelo isolamento entre contas, pelo HTTPS e pela criptografia em disco:</p>
          <ul>
            <li>email de login e dados do perfil (nome, como o app te chama, WhatsApp, foto e profissão);</li>
            <li>datas, horários e situação dos trabalhos (em aberto, entregue, pago), sem nomes nem valores;</li>
            <li>cores escolhidas para clientes e tipo das notas (NFS-e, recibo…);</li>
            <li>se você ligar a <b>Agenda no celular</b> (ela começa desligada), os ajustes dela e o endereço secreto da sua agenda, explicado abaixo;</li>
            <li>o que você nos envia de propósito: feedbacks, respostas de pesquisas e relatórios automáticos de erro;</li>
            <li>do formulário do beta: nome, email, WhatsApp e respostas, usados para liberar seu acesso e falar com você;</li>
            <li>de quem comenta a palavra combinada nos nossos posts do Instagram para receber o convite: o número do comentário, o post, a hora e um código que não revela quem é a pessoa. Serve só para não mandar a mesma mensagem duas vezes e é apagado depois de 90 dias. Não guardamos o @, o nome nem o texto do comentário. Para pedir que apaguemos antes, responda à mensagem no Instagram;</li>
            <li>no site e no app, contagens de visitas e cliques por dia, sem cookies e sem identificar ninguém. Parte dessa contagem é feita pela Vercel Web Analytics, que registra a página visitada (sem nomes, valores ou números de projetos), o país, o navegador e o tipo de aparelho. Para separar visitantes, ela usa um código que muda todo dia e não permite saber quem é a pessoa.</li>
          </ul>
        </section>

        <section id="agenda"><h2>Agenda no calendário do celular</h2>
          <p>É opcional e começa desligada. Ao ligar, em Perfil, você recebe um endereço secreto para colar no Calendário do iPhone, no Google Agenda ou em outro calendário.</p>
          <ul>
            <li><b>O que aparece:</b> dias, horários e uma palavra genérica, como “Aula” ou “Entrega” (ou o nome que você deu a ela no Perfil). Você pode trocar por “Ocupado”, que já vem escolhido para profissionais da saúde. Nomes, valores e observações não saem por ali, porque o servidor não consegue lê-los.</li>
            <li><b>Quem vê:</b> quem tiver o endereço, sem precisar de login. O segredo tem 64 caracteres sorteados, então não dá para adivinhar, mas não o compartilhe. A empresa do calendário que você escolher (Apple, Google…) também recebe esses horários, pelas regras dela.</li>
            <li><b>Como parar:</b> em Perfil, “Desligar” ou “Trocar endereço” faz o endereço antigo parar na hora. Os horários somem do calendário quando ele se atualizar.</li>
          </ul>
        </section>

        <section id="uso"><h2>Para que usamos os dados</h2>
          <p>Para o app funcionar, liberar convites, falar com você sobre o beta e melhorar o produto. Não vendemos, não alugamos, não compartilhamos e não usamos para publicidade. Os fornecedores de infraestrutura (Supabase e Vercel) processam os dados apenas para hospedar o serviço e, no caso da Vercel, contar visitas sem identificar ninguém.</p>
        </section>

        <section id="saude"><h2>Profissionais da saúde</h2>
          <p>O AmigoFreela organiza a parte administrativa do trabalho e <b>não é prontuário</b>. Mesmo com a criptografia, use iniciais ou apelidos para pacientes e anote só o administrativo (horário, pagamento, forma de contato). Informações clínicas devem ficar no seu prontuário oficial, seguindo as regras do seu conselho profissional.</p>
        </section>

        <section id="direitos"><h2>Seus direitos (LGPD)</h2>
          <ul>
            <li><b>Ver e levar seus dados:</b> no app, Perfil → Exportar tudo gera uma planilha com tudo o que você cadastrou.</li>
            <li><b>Corrigir:</b> edite direto no app.</li>
            <li><b>Apagar:</b> Perfil → Excluir minha conta apaga login, dados e a chave de criptografia, de uma vez e sem volta.</li>
            <li><b>Outros pedidos ou dúvidas:</b> use “Dar feedback” no app ou responda à mensagem do seu convite.</li>
          </ul>
        </section>

        <section id="incidentes"><h2>Incidentes de segurança</h2>
          <p>Se acontecer um incidente que possa trazer risco a você, avisaremos as pessoas afetadas e a Autoridade Nacional de Proteção de Dados (ANPD), como pede a LGPD, explicando o que houve e o que foi feito.</p>
        </section>

        <section id="aceite"><h2>Aceite e mudanças</h2>
          <p>Ao pedir o convite e ao começar a usar o app, você confirma que leu e aceita esta política. O AmigoFreela é um projeto independente em fase beta. Este texto descreve exatamente o que fazemos hoje e pode mudar conforme o produto evolui: mudanças importantes serão avisadas no app antes de valerem.</p>
          <p className="letras-pequenas">Última atualização: dezembro de 2026.</p>
        </section>

        <p><a className="botao" href="/">Voltar para o início</a></p>
      </main>
      <footer className="site-rodape">
        <span className="marca"><Simbolo /> <span>Amigo<b>Freela</b></span></span>
        <span>© {new Date().getFullYear()} AmigoFreela</span>
        <a href="/app/">Entrar</a>
      </footer>
    </div>
  );
}

if (document.getElementById("root")) {
  ligarContagemDeVisitas();
  ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><Seguranca /></React.StrictMode>);
}
