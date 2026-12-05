-- =====================================================================
--  Dispensa — aggiornamento PREZZI AUTOMATICI
--  Va lanciato DOPO supabase-prezzi.sql. Incolla tutto nel SQL Editor
--  di Supabase e premi "Run". Si può rilanciare: non cancella niente.
-- =====================================================================

alter table public.prices add column if not exists unit_price numeric(10,2);
alter table public.prices add column if not exists unit       text;
alter table public.prices add column if not exists label      text;
alter table public.prices add column if not exists auto       boolean not null default false;

-- Per prodotto: testo da cercare sugli shop e quantità di riferimento
-- (es. 1 l di latte, 0,5 kg di pasta) per confrontare a parità di quantità
alter table public.products add column if not exists search  text;
alter table public.products add column if not exists ref_qty numeric(10,3);
alter table public.products add column if not exists ref_unit text;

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
               pr.search, pr.ref_qty, pr.ref_unit,
               s.last_bought,
               s.n as recent_purchases,
               case when s.n >= 2 then
                 (extract(epoch from (s.last_bought - s.first_bought)) / 86400.0 / (s.n - 1))::float8
               end as avg_interval_days,
               coalesce((
                 select json_object_agg(x.chain, json_build_object(
                          'price', x.price, 'url', x.url, 'updated_at', x.updated_at,
                          'unit_price', x.unit_price, 'unit', x.unit, 'label', x.label, 'auto', x.auto))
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

-- Prezzo inserito a mano (toglie l'automatico per quella catena)
create or replace function public.set_price(
  p_code text, p_id uuid, p_chain text, p_price numeric, p_url text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_house uuid := _require_house(p_code);
  v_chain text := left(trim(coalesce(p_chain, '')), 40);
  v_url   text := nullif(left(trim(coalesce(p_url, '')), 500), '');
begin
  if v_chain = '' then raise exception 'nome_vuoto'; end if;
  if not exists (select 1 from products where id = p_id and house_id = v_house) then return; end if;
  if p_price is null and v_url is null then
    delete from prices where product_id = p_id and chain = v_chain;
  else
    insert into prices (product_id, chain, price, url, updated_at, auto, unit_price, unit, label)
    values (p_id, v_chain, round(p_price, 2), v_url, now(), false, null, null, null)
    on conflict (product_id, chain) do update
      set price = excluded.price, url = excluded.url, updated_at = now(),
          auto = false, unit_price = null, unit = null, label = null;
  end if;
end $$;

-- Prezzo letto dallo shop
create or replace function public.set_auto_price(
  p_code text, p_id uuid, p_chain text, p_price numeric, p_unit_price numeric,
  p_unit text, p_label text, p_url text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_house uuid := _require_house(p_code);
  v_chain text := left(trim(coalesce(p_chain, '')), 40);
begin
  if v_chain = '' then raise exception 'nome_vuoto'; end if;
  if not exists (select 1 from products where id = p_id and house_id = v_house) then return; end if;
  insert into prices (product_id, chain, price, url, updated_at, auto, unit_price, unit, label)
  values (p_id, v_chain, round(p_price, 2), left(p_url, 500), now(), true,
          round(p_unit_price, 2), left(p_unit, 5), left(p_label, 160))
  on conflict (product_id, chain) do update
    set price = excluded.price, url = excluded.url, updated_at = now(), auto = true,
        unit_price = excluded.unit_price, unit = excluded.unit, label = excluded.label;
end $$;

-- Testo di ricerca e quantità di riferimento di un prodotto
create or replace function public.set_product_ref(
  p_code text, p_id uuid, p_search text, p_ref_qty numeric, p_ref_unit text)
returns void language plpgsql security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  update products
     set search   = nullif(left(trim(coalesce(p_search, '')), 80), ''),
         ref_qty  = case when p_ref_qty > 0 then p_ref_qty end,
         ref_unit = case when p_ref_qty > 0 then left(p_ref_unit, 5) end
   where id = p_id and house_id = v_house;
end $$;

grant execute on function
  public.get_state(text),
  public.set_price(text, uuid, text, numeric, text),
  public.set_auto_price(text, uuid, text, numeric, numeric, text, text, text),
  public.set_product_ref(text, uuid, text, numeric, text)
to anon, authenticated;
