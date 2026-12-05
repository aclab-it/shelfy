-- =====================================================================
--  Dispensa — aggiornamento PREZZI
--  Incolla tutto nel SQL Editor di Supabase e premi "Run".
--  Si può rilanciare senza problemi: non cancella niente.
-- =====================================================================

-- Supermercati da confrontare (per casa, modificabili dall'app)
alter table public.houses
  add column if not exists chains text[] not null
  default array['Coop', 'Conad', 'Mercatò', 'Esselunga', 'Carrefour'];

-- Prezzo di un prodotto in un supermercato (+ link alla pagina del prodotto)
create table if not exists public.prices (
  product_id uuid not null references public.products(id) on delete cascade,
  chain      text not null check (char_length(chain) between 1 and 40),
  price      numeric(8,2) check (price is null or price >= 0),
  url        text check (url is null or char_length(url) <= 500),
  updated_at timestamptz not null default now(),
  primary key (product_id, chain)
);
alter table public.prices enable row level security;
revoke all on public.prices from anon, authenticated;

-- Stato completo: come prima, più supermercati e prezzi
create or replace function public.get_state(p_code text)
returns json language plpgsql stable security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  return json_build_object(
    'house', (select json_build_object('name', h.name, 'chains', h.chains)
                from houses h where h.id = v_house),
    'products', coalesce((
      select json_agg(p order by p.category, lower(p.name)) from (
        select pr.id, pr.name, pr.category, pr.status, pr.on_list,
               s.last_bought,
               s.n as recent_purchases,
               case when s.n >= 2 then
                 (extract(epoch from (s.last_bought - s.first_bought)) / 86400.0 / (s.n - 1))::float8
               end as avg_interval_days,
               coalesce((
                 select json_object_agg(x.chain, json_build_object(
                          'price', x.price, 'url', x.url, 'updated_at', x.updated_at))
                   from prices x where x.product_id = pr.id
               ), '{}'::json) as prices
        from products pr
        left join lateral (
          select max(x.bought_at) as last_bought,
                 min(x.bought_at) as first_bought,
                 count(*)::int    as n
          from (select bought_at from purchases
                where product_id = pr.id
                order by bought_at desc limit 6) x
        ) s on true
        where pr.house_id = v_house
      ) p
    ), '[]'::json)
  );
end $$;

-- Imposta prezzo e/o link. Se entrambi vuoti, cancella la voce.
create or replace function public.set_price(
  p_code text, p_id uuid, p_chain text, p_price numeric, p_url text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_house uuid := _require_house(p_code);
  v_chain text := left(trim(coalesce(p_chain, '')), 40);
  v_url   text := nullif(left(trim(coalesce(p_url, '')), 500), '');
begin
  if v_chain = '' then raise exception 'nome_vuoto'; end if;
  if not exists (select 1 from products where id = p_id and house_id = v_house) then
    return;
  end if;
  if p_price is null and v_url is null then
    delete from prices where product_id = p_id and chain = v_chain;
  else
    insert into prices (product_id, chain, price, url, updated_at)
    values (p_id, v_chain, round(p_price, 2), v_url, now())
    on conflict (product_id, chain) do update
      set price = excluded.price, url = excluded.url, updated_at = now();
  end if;
end $$;

-- Elenco supermercati della casa
create or replace function public.set_chains(p_code text, p_chains text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_house  uuid := _require_house(p_code);
  v_chains text[];
begin
  select coalesce(array_agg(c order by ord), '{}') into v_chains from (
    select distinct on (lower(c)) c, ord
      from (select left(trim(x), 40) as c, ord
              from unnest(p_chains) with ordinality as t(x, ord)) y
     where c <> ''
     order by lower(c), ord
  ) z;
  update houses set chains = v_chains[1:12] where id = v_house;
end $$;

grant execute on function
  public.get_state(text),
  public.set_price(text, uuid, text, numeric, text),
  public.set_chains(text, text[])
to anon, authenticated;
