# Festival de Natal 26 — Autorização de Veículos

App público onde as lojas cadastram até 3 veículos para o descarregamento. Cada autorização gera uma imagem em 9:16 com um código único, que a portaria confere ao vivo.

- **Site:** HTML/JS estático (Vite), publicado na Vercel
- **Banco e regras:** Supabase (Postgres com RLS)

## 1. Supabase (uma vez)

1. Abra o projeto → **SQL Editor → New query**, cole o arquivo `supabase/schema.sql` inteiro e clique em **Run**.
2. Em **Table Editor → lojas**, apague as lojas de exemplo e cadastre as lojas reais. Deixe `ativa` marcado.
3. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.

## 2. Publicar na Vercel

1. Abra vercel.com → **Add New → Project** e importe o repositório `Festival-de-Natal-26---Autoriza-o-de-Ve-uculos`. A Vercel detecta o Vite sozinha.
2. Em **Environment Variables**, crie as duas chaves abaixo. Elas ficam só na Vercel, nunca no GitHub:
   - `VITE_SUPABASE_URL`: a Project URL do Supabase
   - `VITE_SUPABASE_ANON_KEY`: a chave **anon public** (nunca use a `service_role`)
3. Clique em **Deploy**. Cada push na branch `main` publica o site de novo automaticamente.

> Se você alterar as chaves depois, faça um **Redeploy**. O Vite só lê as chaves na hora de montar o site.

## Atualizações do banco

- `supabase/atualizacao-01.sql`: avisa quais lojas já têm os 3 veículos e mostra a mensagem "Para a loja X, os 3 veículos já foram cadastrados".

## Links

| Uso | Endereço |
|---|---|
| Cadastro (enviar às lojas) | `<link do site>` |
| Portaria (digitar o código) | `<link do site>?p=1` |
| Conferir um código direto | `<link do site>?c=FN26-XXXX-XXXX` |

## Operação

- **Ver os cadastros:** Table Editor → `autorizacoes`, ou a visão `painel_autorizacoes`, que já mostra o nome da loja. Use Export para baixar em CSV.
- **Revogar:** mude o `status` para `REVOGADO`. A vaga da loja é liberada na hora.
- **Encerrar o cadastro numa data:** na tabela `config`, preencha `encerramento` (ex.: `2026-12-20 23:59:00-03`).
- **Mudar o limite por loja:** na tabela `config`, altere `max_por_loja`.

## Segurança

- O site só consegue ler os nomes das lojas ativas e chamar duas funções do banco. Ele não lê nem altera a tabela de autorizações diretamente (RLS).
- Todas as regras são aplicadas no banco, dentro de uma trava contra cadastros simultâneos:
  - limite de 3 veículos por loja
  - uma única autorização ativa por placa
  - validação de placa no formato antigo e no Mercosul
  - prazo de encerramento
  - no máximo 20 cadastros por minuto
- Os códigos `FN26-XXXX-XXXX` são aleatórios e gerados com criptografia.
- Contra robôs: um campo invisível no formulário e o tempo mínimo de preenchimento.

## Rodar localmente

```bash
npm install
npm run dev
```
