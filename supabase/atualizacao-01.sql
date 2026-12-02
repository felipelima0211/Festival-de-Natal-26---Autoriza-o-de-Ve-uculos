-- =====================================================================
-- Atualização 01 — lojas com 3 veículos e mensagem de limite
-- Cole no Supabase: SQL Editor → New query → Run
-- =====================================================================

-- Lista as lojas ativas e informa quais já têm os 3 veículos cadastrados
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

-- Nova mensagem quando a loja já tem os 3 veículos
do $$
declare
  v_def text;
begin
  select pg_get_functiondef('public.solicitar_autorizacao(text,text,text,boolean,text,integer)'::regprocedure) into v_def;
  v_def := replace(v_def,
    $q$'Esta loja já atingiu o limite de ' || v_max || ' veículos autorizados.'$q$,
    $q$'Para a loja ' || v_loja.nome || ', os ' || v_max || ' veículos já foram cadastrados.'$q$);
  execute v_def;
end $$;

-- Conferência: lista as lojas e se já estão completas
select * from public.listar_lojas();
