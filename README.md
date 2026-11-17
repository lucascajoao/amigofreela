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

## Estrutura

- `src/lib/prazos.js` — regras de prazo (Validação suspende o prazo; Ajustes usa o novo prazo), datas e valores.
- `src/lib/api.js` — todas as chamadas ao Supabase. Os métodos de autenticação são sempre chamados pelo objeto (`sb.auth.signUp(...)`); guardá-los em variável solta foi o que quebrou o login na v4, e há um teste que garante isso.
- `src/lib/csv.js` — exportar e importar planilha.
- `src/components/` — telas.
- `supabase/schema.sql` — tabelas, regras de segurança e trial de 15 dias.
