// Lettore prezzi: cerca un prodotto sugli shop online e restituisce i risultati
// con prezzo e prezzo al kg/litro. Legge solo pagine pubbliche di ricerca.
//   GET <supabase>/functions/v1/prezzi?chain=conad&q=latte parzialmente scremato
// (Edge Function Supabase; prima era una Netlify Function)
// Oggi: Conad. Le altre catene mostrano i prezzi solo dopo aver scelto
// CAP/negozio, quindi per loro restano i prezzi inseriti a mano.

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

const decode = (s) => s
  .replace(/&#34;/g, '"').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&amp;/g, '&');
const strip = (s) => decode(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const num = (s) => {
  const m = String(s || '').replace(/\./g, '').match(/(\d+(?:,\d+)?)/);
  return m ? Number(m[1].replace(',', '.')) : null;
};
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Unità base: kg, l oppure pz
function baseUnit(qty, um) {
  const u = norm(um).replace(/\./g, '');
  if (qty == null || !(qty > 0)) return null;
  if (['kg'].includes(u)) return { qty, unit: 'kg' };
  if (['g', 'gr', 'grammi'].includes(u)) return { qty: qty / 1000, unit: 'kg' };
  if (['l', 'lt', 'litri', 'litro'].includes(u)) return { qty, unit: 'l' };
  if (['ml'].includes(u)) return { qty: qty / 1000, unit: 'l' };
  if (['cl'].includes(u)) return { qty: qty / 100, unit: 'l' };
  if (['pz', 'pezzi', 'n', 'nr'].includes(u)) return { qty, unit: 'pz' };
  return null;
}

async function conad(q) {
  const url = 'https://spesaonline.conad.it/search?query=' + encodeURIComponent(q);
  const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'it-IT,it;q=0.9', accept: 'text/html' } });
  if (!res.ok) throw new Error('conad ' + res.status);
  const html = await res.text();
  const parts = html.split('data-product="').slice(1);
  const items = [];
  for (const part of parts) {
    const end = part.indexOf('"');
    let d;
    try { d = JSON.parse(decode(part.slice(0, end))); } catch { continue; }
    const card = part.slice(end, end + 12000);
    const href = (card.match(/href="(\/p\/[^"]+)"/) || [])[1];
    const priceTxt = (card.match(/class="[^"]*product-price[^"]*f-roboto[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1];
    const unitTxt = strip((card.match(/class="product-price-kg[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1]);
    const sizeTxt = strip((card.match(/class="product-quantity[^"]*"[^>]*>([\s\S]*?)<\/b>/) || [])[1]);
    let price = num(strip(priceTxt));
    if (!(price > 0) && d.basePrice > 0) price = d.basePrice;
    if (!(price > 0)) continue; // non disponibile
    const base = baseUnit(d.netQuantity, d.netQuantityUm);
    let unitPrice = null, unit = base ? base.unit : null;
    const um = unitTxt.match(/([\d.,]+)\s*€\s*\/\s*(kg|l|lt|pz)/i);
    if (um) { unitPrice = num(um[1]); unit = norm(um[2]).replace('lt', 'l'); }
    else if (base) unitPrice = Math.round((price / base.qty) * 100) / 100;
    items.push({
      code: String(d.code || ''),
      name: d.nome || '',
      brand: d.marchio || '',
      size: sizeTxt,
      qty: base ? base.qty : null,
      price,
      unitPrice,
      unit,
      url: href ? 'https://spesaonline.conad.it' + href : null,
      category: [d.categoriaPrimoLivello, d.categoriaSecondoLivello, d.categoriaTerzoLivello].filter(Boolean).join(' › '),
      cat1: d.categoriaPrimoLivello || '',
      cat2: d.categoriaSecondoLivello || '',
    });
  }
  return items;
}

const CHAINS = { conad };

// Prodotti pertinenti: tutte le parole della ricerca nel nome (o nella categoria),
// niente prodotti per animali (salvo se li cerchi), e solo dei reparti
// dei primi risultati dello shop (così "tonno" resta tonno in scatola e non
// diventa cibo per gatti "con tonno", "mozzarella" non diventa uno snack surgelato)
const PET = /animali|gatt|can[ei]\b|cuccioli/;
function relevant(items, q) {
  const nq = norm(q);
  const words = nq.split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  let rel = items.filter((it) => {
    const hay = norm(it.name + ' ' + it.category);
    const compact = hay.replace(/[^a-z0-9]/g, '');
    return words.every((w) => hay.includes(w) || compact.includes(w));
  });
  if (!PET.test(nq)) rel = rel.filter((it) => !PET.test(norm(it.cat1 + ' ' + it.cat2)));
  // nel nome la parola cercata deve venire prima di un "con ..." (es. "Pasta con tonno" no)
  const main = rel.filter((it) => {
    const n = norm(it.name);
    const cut = n.search(/\b(con|al gusto|gusto)\b/);
    const head = cut > 0 ? n.slice(0, cut) : n;
    const compact = head.replace(/[^a-z0-9]/g, '');
    return words.every((w) => head.includes(w) || compact.includes(w));
  });
  if (main.length) rel = main;
  const top = new Set(rel.slice(0, 3).map((it) => it.cat2));
  return rel.filter((it) => top.has(it.cat2));
}
// Il più conveniente a parità di quantità: prezzo al kg/l più basso,
// nell'unità più frequente tra i risultati (per non confrontare kg con litri)
function cheapest(items) {
  const withUnit = items.filter((it) => it.unitPrice != null && it.unit);
  if (!withUnit.length) return items.slice().sort((a, b) => a.price - b.price)[0] || null;
  const count = {};
  for (const it of withUnit.slice(0, 12)) count[it.unit] = (count[it.unit] || 0) + 1;
  const unit = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  return withUnit.filter((it) => it.unit === unit).sort((a, b) => a.unitPrice - b.unitPrice || a.price - b.price)[0];
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'cache-control': 'public, max-age=3600',
};

const handler = async (req) => {
  const u = new URL(req.url);
  const chain = norm(u.searchParams.get('chain') || '');
  const q = String(u.searchParams.get('q') || '').trim().slice(0, 80);
  const headers = CORS;
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (!q) return Response.json({ error: 'q' }, { status: 400, headers });
  const fn = CHAINS[chain];
  if (!fn) return Response.json({ chain, supported: false, items: [] }, { headers });
  try {
    const all = await fn(q);
    const rel = relevant(all, q);
    const pool = rel.length ? rel : all;
    const debug = u.searchParams.get('debug') ? { all: all.map((it) => `${it.name} | ${it.cat2}`) } : {};
    return Response.json({ chain, supported: true, q, best: cheapest(pool), items: pool.slice(0, 30), ...debug }, { headers });
  } catch (e) {
    return Response.json({ chain, supported: true, error: String(e.message || e), items: [] }, { status: 502, headers });
  }
};

Deno.serve(handler);
