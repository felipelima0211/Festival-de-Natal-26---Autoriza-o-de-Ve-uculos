-- =====================================================================
-- Festival de Natal 26 — Autorização de Veículos
-- Cole este arquivo inteiro no Supabase: SQL Editor → New query → Run
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------- Tabelas ----------------
create table if not exists public.lojas (
  id     bigserial primary key,
  nome   text not null unique check (length(trim(nome)) between 2 and 80),
  ativa  boolean not null default true
);

create table if not exists public.autorizacoes (
  codigo      text primary key,
  placa       text not null check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  modelo      text not null check (length(modelo) between 2 and 40),
  loja_id     bigint not null references public.lojas(id),
  status      text not null default 'ATIVO' check (status in ('ATIVO','REVOGADO')),
  criado_em   timestamptz not null default now(),
  observacao  text
);

-- Uma placa só pode ter UMA autorização ativa
create unique index if not exists autorizacoes_placa_ativa
  on public.autorizacoes (placa) where status = 'ATIVO';
create index if not exists autorizacoes_loja on public.autorizacoes (loja_id, status);
create index if not exists autorizacoes_data on public.autorizacoes (criado_em);

-- Configurações (encerramento do cadastro, limite por loja)
create table if not exists public.config (
  chave text primary key,
  valor text
);
insert into public.config (chave, valor) values
  ('max_por_loja', '3'),
  ('encerramento', ''),            -- ex.: 2026-12-20 23:59:00-03
  ('max_cadastros_por_minuto', '20')
on conflict (chave) do nothing;

-- Lojas de exemplo (troque pelas reais no Table Editor)
insert into public.lojas (nome) values ('Loja Exemplo 1'), ('Loja Exemplo 2'), ('Loja Exemplo 3')
on conflict (nome) do nothing;

-- ---------------- Segurança (RLS) ----------------
-- O site público só consegue: ler nomes de lojas ativas e chamar as 2 funções abaixo.
alter table public.lojas        enable row level security;
alter table public.autorizacoes enable row level security;
alter table public.config       enable row level security;

revoke all on public.lojas, public.autorizacoes, public.config from anon, authenticated;
grant select (nome, ativa) on public.lojas to anon, authenticated;

drop policy if exists "lojas ativas visiveis" on public.lojas;
create policy "lojas ativas visiveis" on public.lojas
  for select to anon, authenticated using (ativa);

-- ---------------- Função: solicitar autorização ----------------
create or replace function public.solicitar_autorizacao(
  p_loja text, p_modelo text, p_placa text,
  p_aceite boolean, p_site text default '', p_tempo integer default 0
) returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_loja      public.lojas;
  v_placa     text;
  v_modelo    text;
  v_max       int := coalesce((select valor::int from config where chave = 'max_por_loja'), 3);
  v_por_min   int := coalesce((select valor::int from config where chave = 'max_cadastros_por_minuto'), 20);
  v_fim       text := (select valor from config where chave = 'encerramento');
  v_ativos    int;
  v_codigo    text;
  v_alfabeto  text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes     bytea;
  v_agora     timestamptz := now();
  i           int;
begin
  -- Anti-robô
  if coalesce(p_site, '') <> '' then
    return json_build_object('ok', false, 'erro', 'Não foi possível concluir o cadastro.');
  end if;
  if coalesce(p_tempo, 0) < 3000 then
    return json_build_object('ok', false, 'erro', 'Envio muito rápido. Confira os dados e tente de novo.');
  end if;

  -- Prazo
  if coalesce(v_fim, '') <> '' and v_agora > v_fim::timestamptz then
    return json_build_object('ok', false, 'erro', 'O prazo de cadastro foi encerrado.');
  end if;

  -- Campos
  if not coalesce(p_aceite, false) then
    return json_build_object('ok', false, 'erro', 'É preciso confirmar que leu as regras.');
  end if;
  v_placa := left(regexp_replace(upper(coalesce(p_placa, '')), '[^A-Z0-9]', '', 'g'), 7);
  if v_placa !~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$' then
    return json_build_object('ok', false, 'erro', 'Placa inválida. Use o formato ABC1234 ou ABC1D23.');
  end if;
  v_modelo := left(trim(regexp_replace(regexp_replace(coalesce(p_modelo, ''), '[<>"`\\]', '', 'g'), '\s+', ' ', 'g')), 40);
  if length(v_modelo) < 2 then
    return json_build_object('ok', false, 'erro', 'Informe o modelo do veículo.');
  end if;
  if v_modelo ~ '^[=+\-@]' then v_modelo := '''' || v_modelo; end if;

  select * into v_loja from lojas where nome = p_loja and ativa;
  if not found then
    return json_build_object('ok', false, 'erro', 'Selecione uma loja válida.');
  end if;

  -- Trava: serializa cadastros (evita furar o limite com envios simultâneos)
  perform pg_advisory_xact_lock(2612026);

  if (select count(*) from autorizacoes where criado_em > v_agora - interval '1 minute') >= v_por_min then
    return json_build_object('ok', false, 'erro', 'Muitos cadastros no momento. Aguarde 1 minuto.');
  end if;

  if exists (select 1 from autorizacoes where placa = v_placa and status = 'ATIVO') then
    return json_build_object('ok', false, 'erro', 'Esta placa já possui autorização ativa.');
  end if;

  select count(*) into v_ativos from autorizacoes where loja_id = v_loja.id and status = 'ATIVO';
  if v_ativos >= v_max then
    return json_build_object('ok', false, 'erro',
      'Para a loja ' || v_loja.nome || ', os ' || v_max || ' veículos já foram cadastrados.');
  end if;

  -- Código único e aleatório: FN26-XXXX-XXXX
  loop
    v_bytes := gen_random_bytes(8);
    v_codigo := '';
    for i in 0..7 loop
      v_codigo := v_codigo || substr(v_alfabeto, (get_byte(v_bytes, i) % length(v_alfabeto)) + 1, 1);
    end loop;
    v_codigo := 'FN26-' || substr(v_codigo, 1, 4) || '-' || substr(v_codigo, 5, 4);
    exit when not exists (select 1 from autorizacoes where codigo = v_codigo);
  end loop;

  insert into autorizacoes (codigo, placa, modelo, loja_id, criado_em)
  values (v_codigo, v_placa, v_modelo, v_loja.id, v_agora);

  return json_build_object(
    'ok', true,
    'codigo', v_codigo,
    'placa', v_placa,
    'modelo', ltrim(v_modelo, ''''),
    'loja', v_loja.nome,
    'data', to_char(v_agora at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI'),
    'vagasRestantes', v_max - v_ativos - 1
  );
end;
$$;

-- ---------------- Função: verificar (portaria) ----------------
create or replace function public.verificar_autorizacao(p_codigo text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_c text := left(regexp_replace(upper(coalesce(p_codigo, '')), '[^A-Z0-9-]', '', 'g'), 20);
  r   record;
begin
  if v_c !~ '^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$' then
    return json_build_object('ok', true, 'status', 'INEXISTENTE');
  end if;
  select a.*, l.nome as loja_nome into r
    from autorizacoes a join lojas l on l.id = a.loja_id
   where a.codigo = v_c;
  if not found then
    return json_build_object('ok', true, 'status', 'INEXISTENTE');
  end if;
  return json_build_object(
    'ok', true,
    'status', case when r.status = 'ATIVO' then 'ATIVO' else 'REVOGADO' end,
    'codigo', r.codigo,
    'placa', r.placa,
    'modelo', ltrim(r.modelo, ''''),
    'loja', r.loja_nome,
    'data', to_char(r.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI')
  );
end;
$$;

revoke all on function public.solicitar_autorizacao(text, text, text, boolean, text, integer) from public;
revoke all on function public.verificar_autorizacao(text) from public;
grant execute on function public.solicitar_autorizacao(text, text, text, boolean, text, integer) to anon, authenticated;
grant execute on function public.verificar_autorizacao(text) to anon, authenticated;

-- ---------------- Função: listar lojas (com aviso de lotada) ----------------
create or replace function public.listar_lojas()
returns table (nome text, lotada boolean)
language sql
security definer
set search_path = public
stable
as $$
  select l.nome,
         count(a.codigo) >= coalesce((select valor::int from config where chave = 'max_por_loja'), 3) as lotada
    from lojas l
    left join autorizacoes a on a.loja_id = l.id and a.status = 'ATIVO'
   where l.ativa
   group by l.id, l.nome
   order by l.nome;
$$;

revoke all on function public.listar_lojas() from public;
grant execute on function public.listar_lojas() to anon, authenticated;

-- ---------------- Visão para a organização (Table Editor) ----------------
create or replace view public.painel_autorizacoes with (security_invoker = true) as
  select a.codigo, a.placa, a.modelo, l.nome as loja, a.status,
         to_char(a.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as cadastrado_em,
         a.observacao
    from autorizacoes a join lojas l on l.id = a.loja_id
   order by l.nome, a.criado_em;
revoke all on public.painel_autorizacoes from anon, authenticated;
