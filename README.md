# Festival de Natal 26 — Autorização de Veículos

App público onde as lojas cadastram até 3 veículos para o descarregamento. Cada autorização gera uma imagem em 9:16 com um código único, que a portaria confere ao vivo.

- **Site:** HTML/JS estático (Vite), publicado no GitHub Pages
- **Banco e regras:** Supabase (Postgres com RLS)

## 1. Supabase (uma vez)

1. Abra o projeto → **SQL Editor → New query**, cole o arquivo `supabase/schema.sql` inteiro e clique em **Run**.
2. Em **Table Editor → lojas**, apague as lojas de exemplo e cadastre as lojas reais. Deixe `ativa` marcado.
3. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.

## 2. Chaves

- **Para rodar no computador:** preencha o arquivo `.env`. Ele não vai para o GitHub.
- **Para publicar:** no GitHub, abra **Settings → Secrets and variables → Actions → New repository secret** e crie:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`

> Use somente a chave **anon public**. Nunca use a `service_role`.

## 3. Publicar

1. No GitHub, abra **Settings → Pages → Source** e escolha **GitHub Actions**.
2. Cada push na branch `main` publica o site sozinho. Para publicar sem push, abra **Actions → Publicar no GitHub Pages → Run workflow**.
3. O link fica assim: `https://felipelima0211.github.io/Festival-de-Natal-26---Autoriza-o-de-Ve-uculos/`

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
