-- =====================================================================
--  Dispensa condivisa — schema per Supabase
--  Incolla tutto nel SQL Editor di Supabase e premi "Run".
--
--  Sicurezza: niente account. Ogni casa ha un codice segreto di 16
--  caratteri (circa 80 bit). Le tabelle NON sono accessibili
--  direttamente: si passa solo dalle funzioni qui sotto, che chiedono
--  sempre il codice casa. Chi non ha il codice non vede niente.
-- =====================================================================

create table if not exists public.houses (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null default 'Casa',
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id         uuid primary key default gen_random_uuid(),
  house_id   uuid not null references public.houses(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  category   text not null default 'Altro',
  status     text not null default 'ok' check (status in ('ok', 'low', 'out')),
  on_list    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists products_house_name
  on public.products (house_id, lower(name));

create table if not exists public.purchases (
  id         bigint generated always as identity primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  bought_at  timestamptz not null default now()
);
create index if not exists purchases_product
  on public.purchases (product_id, bought_at desc);

-- Nessun accesso diretto alle tabelle
alter table public.houses    enable row level security;
alter table public.products  enable row level security;
alter table public.purchases enable row level security;
revoke all on public.houses, public.products, public.purchases from anon, authenticated;

-- ---------------------------------------------------------------------
--  Funzione interna: dal codice alla casa (errore se non esiste)
-- ---------------------------------------------------------------------
create or replace function public._require_house(p_code text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from houses where code = p_code;
  if v is null then
    raise exception 'casa_non_trovata' using errcode = 'P0002';
  end if;
  return v;
end $$;

-- ---------------------------------------------------------------------
--  Funzioni pubbliche (chiamate dall'app)
-- ---------------------------------------------------------------------

-- Crea una casa. Il codice lo genera il telefono (casuale, 16 caratteri).
create or replace function public.create_house(p_code text, p_name text default 'Casa')
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_code is null or p_code !~ '^[a-z0-9]{16}$' then
    raise exception 'codice_non_valido';
  end if;
  insert into houses (code, name)
  values (p_code, left(coalesce(nullif(trim(p_name), ''), 'Casa'), 60));
end $$;

create or replace function public.rename_house(p_code text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  update houses set name = left(coalesce(nullif(trim(p_name), ''), 'Casa'), 60)
  where id = v_house;
end $$;

-- Tutto lo stato della casa in una chiamata, con le statistiche di acquisto
-- (ultimo acquisto e intervallo medio sugli ultimi 6 acquisti).
create or replace function public.get_state(p_code text)
returns json language plpgsql stable security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  return json_build_object(
    'house', (select json_build_object('name', h.name) from houses h where h.id = v_house),
    'products', coalesce((
      select json_agg(p order by p.category, lower(p.name)) from (
        select pr.id, pr.name, pr.category, pr.status, pr.on_list,
               s.last_bought,
               s.n as recent_purchases,
               case when s.n >= 2 then
                 (extract(epoch from (s.last_bought - s.first_bought)) / 86400.0 / (s.n - 1))::float8
               end as avg_interval_days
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

-- Crea un prodotto, o lo ritrova se esiste già con lo stesso nome.
-- p_on_list: true = mettilo in lista, null = non toccare la lista.
create or replace function public.add_product(
  p_code text, p_name text, p_category text default null, p_on_list boolean default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_house uuid := _require_house(p_code);
  v_name  text := left(trim(coalesce(p_name, '')), 80);
  v_id    uuid;
begin
  if v_name = '' then raise exception 'nome_vuoto'; end if;
  select id into v_id from products where house_id = v_house and lower(name) = lower(v_name);
  if v_id is null then
    insert into products (house_id, name, category, on_list, status)
    values (v_house, v_name, coalesce(nullif(p_category, ''), 'Altro'),
            coalesce(p_on_list, false),
            case when p_on_list then 'out' else 'ok' end)
    returning id into v_id;
  elsif p_on_list is not null then
    update products set on_list = p_on_list, updated_at = now() where id = v_id;
  end if;
  return v_id;
end $$;

create or replace function public.update_product(
  p_code text, p_id uuid, p_name text, p_category text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_house uuid := _require_house(p_code);
  v_name  text := left(trim(coalesce(p_name, '')), 80);
begin
  if v_name = '' then raise exception 'nome_vuoto'; end if;
  update products
     set name = v_name, category = coalesce(nullif(p_category, ''), category), updated_at = now()
   where id = p_id and house_id = v_house;
end $$;

-- Stato in dispensa: ok / low (sta finendo) / out (finito).
-- "Sta finendo" e "finito" mettono automaticamente il prodotto in lista,
-- "c'è" lo toglie.
create or replace function public.set_status(p_code text, p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  update products
     set status  = p_status,
         on_list = (p_status in ('low', 'out')),
         updated_at = now()
   where id = p_id and house_id = v_house;
end $$;

create or replace function public.set_on_list(p_code text, p_id uuid, p_on_list boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  -- Tolto dalla lista senza comprarlo = "non serve", quindi torna "c'è"
  update products
     set on_list = p_on_list,
         status  = case when p_on_list then status else 'ok' end,
         updated_at = now()
   where id = p_id and house_id = v_house;
end $$;

-- Comprato: esce dalla lista, torna "c'è" e registra l'acquisto.
create or replace function public.mark_bought(p_code text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  update products set on_list = false, status = 'ok', updated_at = now()
   where id = p_id and house_id = v_house;
  if found then
    insert into purchases (product_id) values (p_id);
  end if;
end $$;

-- Annulla l'ultimo "comprato" (per il tasto Annulla).
create or replace function public.undo_bought(p_code text, p_id uuid, p_prev_status text default 'out')
returns void language plpgsql security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  update products set on_list = true, status = coalesce(p_prev_status, 'out'), updated_at = now()
   where id = p_id and house_id = v_house;
  if found then
    delete from purchases
     where id = (select id from purchases where product_id = p_id
                 order by bought_at desc limit 1);
  end if;
end $$;

create or replace function public.delete_product(p_code text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_house uuid := _require_house(p_code);
begin
  delete from products where id = p_id and house_id = v_house;
end $$;

-- ---------------------------------------------------------------------
--  Permessi: l'app (ruolo anon) può chiamare solo le funzioni pubbliche
-- ---------------------------------------------------------------------
revoke execute on function public._require_house(text) from public, anon, authenticated;

grant execute on function
  public.create_house(text, text),
  public.rename_house(text, text),
  public.get_state(text),
  public.add_product(text, text, text, boolean),
  public.update_product(text, uuid, text, text),
  public.set_status(text, uuid, text),
  public.set_on_list(text, uuid, boolean),
  public.mark_bought(text, uuid),
  public.undo_bought(text, uuid, text),
  public.delete_product(text, uuid)
to anon, authenticated;
