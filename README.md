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

## "Quanto vale a sua hora?" (modo opcional)

- Um convite em Hoje aparece uma vez por conta (a partir de 12 h depois do cadastro) e nunca junto com outra janela. Recusar ou fechar vale para sempre; dá para ligar e desligar em Perfil → Quanto vale a sua hora.
- Questionário: ganho desejado no mês, custos do trabalho e horas pagas por semana. Mínimo da hora = (ganho + custos) ÷ (horas por semana × 4), arredondado para cima.
- Ao finalizar um trabalho com valor, o app pergunta quantas horas levou. Trabalho sem horas ou sem valor não entra na conta. As médias são ponderadas (soma dos valores ÷ soma das horas).
- `src/lib/hora.js` (contas, com testes), `src/components/Hora.jsx`, `src/telas/Hora.jsx` e `supabase/migracao-v17.sql` (rodar antes de publicar). Respostas e horas vão cifradas, como os valores.
- "Amigo", "Amiga" ou neutro é escolha da pessoa (cadastro ou Perfil), nunca deduzido do nome.

## Etapas de quem presta serviços e perguntas da saúde

- **Prestador de serviços:** Orçamento → Marcado → (Fazendo, só se levar mais de um dia) → Concluído, com Retorno quando o cliente chama de volta. Por dentro, "Orçamento" e "Marcado" são etapas novas; Fazendo é "Em processo", Retorno é "Ajustes" e Concluído é "Finalizado". Serviço antigo em "Validação" continua como "Com o cliente". Orçamento não aprovado fica fora de "a receber", atrasos, lembretes e e-mails.
- **Profissional da saúde:** área, paciente ou cliente, e se tem retorno. As respostas ficam em `profiles.termos.saude` e só mudam palavras. Com retorno, o atendimento realizado ganha "Marcar retorno"; retorno sem valor não entra em cobrança.
- `src/lib/profissoes.js`, `src/components/Quando.jsx`, `src/components/PerguntasSaude.jsx` e `supabase/migracao-v20.sql` (rodar antes de publicar; depois republicar a função `emails`).

## Agenda no calendário do celular

Em Perfil → Agenda no celular, a pessoa liga, copia um endereço secreto e cola no Calendário do iPhone ou no Google Agenda. O widget do calendário passa a mostrar os horários.

- Aparece "Aula", "Serviço", "Entrega" (ou o nome que a pessoa deu ao item) ou só "Ocupado", que é o padrão na saúde. Nunca nome, valor ou observação: são cifrados e o servidor não lê.
- Com hora: evento com a duração escolhida (padrão 1 hora). Sem hora: dia inteiro, somados ("3 entregas"). Remarcou, muda; excluiu, some. Ficam de fora o que está com o cliente, a entrega já feita e as outras profissões.
- O fuso é o do aparelho em que a pessoa ligou. Trocar o endereço pega o fuso de novo.
- Quem decide quando atualizar é o calendário: não prometer na hora.
- Não usar link `webcal://`: o iPhone o abre sem conexão segura, com o segredo à vista na rede.

Peças: `src/components/AgendaCelular.jsx`, `supabase/functions/_shared/agenda.js` (o arquivo do calendário, com testes), `supabase/functions/agenda/`, `supabase/migracao-v21.sql` e a regra `/agenda/…` em `vercel.json`.

Para pôr no ar, nesta ordem: 1. rodar `migracao-v21.sql`; 2. `supabase functions deploy agenda --no-verify-jwt`; 3. publicar o app.

## E-mails automáticos (branch `email-diario`, ainda não publicado)

Quem envia é o servidor, pelo Resend, a partir de `avisos@amigofreela.com.br`. Os e-mails mostram só quantidades e datas ("Hoje: 2 entregas", "1 projeto com atraso"), porque nomes e valores chegam cifrados e o servidor não consegue abrir. Todo e-mail tem o link "Parar de receber".

Para quem usa o app (no máximo um por dia; cada um liga e desliga em Perfil → E-mails, todos começam ligados):
- **Intervalo:** pelo menos 3 dias entre um e-mail automático e outro (v23). O aviso de prazo não espera.
- **Resumo** a cada 3 dias ou mais, num horário sorteado dentro da faixa da pessoa (padrão 8h às 20h, fuso de São Paulo).
- **Aviso de prazo** quando um prazo cai hoje ou amanhã, logo no começo da faixa. Cada prazo avisa uma vez. Se cai no dia do resumo, o resumo sai mais cedo e já fala do prazo.
- **Lembrete de lançar**, simpático, quando passa uma semana sem nada novo (ou 3 dias depois de criar a conta sem nada lançado). Vai no lugar do resumo, no máximo uma vez por semana.

Para quem pediu o beta (das 9h às 20h):
- **Acesso liberado**, até 15 minutos depois do "Aprovar" no Painel.
- **Lembrete para criar a conta**, para quem foi aprovado e não entrou: 3 dias depois e, se ainda não entrou, mais uma vez 4 dias depois. Quem foi aprovado antes desta versão conta como avisado na data da aprovação.

Peças:
- `supabase/migracao-emails.sql` — tabelas `email_avisos` e `email_prazos_avisados`, colunas novas em `beta_pedidos`, as regras de quem recebe o quê e a senha do relógio (criada no cofre, ninguém copia).
- `supabase/migracao-v23.sql` — o intervalo mínimo de 3 dias. Rodar depois de qualquer migração anterior que recrie `pegar_emails_auto` ou `pegar_emails_do_momento`.
- `supabase/functions/emails/` — manda os e-mails e atende o link "Parar de receber" (abrir mostra um botão de confirmar).
- `supabase/functions/_shared/emails.js` — o que cada e-mail diz (lógica pura, testada em `src/lib/emails.test.js`).
- `supabase/agendar-emails.sql` — liga o relógio que chama a função a cada 15 minutos.
- `src/components/EmailAvisos.jsx` — o cartão "E-mails" do Perfil.

Para pôr no ar, nesta ordem:
1. Resend: domínio `amigofreela.com.br` verificado e uma chave de API criada.
2. Supabase → SQL Editor: rodar `migracao-emails.sql`.
3. Supabase → Edge Functions → Secrets: `RESEND_API_KEY` (a chave do Resend).
4. Publicar a função: `supabase functions deploy emails --no-verify-jwt`.
5. Para revisar os textos: o comando de exemplos no fim de `agendar-emails.sql` manda um de cada para quem administra.
6. SQL Editor: rodar `agendar-emails.sql`. A partir daí os e-mails começam a sair.
7. Publicar o app (merge da branch) para o cartão aparecer no Perfil.

Se o envio de um e-mail falhar, ele não é repetido (o banco marca antes de mandar, para nunca mandar dois iguais). Os erros aparecem nos logs da função.

## DM do beta (branch `dm-do-beta`, ainda não publicado)

Quem comenta a palavra combinada (BETA) num post do @amigofreela recebe por DM o link do convite e uma resposta pública. Liga, desliga, edita e acompanha em Painel → DM do beta. Nasce desligado e para sozinho na data escolhida.

- A cada 2 minutos o servidor lê os comentários pela API oficial da Meta. Não usa webhook, porque o aviso de comentário exige Advanced Access (análise da Meta).
- No máximo uma DM por pessoa em cada post. Se a Meta não confirmar o envio, fica como "incerto" e não é mandado de novo.
- De quem comentou, guarda só o número do comentário, o post, a hora e um código que não revela a pessoa. Apaga em 90 dias.
- Os cliques vêm dos números do site: o link leva `?ref=dm`.

Para publicar, nesta ordem: `supabase/migracao-v24.sql`; função `dm` (`supabase functions deploy dm --no-verify-jwt`); app; segredos `INSTAGRAM_TOKEN` e `INSTAGRAM_APP_SECRET` no Supabase; `supabase/agendar-dm.sql`. Só depois, Ligar no Painel.
Peças: `supabase/functions/_shared/dm.js` (regras, com testes em `src/lib/dm.test.js`), `supabase/functions/dm`, `src/telas/PainelDM.jsx`.
