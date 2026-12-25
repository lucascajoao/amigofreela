# Segurança e login com Google: passo a passo

O código já faz a parte dele: cada pessoa só vê os próprios dados, ninguém muda o próprio plano ou trial, o banco recusa dados malformados, existe um teto contra robôs e a pessoa pode excluir a própria conta. Os itens abaixo são **cliques nos painéis**, que o código não consegue fazer por você.

Marque cada item quando fizer.

---

## 1. Suas contas (o mais importante contra invasão)

Quem invadir o seu email, o GitHub, a Vercel ou o Supabase leva o app inteiro. Antes de tudo:

- [ ] **Verificação em duas etapas** (código no celular) no Gmail, no GitHub, na Vercel e no Supabase. Use um app autenticador (Google Authenticator ou Authy), e não SMS.
- [ ] Guarde os **códigos de recuperação** de cada um num lugar seguro, fora do computador.
- [ ] A chave **`service_role`** do Supabase **nunca** vai para o código, para a Vercel nem para mensagens. O app usa só a chave `anon`, que é pública de propósito.

## 2. Supabase: autenticação

Em **Authentication → Sign In / Providers → Email**:
- [ ] **Confirm email**: ligado.
- [ ] **Minimum password length**: 8.
- [ ] **Password requirements**: "Lowercase, uppercase letters and digits" (ou pelo menos "letters and digits").
- [ ] **Leaked password protection** (bloqueia senhas que já vazaram na internet): ligar quando migrar para o plano Pro.

Em **Authentication → URL Configuration**:
- [ ] **Site URL**: o endereço do app (ex.: `https://amigofreela.vercel.app`, depois `https://amigofreela.com.br`).
- [ ] **Redirect URLs**: o mesmo endereço, mais `http://localhost:5173` para testes.

Em **Authentication → Attack Protection** (ou "Bot and Abuse Protection"):
- [ ] Confira os limites de tentativas (os padrões já são bons).
- [ ] *(Depois)* CAPTCHA com Cloudflare Turnstile no cadastro, se aparecerem cadastros de robôs. Precisa de uma pequena mudança no código; peça quando for a hora.

## 3. Emails de verdade (obrigatório antes do beta)

O Supabase manda poucos emails por hora com o servidor dele, o que só serve para testes. Para o beta, os emails de confirmação e de "esqueci a senha" precisam de um serviço próprio:

- [ ] Crie uma conta no **Resend** ou no **Brevo** (os dois têm plano grátis que dá e sobra para o beta).
- [ ] Com o domínio `amigofreela.com.br` registrado, faça a verificação do domínio no serviço escolhido. Ele mostra registros DNS (SPF, DKIM) para colar no Registro.br; isso evita que os emails caiam no spam.
- [ ] No Supabase: **Project Settings → Authentication → SMTP Settings** → cole os dados do serviço. Remetente: `nao-responda@amigofreela.com.br`.
- [ ] Em **Authentication → Emails**, traduza os textos dos emails para o português.

## 4. Login com Google

**No Google Cloud** (console.cloud.google.com), com a sua conta Google:
1. [ ] Crie um projeto chamado **AmigoFreela**.
2. [ ] **APIs e serviços → Tela de consentimento OAuth** (ou "Google Auth Platform"): tipo **Externo**; nome do app **AmigoFreela**; email de suporte; logo; domínio do app; links da **política de privacidade** e dos **termos de uso** (veja o item 6). Escopos: só `email`, `profile` e `openid`. Esses três não precisam de revisão do Google.
3. [ ] **Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web**.
   - Origens JavaScript autorizadas: o endereço do app.
   - URIs de redirecionamento autorizados: `https://SEU-PROJETO.supabase.co/auth/v1/callback`. O endereço exato aparece no Supabase, na tela do passo 4.
4. [ ] Copie o **Client ID** e o **Client Secret**.
5. [ ] Publique a tela de consentimento ("Publicar app"). Enquanto estiver "em teste", só os emails cadastrados como testadores conseguem entrar.

**No Supabase**:
6. [ ] **Authentication → Sign In / Providers → Google** → ligar → colar o Client ID e o Client Secret → salvar.

Pronto: o botão "Entrar com Google" do app passa a funcionar. Antes disso, ele mostra a mensagem "O login com Google ainda não foi ativado".

## 5. Site (Vercel)

- [ ] O arquivo `vercel.json` já liga os cabeçalhos de segurança: ninguém consegue embutir o app em outro site, nem rodar scripts de fora. Não precisa fazer nada. Depois de publicar, dá para conferir a nota em securityheaders.com.
- [ ] Domínio próprio com HTTPS: a Vercel faz sozinha quando você aponta o domínio.

### Agenda no calendário do celular

A função `agenda` do Supabase responde sem login, porque calendário não faz login: o segredo no endereço é a única credencial. Por isso:

- Ela lê só a função `agenda_do_endereco` do banco (`migracao-v21.sql`), que devolve dias, horários e etapa. Nada cifrado sai dali, nem o nome da pessoa.
- Cada um liga no Perfil; ninguém começa ligado. Desligar apaga o segredo e trocar cria outro.
- O endereço passa pelos registros de acesso da Vercel e do Supabase. **Não copie um endereço `/agenda/…` para mensagens, prints ou relatos de erro.**
- Na Vercel, `/agenda/…` não pode ficar em cache (`x-vercel-enable-rewrite-caching: 0`), senão um endereço desligado continuaria respondendo.

## 6. LGPD (com o seu advogado ou contador)

O app já tem: exportar os próprios dados (planilha), apagar projetos e clientes, e **excluir a conta inteira** (Perfil → Excluir minha conta). Falta o que é jurídico:

- [ ] **Política de privacidade**: o que é coletado (nome, email, WhatsApp, projetos e valores), para quê, onde fica (Supabase, servidores nos EUA, salvo se escolher a região São Paulo ao criar o projeto), por quanto tempo e como pedir exclusão.
- [ ] **Termos de uso**: trial de 15 dias, preço, cancelamento.
- [ ] Um email de contato para privacidade (ex.: `privacidade@amigofreela.com.br`).
- [ ] Dica: ao criar o projeto novo no Supabase, escolha a região **South America (São Paulo)**. Os dados ficam no Brasil e o app fica mais rápido.

## 7. Backup

- [ ] No plano grátis do Supabase **não há backup automático**. Até migrar para o Pro, exporte a planilha pelo app de vez em quando.
- [ ] No Pro: backups diários, já incluídos.

---

## Para depois: lojas de apps (feito direito)

A ideia é empacotar este mesmo código com o **Capacitor**, que transforma o app web em app nativo de Android e iPhone, sem reescrever. Isso permite notificações de prazo e ícone na loja.

**iPhone (App Store):**
- Conta Apple Developer: US$ 99 por ano (em nome da empresa, depois de virar ME).
- Precisa de um Mac para gerar o app, ou de um serviço na nuvem que faça isso (Codemagic, por exemplo).
- **Entrar com Apple é obrigatório** se o app oferecer Entrar com Google (regra 4.8 da Apple). O Supabase tem esse provedor pronto.
- O app precisa ter algo além de um site embrulhado, senão a Apple recusa. Notificações de prazo e ícone de atalho já ajudam a cumprir isso.
- **Cobrança:** a Apple costuma exigir a compra dentro do app (com comissão de 15% para pequenos desenvolvedores) para assinaturas vendidas no iPhone. As regras para o Brasil vêm mudando; confira na época, junto com a decisão do Asaas.
- Exclusão de conta dentro do app: já está pronta.

**Android (Play Store):**
- Conta de desenvolvedor: US$ 25, pagamento único.
- Conta nova de pessoa física precisa de **teste fechado com 12 testadores por 14 dias** antes de publicar. O beta pode servir para isso. Conta de empresa (CNPJ) tem regras mais leves.
- A Play Store também tem regras de cobrança para assinaturas dentro do app; vale a mesma conferência.
