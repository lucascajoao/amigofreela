# AmigoFreela

App (PWA) para freelancers controlarem prazos, clientes e pagamentos. React + Vite no front, Supabase para login e banco, publicado na Vercel.

## Colocar no ar (uma vez)

1. **Supabase:** crie um projeto novo em supabase.com. Em *SQL Editor → New query*, cole todo o conteúdo de `supabase/schema.sql` e clique em *Run*.
2. **Confirmação de email:** em *Authentication → Sign In / Providers → Email*, deixe "Confirm email" **ligado** (recomendado para produção) ou desligado durante os testes. Em *Authentication → URL Configuration*, coloque o endereço do app (ex.: `https://amigofreela.vercel.app`) em *Site URL*.
3. **Chaves:** em *Project Settings → API*, copie a *Project URL* e a chave *anon public* (começa com `eyJ`).
4. **Vercel:** em *Project → Settings → Environment Variables*, crie:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = chave anon public
   Depois, em *Deployments*, faça *Redeploy*.

A chave *anon* é pública por desenho; a proteção dos dados vem das regras de segurança (RLS) do `schema.sql`, que deixam cada usuário ver só os próprios dados.

## Desenvolvimento

```bash
npm install
npm test          # testes automatizados
npm run dev       # app em http://localhost:5173
                  # demonstração com dados fictícios: http://localhost:5173/dev/demo.html
npm run build     # build de produção
```

## O que mudou na v6

- Visual novo, da mesma família do site lucasjoao.com.br: títulos em Bebas Neue, linhas grossas, botões retos, aba ativa em bloco inclinado. Dois temas (Noite e Papel), escolhidos no Perfil ou automáticos.
- Quatro seções: **Hoje** (o que entregar, o que está com o cliente, o que cobrar), **Projetos** (lista com filtros ou quadro por etapa), **Dinheiro** (gráfico por mês e "quem te deve") e **Clientes**.
- Cada projeto tem sua própria tela, com as etapas e botões de próximo passo ("Enviei para o cliente validar", "Voltou com ajustes", "Recebi o pagamento").
- No celular: barra embaixo com botão + no meio. No computador: menu lateral.
- O botão "voltar" do celular funciona dentro do app (cada tela tem endereço: `#/projetos`, `#/projeto/ID`...).
- Banco: duas colunas novas em `freelances`: `pago_em` (dia em que o dinheiro caiu) e `status_desde` (desde quando o projeto está na etapa atual). Já estão no `schema.sql`.
- Fontes ficam dentro do app (não dependem do Google Fonts).
- Login com Google, senha mais forte (8+ com letras e números), WhatsApp conferido, excluir a própria conta (LGPD), limites no banco contra abuso e cabeçalhos de segurança (`vercel.json`). O que falta fazer nos painéis está em **`SEGURANCA.md`**.

## Estrutura

- `src/lib/prazos.js` — regras de prazo (Validação suspende o prazo; Ajustes usa o novo prazo), datas e valores.
- `src/lib/api.js` — todas as chamadas ao Supabase. Os métodos de autenticação são sempre chamados pelo objeto (`sb.auth.signUp(...)`); guardá-los em variável solta foi o que quebrou o login na v4, e há um teste que garante isso.
- `src/lib/csv.js` — exportar e importar planilha.
- `src/lib/rota.js` — endereços das telas e botão voltar.
- `src/lib/tema.js` — tema Noite / Papel.
- `src/styles.css` — todo o visual, com os dois temas.
- `src/components/` — peças comuns, entrada e primeiros passos.
- `src/telas/` — Hoje, Projetos, Projeto, FormProjeto, Dinheiro, Clientes, Perfil.
- `supabase/schema.sql` — tabelas, regras de segurança e trial de 15 dias.

## E-mail diário (branch `email-diario`, ainda não publicado)

Um resumo por dia, por e-mail, cada dia num horário sorteado dentro da faixa que a pessoa escolhe no Perfil (padrão: 8h às 20h, fuso de São Paulo). O e-mail mostra só quantidades e datas ("Hoje: 2 entregas", "1 projeto com atraso"), porque nomes e valores chegam cifrados e o servidor não consegue abrir.

Peças:
- `supabase/migracao-email-diario.sql` — tabela `email_diario`, sorteio do horário e as funções que a função de envio usa.
- `supabase/functions/email-diario/` — manda os e-mails (Resend) e atende o link "Parar de receber".
- `supabase/functions/_shared/resumoDiario.js` — o que o e-mail diz (lógica pura, testada em `src/lib/emailDiario.test.js`).
- `supabase/agendar-email-diario.sql` — liga o relógio que chama a função a cada 15 minutos.
- `src/components/EmailDiario.jsx` — liga, desliga e escolhe a faixa no Perfil.

Para pôr no ar, nesta ordem:
1. Resend: criar a conta, adicionar o domínio `amigofreela.com.br` e colar no Registro.br os registros que ele mostrar (SPF, DKIM). Criar uma chave de API.
2. Supabase → SQL Editor: rodar `migracao-email-diario.sql`.
3. Supabase → Edge Functions → Secrets: `RESEND_API_KEY` (a chave do Resend) e `EMAIL_DIARIO_TOKEN` (uma senha longa inventada na hora).
4. Publicar a função: `supabase functions deploy email-diario --no-verify-jwt`.
5. SQL Editor: rodar `agendar-email-diario.sql`, trocando os dois valores entre `<>` (o endereço da função e a mesma senha do passo 3).
6. Publicar o app (merge da branch) para a opção aparecer no Perfil, ligar na sua conta e esperar o primeiro e-mail.

Se o envio de um e-mail falhar, a pessoa fica sem o resumo daquele dia (o banco já marca como enviado antes, para nunca mandar duas vezes). Os erros aparecem nos logs da função.
