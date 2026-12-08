import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { t, catLabel, applyI18n, APP_NAME, LANG, LANG_CHOICE, LANG_NAMES, setLang } from './i18n.js';

// ---------------------------------------------------------------------
//  Dati fissi
// ---------------------------------------------------------------------
const CATEGORIES = [
  'Frutta e verdura', 'Carne e pesce', 'Latticini e uova', 'Pane e colazione',
  'Pasta, riso e farine', 'Conserve e condimenti', 'Surgelati', 'Bevande',
  'Snack e dolci', 'Casa e pulizia', 'Igiene personale', 'Altro',
];

const STATUS = {
  ok:  { label: t('status_ok'),  next: 'low' },
  low: { label: t('status_low'), next: 'out' },
  out: { label: t('status_out'), next: 'ok'  },
};

// Parole chiave → categoria (vince la più lunga che inizia una parola)
const KEYWORDS = {
  'Frutta e verdura': 'apple banana orange lemon lettuce salad tomato potato onion carrot garlic fruit vegetable grape strawberr spinach broccoli pepper mushroom cucumber mel pere pera banan aranc limon insalat lattuga rucola pomodor zucchin patate patata cipoll carot aglio frutta verdur kiwi uva fragol spinac broccol peperon melanzan funghi finocch mandarin clementin basilico prezzemolo sedano cavol avocado ananas pesche albicocc ciliegi cetriol porri asparag carciof',
  'Carne e pesce': 'chicken beef pork meat sausage ham bacon turkey fish salmon tuna_steak shrimp pollo petto manzo maiale carne macinat salsicc prosciutt salame bresaola mortadell wurstel tacchino hamburger pesce salmone merluzz gamber speck pancett cotolett fesa vitello coppa arrosto spezzatino polpo calamar orata branzino',
  'Latticini e uova': 'milk butter cheese egg eggs cream yoghurt latte yogurt yogurth burro formagg mozzarell parmigian grana ricotta uova uovo panna stracchino mascarpone scamorza gorgonzola fontina toma crescenza philadelphia kefir provola emmental',
  'Pane e colazione': 'bread cereal jam honey coffee tea biscuit cookie toast pane biscott fette cereali muesli marmellat confettur nutella cracker grissin cornett merendin brioche caffe caffè tè the tisan camomill miele piadin pan_di_stelle macine orzo_solubile cacao',
  'Pasta, riso e farine': 'pasta spaghett penne fusill rigaton farfall riso farina lievito gnocchi lasagn tortellin ravioli couscous farro polenta pangrattato tagliatell orzo quinoa',
  'Conserve e condimenti': 'olio aceto sale zucchero pepe passata pelati sugo pesto tonno legumi ceci fagioli lenticch piselli maionese ketchup senape dado brodo spezie origano olive capperi mais acciugh sottaceti',
  'Surgelati': 'surgelat gelat bastoncin minestrone sofficini',
  'Bevande': 'acqua vino birra succo succhi coca aranciata bibit spremut tonica chinotto sprite fanta prosecco spumante thè_freddo estathe',
  'Snack e dolci': 'patatine cioccolat caramell snack dolci torta gomme chips popcorn noccioline frutta_secca mandorl noci pistacch taralli wafer',
  'Casa e pulizia': 'detersiv ammorbident sgrassat candeggin spugn scottex carta_cucina carta_assorbente sacchetti sacchi pellicola alluminio pastiglie anticalcare panni swiffer brillantante lavatrice lavastoviglie piatti_detersivo',
  'Igiene personale': 'shampoo bagnoschiuma sapone dentifric spazzolin deodorant carta_igienica assorbent rasoi cotton crema balsamo collutorio salviett fazzolett pannolin',
};
const KEYWORD_LIST = Object.entries(KEYWORDS)
  .flatMap(([cat, words]) => words.split(' ').map((w) => [norm(w.replace(/_/g, ' ')), cat]))
  .sort((a, b) => b[0].length - a[0].length);

// Icone: parole chiave → emoji (stessa regola: vince la più lunga)
const EMOJI = {
  '🥛': 'latte panna kefir', '🥣': 'yogurt yogurth cereali muesli', '🧈': 'burro',
  '🧀': 'formagg parmigian grana mozzarell ricotta stracchino mascarpone scamorza gorgonzola fontina toma crescenza philadelphia provola emmental',
  '🥚': 'uova uovo', '🍞': 'pane fette pancarre', '🍪': 'biscott pan_di_stelle macine wafer', '🥐': 'cornett brioche merendin',
  '🍫': 'nutella cioccolat cacao', '🍯': 'marmellat confettur miele', '☕': 'caffe caffè orzo_solubile', '🍵': 'tè the tisan camomill',
  '🥨': 'grissin taralli', '🍘': 'cracker', '🫓': 'piadin', '🍝': 'pasta spaghett penne fusill rigaton farfall tagliatell lasagn',
  '🍚': 'riso', '🌾': 'farina lievito farro orzo quinoa couscous pangrattato', '🥟': 'gnocchi tortellin ravioli', '🍕': 'pizza',
  '🫒': 'olio olive', '🧂': 'sale pepe spezie origano', '🍬': 'zucchero caramell gomme', '🍅': 'passata pelati sugo pomodor',
  '🌿': 'pesto basilico prezzemolo rosmarino salvia', '🐟': 'tonno pesce merluzz orata branzino bastoncin acciugh',
  '🫘': 'ceci fagioli lenticch legumi', '🫛': 'piselli fagiolini', '🌽': 'mais polenta', '🥫': 'maionese ketchup senape dado brodo sottaceti capperi',
  '🍎': 'mel frutta', '🍐': 'pere pera', '🍌': 'banan', '🍊': 'aranc mandarin clementin', '🍋': 'limon', '🍇': 'uva',
  '🍓': 'fragol', '🥝': 'kiwi', '🍍': 'ananas', '🍑': 'pesche albicocc', '🍒': 'ciliegi', '🥑': 'avocado',
  '🥬': 'insalat lattuga rucola spinac cavol verdur', '🥦': 'broccol', '🥒': 'zucchin cetriol', '🥔': 'patate patata', '🧅': 'cipoll porri',
  '🧄': 'aglio', '🥕': 'carot', '🫑': 'peperon', '🍆': 'melanzan', '🍄': 'funghi', '🌰': 'castagn',
  '🍗': 'pollo petto tacchino cotolett', '🥩': 'manzo carne vitello macinat hamburger fesa spezzatino arrosto', '🥓': 'maiale pancett speck bacon',
  '🍖': 'prosciutt salame mortadell bresaola coppa', '🌭': 'salsicc wurstel', '🍣': 'salmone', '🦐': 'gamber', '🦑': 'polpo calamar',
  '🧊': 'surgelat ghiaccio', '🍨': 'gelat', '💧': 'acqua', '🍷': 'vino', '🍺': 'birra', '🍾': 'prosecco spumante',
  '🧃': 'succo succhi spremut', '🥤': 'coca aranciata bibit sprite fanta chinotto tonica estathe thè_freddo',
  '🍟': 'patatine chips', '🍰': 'torta dolci', '🍿': 'popcorn', '🥜': 'noccioline mandorl noci pistacch frutta_secca arachidi',
  '🧴': 'detersiv ammorbident sgrassat candeggin anticalcare shampoo balsamo bagnoschiuma deodorant crema', '🧽': 'spugn',
  '🧻': 'scottex carta_cucina carta_assorbente carta_igienica salviett pellicola alluminio', '🗑️': 'sacchetti sacchi',
  '🍽️': 'pastiglie lavastoviglie brillantante piatti', '🧺': 'lavatrice', '🧹': 'panni swiffer scopa',
  '🧼': 'sapone', '🪥': 'dentifric spazzolin collutorio', '🪒': 'rasoi', '🤧': 'fazzolett', '👶': 'pannolin', '☁️': 'cotton',
  '🐱': 'gatto crocchette lettiera', '🐶': 'cane',
};
const EMOJI_LIST = Object.entries(EMOJI)
  .flatMap(([e, words]) => words.split(' ').map((w) => [norm(w.replace(/_/g, ' ')), e]))
  .sort((a, b) => b[0].length - a[0].length);
const CATEGORY_EMOJI = {
  'Frutta e verdura': '🥗', 'Carne e pesce': '🍖', 'Latticini e uova': '🧀', 'Pane e colazione': '🥐',
  'Pasta, riso e farine': '🍝', 'Conserve e condimenti': '🥫', 'Surgelati': '🧊', 'Bevande': '🥤',
  'Snack e dolci': '🍪', 'Casa e pulizia': '🧽', 'Igiene personale': '🧴', 'Altro': '🛒',
};

// Prezzi e unità: spenti di base, si accendono con la spunta in lista (per telefono)
let pricesOn = false;
const DEFAULT_CHAINS = ['Coop', 'Conad', 'Mercatò', 'Esselunga', 'Carrefour'];

// ---------------------------------------------------------------------
//  Stato
// ---------------------------------------------------------------------
const configured = !SUPABASE_URL.includes('XXXX') && !SUPABASE_ANON_KEY.includes('XXXX');
const sb = configured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  : null;

const state = {
  code: null,
  house: { name: t('house_default') },
  products: [],
  tab: load('dispensa.tab') || 'lista',
  view: load('dispensa.view') || 'griglia',
  editingId: null,
};

let channel = null;
let inflight = 0;
let queue = Promise.resolve();
let refreshing = false;
let refreshAgain = false;

const $ = (sel) => document.querySelector(sel);

// ---------------------------------------------------------------------
//  Utilità
// ---------------------------------------------------------------------
function norm(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function load(key) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key, val) { try { val == null ? localStorage.removeItem(key) : localStorage.setItem(key, val); } catch { /* niente */ } }

function matchKeyword(name, list) {
  const n = ' ' + norm(name);
  for (const [kw, value] of list) {
    if (n.includes(' ' + kw)) return value;
  }
  return null;
}
function guessCategory(name) {
  return matchKeyword(name, KEYWORD_LIST) || 'Altro';
}
function emojiFor(p) {
  return matchKeyword(p.name, EMOJI_LIST) || CATEGORY_EMOJI[p.category] || '🛒';
}

function newCode() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 caratteri, niente l/o/0/1
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => alphabet[b % 32]).join('');
}

function codeFrom(text) {
  if (!text) return null;
  const m = String(text).match(/casa=([a-z0-9]{16})/) || String(text).trim().match(/^([a-z0-9]{16})$/);
  return m ? m[1] : null;
}

function inviteLink() {
  return location.origin + location.pathname + '#casa=' + state.code;
}

function daysSince(iso) {
  return (Date.now() - new Date(iso).getTime()) / 86400000;
}
function ago(iso) {
  const d = Math.floor(daysSince(iso));
  return d <= 0 ? t('ago_today') : d === 1 ? t('ago_yesterday') : t('ago_days', { n: d });
}

function catIndex(c) {
  const i = CATEGORIES.indexOf(c);
  return i === -1 ? CATEGORIES.length : i;
}

function groupByCategory(items) {
  const groups = new Map();
  [...items]
    .sort((a, b) => catIndex(a.category) - catIndex(b.category) || a.name.localeCompare(b.name, LANG))
    .forEach((p) => {
      if (!groups.has(p.category)) groups.set(p.category, []);
      groups.get(p.category).push(p);
    });
  return groups;
}

function findByName(name) {
  const n = norm(name);
  return state.products.find((p) => norm(p.name) === n);
}
function findById(id) {
  return state.products.find((p) => p.id === id);
}

// ---------------------------------------------------------------------
//  Prezzi
// ---------------------------------------------------------------------
function chains() {
  const c = state.house.chains;
  return Array.isArray(c) && c.length ? c : DEFAULT_CHAINS;
}
// Voce prezzo di un prodotto per una catena (nome confrontato senza maiuscole/accenti)
function priceEntry(p, chain) {
  const prices = p.prices || {};
  const n = norm(chain);
  const key = Object.keys(prices).find((k) => norm(k) === n);
  return key ? prices[key] : null;
}
// Prezzo per la quantità di riferimento del prodotto (es. 1 l):
// per i prezzi letti dallo shop si usa il prezzo al kg/l, così il confronto
// è a parità di quantità; quelli a mano valgono per la stessa quantità.
function priceOf(p, chain) {
  const e = priceEntry(p, chain);
  if (!e) return null;
  if (e.auto && e.unit_price != null && Number(p.ref_qty) > 0 && p.ref_unit === e.unit) {
    return Math.round(Number(e.unit_price) * Number(p.ref_qty) * 100) / 100;
  }
  return e.price != null && e.price !== '' ? Number(e.price) : null;
}
const AUTO_CHAINS = ['conad']; // catene di cui l'app legge da sola i prezzi
const isAutoChain = (chain) => AUTO_CHAINS.includes(norm(chain));
const UNIT_LABEL = { kg: 'kg', l: 'l', pz: 'pz' };
function qtyLabel(qty, unit) {
  const q = Number(qty);
  if (!(q > 0)) return '';
  if (unit === 'kg' && q < 1) return `${Math.round(q * 1000)} g`;
  if (unit === 'l' && q < 1) return `${Math.round(q * 1000)} ml`;
  return `${String(q).replace('.', ',')} ${UNIT_LABEL[unit] || unit || ''}`.trim();
}

// ---------------------------------------------------------------------
//  Prezzi automatici dagli shop (tramite /api/prezzi su Netlify)
// ---------------------------------------------------------------------
const AUTO_MAX_AGE = 12 * 3600 * 1000;
const autoTried = new Map(); // id|catena -> ultimo tentativo (in questa sessione)
let autoRunning = false;
let autoBlocked = false;     // database non aggiornato: smetto di provare

function needsAuto(p, chain) {
  const e = priceEntry(p, chain);
  if (e && !e.auto && e.price != null && e.price !== '') return false; // prezzo messo a mano
  const key = p.id + '|' + norm(chain);
  if (Date.now() - (autoTried.get(key) || 0) < 10 * 60 * 1000) return false;
  if (!e || !e.auto) return true;
  return Date.now() - new Date(e.updated_at || 0).getTime() > AUTO_MAX_AGE;
}

async function autoPrices(onlyId) {
  if (!pricesOn) return;
  if ((autoRunning && !onlyId) || autoBlocked || !state.code || !navigator.onLine) return;
  const auto = chains().filter(isAutoChain);
  if (!auto.length) return;
  const jobs = [];
  for (const p of state.products) {
    if (p.id.startsWith('tmp-')) continue;
    if (onlyId ? p.id !== onlyId : !p.on_list) continue;
    for (const chain of auto) if (onlyId ? !priceEntry(p, chain) || priceEntry(p, chain).auto : needsAuto(p, chain)) jobs.push([p, chain]);
  }
  if (!jobs.length) return;
  autoRunning = true;
  const code = state.code;
  try {
    for (const [p, chain] of jobs.slice(0, 15)) {
      if (code !== state.code || autoBlocked) break;
      autoTried.set(p.id + '|' + norm(chain), Date.now());
      let data;
      try {
        const r = await fetch(`${SUPABASE_URL}/functions/v1/prezzi?chain=${encodeURIComponent(norm(chain))}&q=${encodeURIComponent(p.search || p.name)}`);
        data = await r.json();
      } catch { continue; }
      const b = data && data.best;
      if (!b) continue;
      if (!(Number(p.ref_qty) > 0) && b.qty > 0 && b.unit) {
        act('set_product_ref', { p_id: p.id, p_search: p.search || null, p_ref_qty: b.qty, p_ref_unit: b.unit },
          () => { p.ref_qty = b.qty; p.ref_unit = b.unit; });
      }
      const label = `${b.name}${b.size && !b.name.includes(b.size) ? ' · ' + b.size : ''}`;
      act('set_auto_price', {
        p_id: p.id, p_chain: chain, p_price: b.price, p_unit_price: b.unitPrice,
        p_unit: b.unit, p_label: label, p_url: b.url,
      }, () => {
        p.prices = { ...(p.prices || {}) };
        for (const k of Object.keys(p.prices)) if (norm(k) === norm(chain)) delete p.prices[k];
        p.prices[chain] = { price: b.price, unit_price: b.unitPrice, unit: b.unit, label, url: b.url,
          auto: true, updated_at: new Date().toISOString() };
      });
    }
  } finally {
    autoRunning = false;
  }
}
function euro(n) {
  return Number(n).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
}
function parsePrice(s) {
  const t = String(s || '').replace(/[€\s]/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}
function cleanUrl(s) {
  const t = String(s || '').trim();
  if (!t) return null;
  return /^https?:\/\//i.test(t) ? t : 'https://' + t;
}
function cheapest(p) {
  let best = null;
  for (const c of chains()) {
    const v = priceOf(p, c);
    if (v != null && (!best || v < best.price)) best = { chain: c, price: v };
  }
  return best;
}
const qtyOf = (p) => Math.max(1, Number(p.list_qty) || 1);
// Unità base del prodotto: il formato scelto (es. "Tonno al naturale 3 x 80 g") o la quantità
function unitLabel(p, e) {
  if (e && e.auto && e.label) return e.label;
  return Number(p.ref_qty) > 0 ? qtyLabel(p.ref_qty, p.ref_unit) : '';
}
// Riga sotto il prodotto in lista: solo l'unità base (es. "240 g")
function priceMeta(p) {
  const u = Number(p.ref_qty) > 0 ? qtyLabel(p.ref_qty, p.ref_unit) : '';
  return u ? `<span class="meta">${esc(u)}</span>` : '';
}

function searchUrl(chain, name) {
  return 'https://www.google.com/search?q=' + encodeURIComponent(`${chain} spesa online ${name}`);
}

// Quando ricomprarlo: se è passato ~l'85% dell'intervallo medio
function dueInfo(p) {
  const every = Number(p.avg_interval_days);
  if (p.on_list || !p.last_bought || !every || every < 0.5) return null;
  const since = daysSince(p.last_bought);
  if (since < every * 0.85) return null;
  return { since: Math.floor(since), every: Math.max(1, Math.round(every)) };
}

// ---------------------------------------------------------------------
//  Server
// ---------------------------------------------------------------------
async function rpc(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, { p_code: state.code, ...args });
  if (error) throw error;
  return data;
}

function setSync(mode) {
  const el = $('#sync');
  el.className = 'sync ' + mode;
  el.title = mode === 'busy' ? t('sync_busy') : mode === 'error' ? t('sync_err') : t('sync_ok');
}

async function refresh() {
  if (!state.code) return;
  if (inflight > 0 || refreshing) { refreshAgain = true; return; }
  refreshing = true;
  const code = state.code;
  try {
    const data = await rpc('get_state');
    if (code !== state.code) { refreshAgain = true; return; } // nel frattempo hai cambiato dispensa
    state.house = data.house || { name: t('house_default') };
    state.products = data.products || [];
    setSync('ok');
    renderData();
    setTimeout(() => autoPrices(), 300);
  } catch (e) {
    handleError(e);
  } finally {
    refreshing = false;
    if (refreshAgain) { refreshAgain = false; refresh(); }
  }
}

// Le modifiche partono una alla volta, nell'ordine in cui le fai.
// L'interfaccia si aggiorna subito, poi si riallinea col server.
function act(fn, args, applyLocally) {
  if (applyLocally) { applyLocally(); renderData(); }
  inflight++;
  setSync('busy');
  const run = queue.then(async () => {
    try {
      const r = await rpc(fn, args);
      notifyOthers();
      return r;
    } catch (e) {
      handleError(e);
      return undefined;
    } finally {
      inflight--;
      if (inflight === 0) refresh();
    }
  });
  queue = run;
  return run;
}

function handleError(e) {
  const msg = (e && (e.message || e.details)) || String(e);
  console.warn('[dispensa]', e);
  if (msg.includes('casa_non_trovata')) {
    leaveHouse();
    showWelcome(t('err_nohouse'));
    return;
  }
  if (e && e.code === '23505') { toast(t('err_dup')); return; }
  if (msg.includes('nome_vuoto')) { toast(t('err_name')); return; }
  if (/set_auto_price|set_product_ref/.test(msg)) {
    if (!autoBlocked) toast(t('err_db_auto'));
    autoBlocked = true;
    return;
  }
  if ((e && e.code === 'PGRST202') || /set_price|set_chains/.test(msg)) {
    toast(t('err_db_prices'));
    return;
  }
  setSync('error');
  toast(t('err_offline'));
}

function subscribe() {
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('casa-' + state.code, { config: { broadcast: { self: false } } });
  channel.on('broadcast', { event: 'changed' }, () => refresh()).subscribe();
}

function notifyOthers() {
  if (channel) channel.send({ type: 'broadcast', event: 'changed', payload: {} }).catch(() => {});
}

// ---------------------------------------------------------------------
//  Interfaccia: rendering
// ---------------------------------------------------------------------
function renderData() {
  $('#house-name').textContent = state.house.name || t('house_default');
  if (state.code && state.house.name) rememberHouse(state.code, state.house.name);
  document.title = (state.house.name || t('house_default')) + ' · ' + APP_NAME;

  const onList = state.products.filter((p) => p.on_list);
  const count = $('#list-count');
  count.textContent = onList.length;
  count.hidden = onList.length === 0;

  $('#product-names').innerHTML = state.products
    .filter((p) => !p.on_list)
    .map((p) => `<option value="${esc(p.name)}"></option>`).join('');

  renderList(onList);
  renderEstimate(onList);
  renderSuggestions();
  renderPantry();
}

function renderList(onList) {
  const el = $('#list-items');
  if (onList.length === 0) {
    el.innerHTML = `<div class="empty"><p class="empty-title">${t('list_empty_title')}</p>
      <p>${t('list_empty_body')}</p></div>`;
    return;
  }
  let html = '';
  for (const [cat, items] of groupByCategory(onList)) {
    html += `<h3 class="cat">${esc(catLabel(cat))}</h3><ul class="items">`;
    for (const p of items) {
      const badge = '';
      const meta = priceMeta(p);
      html += `<li class="item compact${p.status === 'low' ? ' row-low' : ''}" data-id="${esc(p.id)}">
        <button class="check" data-action="buy" aria-label="${esc(t('aria_buy', { name: p.name }))}"></button>
        <span class="row-emoji" aria-hidden="true">${emojiFor(p)}</span>
        <button class="name-btn" data-action="edit"><span class="name">${esc(p.name)}</span>${meta}</button>${badge}
        <div class="qty" role="group" aria-label="${t('qty')}">
          <button type="button" data-action="qty-minus" aria-label="${t('qty_less')}"${qtyOf(p) <= 1 ? ' disabled' : ''}>−</button>
          <span class="qty-n">${qtyOf(p)}</span>
          <button type="button" data-action="qty-plus" aria-label="${t('qty_more')}">+</button>
        </div>
        <button class="icon-btn" data-action="unlist" aria-label="${t('unlist')}">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
      </li>`;
    }
    html += '</ul>';
  }
  el.innerHTML = html;
}

// Costo della lista per supermercato
function renderEstimate(onList) {
  const el = $('#estimate');
  if (onList.length === 0 || !pricesOn) { el.innerHTML = ''; return; }
  const n = onList.length;
  const rows = chains().map((chain) => {
    let total = 0, count = 0;
    for (const p of onList) {
      const v = priceOf(p, chain);
      if (v != null) { total += v * qtyOf(p); count++; }
    }
    return { chain, total, count };
  });
  const anyPrice = rows.some((r) => r.count > 0);
  if (!anyPrice) {
    el.innerHTML = `<h2 class="section">${t('est_title')}</h2>
      <p class="hint">${t('est_none_hint')}</p>`;
    return;
  }
  const full = rows.filter((r) => r.count === n);
  const bestFull = full.length >= 2 ? full.reduce((a, b) => (b.total < a.total ? b : a)) : null;
  // Spesa "mista": per ogni prodotto il prezzo più basso tra le catene
  let mix = 0, mixCount = 0;
  for (const p of onList) { const b = cheapest(p); if (b) { mix += b.price * qtyOf(p); mixCount++; } }

  rows.sort((a, b) => (b.count === n) - (a.count === n) || (a.count === 0) - (b.count === 0) || a.total - b.total);
  el.innerHTML = `<h2 class="section">${t('est_title')}</h2>
    <p class="hint">${esc(t('est_hint'))}</p>
    <ul class="items est">${rows.map((r) => {
      const missing = n - r.count;
      const meta = r.count === 0 ? t('est_noprice')
        : missing === 0 ? t('est_all') : missing === 1 ? t('est_miss1') : t('est_missn', { n: missing });
      const isBest = bestFull && r.chain === bestFull.chain;
      return `<li class="item${isBest ? ' est-best' : ''}${r.count === 0 ? ' est-empty' : ''}">
        <span class="name"><span>${esc(r.chain)}${isBest ? ` <span class="badge best">${t('est_best')}</span>` : ''}</span><span class="meta">${meta}</span></span>
        <span class="est-total">${r.count ? euro(r.total) : '–'}</span>
      </li>`;
    }).join('')}
    </ul>
    ${mixCount > 0 && chains().length > 1 ? `<p class="hint est-mix">${t('est_mix', { total: euro(mix) })}${mixCount < n ? t('est_mix_part', { k: mixCount, n }) : ''}.</p>` : ''}
    ${!bestFull && full.length < 2 ? `<p class="hint">${t('est_need')}</p>` : ''}`;
}

function renderSuggestions() {
  const el = $('#suggestions');
  const due = state.products
    .map((p) => ({ p, d: dueInfo(p) }))
    .filter((x) => x.d)
    .sort((a, b) => b.d.since / b.d.every - a.d.since / a.d.every);
  if (due.length === 0) { el.innerHTML = ''; return; }
  el.innerHTML = `<h2 class="section">${t('sugg_title')}</h2>
    <p class="hint">${t('sugg_hint')}</p>
    <ul class="items">${due.map(({ p, d }) => `
      <li class="item sugg" data-id="${esc(p.id)}">
        <span class="name">${esc(p.name)}<span class="meta">${t('sugg_meta', { d: d.every, ago: ago(p.last_bought) })}</span></span>
        <button class="btn-chip" data-action="list">${t('add')}</button>
      </li>`).join('')}
    </ul>`;
}

// Suggerimenti sotto il campo della lista: prodotti della dispensa che corrispondono
function renderListSugg() {
  const box = $('#list-sugg');
  const raw = $('#list-input').value.trim();
  const q = norm(raw);
  if (!q) { box.hidden = true; box.innerHTML = ''; return; }
  const matches = state.products
    .filter((p) => norm(p.name).includes(q))
    .sort((a, b) => (a.on_list - b.on_list)
      || (norm(b.name).startsWith(q) - norm(a.name).startsWith(q))
      || a.name.localeCompare(b.name, LANG))
    .slice(0, 6);
  const exact = state.products.some((p) => norm(p.name) === q);
  let html = matches.map((p) => `<li data-id="${esc(p.id)}">
      <button type="button" data-action="${p.on_list ? 'noop' : 'sugg-add'}"${p.on_list ? ' disabled' : ''}>
        <span class="row-emoji" aria-hidden="true">${emojiFor(p)}</span>
        <span class="sugg-name">${esc(p.name)}</span>
        ${p.on_list ? `<span class="meta">${t('in_list')}</span>` : ''}
      </button></li>`).join('');
  if (!exact) {
    html += `<li><button type="button" class="sugg-new" data-action="sugg-new" data-name="${esc(raw)}">
      <span class="row-emoji" aria-hidden="true">＋</span><span class="sugg-name">${esc(t('sugg_new', { name: raw }))}</span></button></li>`;
  }
  box.innerHTML = html;
  box.hidden = false;
}

function renderPantry() {
  const el = $('#pantry-items');
  const q = norm($('#pantry-input').value || '');
  const items = state.products.filter((p) => !q || norm(p.name).includes(q));
  if (state.products.length === 0) {
    el.innerHTML = `<div class="empty"><p class="empty-title">${t('pantry_empty_title')}</p>
      <p>${t('pantry_empty_body')}</p></div>`;
    return;
  }
  const raw = $('#pantry-input').value.trim();
  const exact = q && state.products.some((p) => norm(p.name) === q);
  const addBtn = q && !exact
    ? `<button type="button" class="pantry-new" data-action="pantry-new">＋ ${esc(t('sugg_new', { name: raw }))}</button>` : '';
  if (items.length === 0) { el.innerHTML = addBtn || `<div class="empty"><p>${t('pantry_none')}</p></div>`; return; }
  if (state.view === 'griglia') { el.innerHTML = addBtn + renderGrid(items); return; }
  let html = addBtn;
  for (const [cat, list] of groupByCategory(items)) {
    html += `<h3 class="cat">${esc(catLabel(cat))}</h3><ul class="items">`;
    for (const p of list) {
      const meta = [];
      if (p.on_list) meta.push(t('in_list'));
      if (p.last_bought) meta.push(t('bought', { ago: ago(p.last_bought) }));
      if (Number(p.avg_interval_days) >= 0.5) meta.push(t('every', { d: Math.max(1, Math.round(p.avg_interval_days)) }));
      html += `<li class="item row-${p.status}" data-id="${esc(p.id)}">
        <span class="row-emoji" aria-hidden="true">${emojiFor(p)}</span>
        <button class="name-btn" data-action="edit">
          <span class="name">${esc(p.name)}</span>
          ${meta.length ? `<span class="meta">${esc(meta.join(' · '))}</span>` : ''}
        </button>
        <button class="status s-${p.status}" data-action="cycle">${STATUS[p.status].label}</button>
      </li>`;
    }
    html += '</ul>';
  }
  el.innerHTML = html;
}

const STATUS_SHORT = { ok: '', low: t('short_low'), out: t('short_out') };

function renderGrid(items) {
  let html = '';
  for (const [cat, list] of groupByCategory(items)) {
    html += `<h3 class="cat">${esc(catLabel(cat))}</h3><ul class="grid">`;
    for (const p of list) {
      const cart = p.on_list && p.status === 'ok' ? `<span class="tile-cart" title="${t('in_list_title')}">🛒</span>` : '';
      html += `<li class="tile t-${p.status}" data-id="${esc(p.id)}">
        <button class="tile-main" data-action="cycle" aria-label="${esc(t('aria_tile', { name: p.name, status: STATUS[p.status].label }))}">
          <span class="tile-emoji" aria-hidden="true">${emojiFor(p)}</span>
          <span class="tile-name">${esc(p.name)}</span>
          <span class="tile-status">${STATUS_SHORT[p.status]}</span>
        </button>
        ${cart}
        <button class="tile-edit" data-action="edit" aria-label="${esc(t('aria_edit', { name: p.name }))}">
          <svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>
        </button>
      </li>`;
    }
    html += '</ul>';
  }
  return html;
}

function setView(view) {
  state.view = view;
  save('dispensa.view', view);
  document.querySelectorAll('.view-toggle button').forEach((b) => {
    const on = b.dataset.view === view;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
  $('.pantry-hint').innerHTML = view === 'griglia' ? t('hint_grid') : t('hint_list');
  renderPantry();
}

function showTab(tab) {
  state.tab = tab;
  save('dispensa.tab', tab);
  $('#tab-lista').hidden = tab !== 'lista';
  $('#tab-dispensa').hidden = tab !== 'dispensa';
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  window.scrollTo(0, 0);
}

let toastTimer = null;
function toast(text, actionLabel, onAction) {
  const el = $('#toast');
  $('#toast-text').textContent = text;
  const btn = $('#toast-action');
  btn.hidden = !actionLabel;
  btn.textContent = actionLabel || '';
  btn.onclick = () => { el.hidden = true; onAction && onAction(); };
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, actionLabel ? 5000 : 2500);
}

function fillCategorySelect(sel) {
  sel.innerHTML = CATEGORIES.map((c) => `<option value="${esc(c)}">${esc(catLabel(c))}</option>`).join('');
}

// ---------------------------------------------------------------------
//  Azioni
// ---------------------------------------------------------------------
function tempProduct(name, category, onList) {
  return {
    id: 'tmp-' + Math.random().toString(36).slice(2), name, category,
    status: onList ? 'out' : 'ok', on_list: onList,
    last_bought: null, recent_purchases: 0, avg_interval_days: null,
  };
}

function cleanName(name) {
  name = name.trim().replace(/\s+/g, ' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function addToList(name) {
  name = cleanName(name);
  if (!name) return;
  const p = findByName(name);
  if (p) {
    if (p.on_list) { toast(t('t_already_list', { name: p.name })); return; }
    act('set_on_list', { p_id: p.id, p_on_list: true }, () => { p.on_list = true; });
  } else {
    const cat = guessCategory(name);
    act('add_product', { p_name: name, p_category: cat, p_on_list: true },
      () => state.products.push(tempProduct(name, cat, true)));
  }
}

function addToPantry(name, category) {
  name = cleanName(name);
  if (!name) return;
  const p = findByName(name);
  if (p) { toast(t('t_already_pantry', { name: p.name })); return; }
  act('add_product', { p_name: name, p_category: category, p_on_list: null },
    () => state.products.push(tempProduct(name, category, false)));
}

function buy(p) {
  const prev = p.status;
  const prevBought = p.last_bought;
  act('mark_bought', { p_id: p.id }, () => {
    p.on_list = false; p.status = 'ok'; p.last_bought = new Date().toISOString();
  });
  toast(t('t_bought', { name: p.name }), t('undo'), () => {
    act('undo_bought', { p_id: p.id, p_prev_status: prev }, () => {
      p.on_list = true; p.status = prev; p.last_bought = prevBought;
    });
  });
}

function cycleStatus(p) {
  const next = STATUS[p.status].next;
  act('set_status', { p_id: p.id, p_status: next }, () => {
    p.status = next;
    p.on_list = next !== 'ok';
  });
  if (next === 'low') toast(t('t_added', { name: p.name }));
}

async function share() {
  const url = inviteLink();
  if (navigator.share) {
    try {
      await navigator.share({ title: APP_NAME, text: t('share_text', { house: state.house.name }), url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  copyText(url);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(t('t_link_copied'));
  } catch {
    $('#house-link').value = text;
    openHouseDialog();
  }
}

function openProductDialog(p) {
  state.editingId = p.id;
  $('#edit-name').value = p.name;
  $('#edit-cat').value = CATEGORIES.includes(p.category) ? p.category : 'Altro';
  $('#edit-search').value = p.search || '';
  $('#edit-search').placeholder = p.name;
  $('#edit-ref-qty').value = Number(p.ref_qty) > 0 ? String(Number(p.ref_qty)).replace('.', ',') : '';
  $('#edit-ref-unit').value = ['kg', 'l', 'pz'].includes(p.ref_unit) ? p.ref_unit : 'kg';
  $('#edit-prices').innerHTML = chains().map((chain) => {
    const e = priceEntry(p, chain) || {};
    const isAuto = !!e.auto;
    const price = !isAuto && e.price != null && e.price !== '' ? Number(e.price).toFixed(2).replace('.', ',') : '';
    const href = e.url || searchUrl(chain, p.search || p.name);
    const ref = priceOf(p, chain);
    const info = isAuto
      ? `<p class="p-auto">${t('auto')}: <a href="${esc(e.url || href)}" target="_blank" rel="noopener">${esc(e.label || t('product'))}</a>
         — ${euro(e.price)}${e.unit_price != null ? ` (${euro(e.unit_price)}/${esc(e.unit || '')})` : ''}${ref != null && Number(p.ref_qty) > 0 ? ` → <b>${euro(ref)}</b> ${t('per')} ${esc(qtyLabel(p.ref_qty, p.ref_unit))}` : ''}.
         ${t('auto_replace')}</p>`
      : isAutoChain(chain) && !price ? `<p class="p-auto">${t('auto_pending')}</p>` : '';
    return `<div class="price-row" data-chain="${esc(chain)}" data-auto="${isAuto ? '1' : ''}">
      <span class="chain">${esc(chain)}${isAutoChain(chain) ? ' <span class="badge best">auto</span>' : ''}</span>
      <input class="p-price" inputmode="decimal" placeholder="${isAuto && e.price != null ? esc(Number(e.price).toFixed(2).replace('.', ',')) : '€'}" value="${esc(price)}" aria-label="${esc(t('aria_price', { chain }))}">
      <a class="p-open" href="${esc(href)}" target="_blank" rel="noopener">${e.url ? t('open') : t('search')}</a>
      ${isAuto ? '' : `<input class="p-url" type="url" inputmode="url" placeholder="${t('url_ph')}" value="${esc(e.url || '')}" aria-label="${esc(t('aria_url', { chain }))}">`}
      ${info}
    </div>`;
  }).join('');
  const del = $('[data-action="delete-product"]');
  del.textContent = t('delete');
  del.dataset.confirm = '';
  $('#dlg-product').showModal();
}

// ---------------------------------------------------------------------
//  Più dispense: elenco salvato su questo telefono
// ---------------------------------------------------------------------
function houses() {
  try {
    const list = JSON.parse(load('dispensa.houses') || '[]');
    if (Array.isArray(list)) return list.filter((h) => h && /^[a-z0-9]{16}$/.test(h.code));
  } catch { /* niente */ }
  return [];
}
function saveHouses(list) { save('dispensa.houses', JSON.stringify(list)); }
function rememberHouse(code, name) {
  const list = houses();
  const h = list.find((x) => x.code === code);
  if (h) { if (name) h.name = name; } else list.push({ code, name: name || t('house_default') });
  saveHouses(list);
}
function forgetHouse(code) { saveHouses(houses().filter((h) => h.code !== code)); }

function renderHouseList() {
  const list = houses();
  $('#house-list').innerHTML = list.map((h) => `
    <li class="${h.code === state.code ? 'current' : ''}">
      <button type="button" data-action="house-switch" data-code="${esc(h.code)}">
        <span>${esc(h.name || t('house_default'))}</span>${h.code === state.code ? `<span class="badge best">${t('open_badge')}</span>` : ''}
      </button>
    </li>`).join('');
}

function openHouseDialog() {
  renderHouseList();
  $('#house-new-box').hidden = true;
  $('#house-join-box').hidden = true;
  $('#house-new-name').value = '';
  $('#house-join-link').value = '';
  $('#house-name-input').value = state.house.name || '';
  $('#house-chains-input').value = chains().join(', ');
  $('#house-link').value = inviteLink();
  const leave = $('[data-action="leave-house"]');
  leave.textContent = t('leave');
  leave.dataset.confirm = '';
  $('#dlg-house').showModal();
}

// ---------------------------------------------------------------------
//  Entrare / uscire da una casa
// ---------------------------------------------------------------------
function showWelcome(error) {
  $('#main').hidden = true;
  $('#welcome').hidden = false;
  const err = $('#welcome-error');
  err.textContent = error || '';
  err.hidden = !error;
}

async function enterHouse(code) {
  if (channel) { sb.removeChannel(channel); channel = null; }
  if (state.code !== code) {
    state.products = [];
    const known = houses().find((h) => h.code === code);
    state.house = { name: known ? known.name : t('house_default') };
  }
  state.code = code;
  save('dispensa.code', code);
  rememberHouse(code);
  history.replaceState(null, '', location.pathname + location.search + '#casa=' + code);
  $('#welcome').hidden = true;
  $('#main').hidden = false;
  showTab(state.tab);
  setView(state.view);
  renderData();
  subscribe();
  await refresh();
}

async function createHouse(rawName) {
  const name = String(rawName || '').trim() || t('house_default');
  const code = newCode();
  const { error } = await sb.rpc('create_house', { p_code: code, p_name: name });
  if (error) return false;
  rememberHouse(code, name);
  await enterHouse(code);
  toast(t('t_created'), t('invite'), share);
  return true;
}

function leaveHouse() {
  if (channel) { sb.removeChannel(channel); channel = null; }
  if (state.code) forgetHouse(state.code);
  state.code = null;
  state.products = [];
  state.house = { name: t('house_default') };
  save('dispensa.code', null);
  history.replaceState(null, '', location.pathname + location.search);
}

// ---------------------------------------------------------------------
//  Eventi
// ---------------------------------------------------------------------
function bindEvents() {
  fillCategorySelect($('#pantry-cat'));
  fillCategorySelect($('#edit-cat'));

  $('#form-create').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter || ev.target.querySelector('button');
    btn.disabled = true;
    const ok = await createHouse($('#create-name').value);
    btn.disabled = false;
    if (!ok) showWelcome(t('err_create_house'));
  });

  $('#form-join').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const code = codeFrom($('#join-input').value);
    if (!code) { showWelcome(t('err_bad_link')); return; }
    enterHouse(code);
  });

  $('#form-list').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const input = $('#list-input');
    addToList(input.value);
    input.value = '';
    renderListSugg();
    input.focus();
  });

  let catTouched = false;
  // Un solo campo: mentre scrivi filtra la dispensa; se il prodotto non c'è, lo aggiungi
  $('#pantry-input').addEventListener('input', (ev) => {
    if (!catTouched) $('#pantry-cat').value = guessCategory(ev.target.value);
    renderPantry();
  });
  $('#pantry-cat').addEventListener('change', () => { catTouched = true; });
  $('#form-pantry').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const input = $('#pantry-input');
    addToPantry(input.value, $('#pantry-cat').value);
    input.value = '';
    catTouched = false;
    $('#pantry-cat').value = 'Altro';
    renderPantry();
    input.focus();
  });

  // Lista: suggerimenti presi dalla dispensa mentre scrivi
  $('#list-input').addEventListener('input', renderListSugg);
  $('#list-input').addEventListener('focus', renderListSugg);
  $('#list-input').addEventListener('blur', () => setTimeout(() => { $('#list-sugg').hidden = true; }, 150));
  $('#list-sugg').addEventListener('mousedown', (ev) => ev.preventDefault()); // non perdere il focus

  $('#form-product').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const p = findById(state.editingId);
    $('#dlg-product').close();
    if (!p || p.id.startsWith('tmp-')) return;
    const name = $('#edit-name').value.trim();
    const category = $('#edit-cat').value;
    if (!name) return;
    if (name !== p.name || category !== p.category) {
      act('update_product', { p_id: p.id, p_name: name, p_category: category }, () => {
        p.name = name; p.category = category;
      });
    }
    // Ricerca e quantità di riferimento
    const search = $('#edit-search').value.trim();
    const refQty = parsePrice($('#edit-ref-qty').value);
    const refUnit = $('#edit-ref-unit').value;
    const newQty = refQty > 0 ? refQty : null;
    const searchChanged = (search || null) !== (p.search || null);
    if (searchChanged || newQty !== (Number(p.ref_qty) > 0 ? Number(p.ref_qty) : null) || (newQty && refUnit !== p.ref_unit)) {
      act('set_product_ref', { p_id: p.id, p_search: search || null, p_ref_qty: newQty, p_ref_unit: newQty ? refUnit : null }, () => {
        p.search = search || null; p.ref_qty = newQty; p.ref_unit = newQty ? refUnit : null;
      });
      if (searchChanged) {
        // nuova ricerca: rileggo subito i prezzi automatici
        for (const c of chains()) if (isAutoChain(c)) autoTried.delete(p.id + '|' + norm(c));
        const id = p.id;
        setTimeout(() => autoPrices(id), 800);
      }
    }

    let bad = false;
    document.querySelectorAll('#edit-prices .price-row').forEach((row) => {
      const chain = row.dataset.chain;
      const price = parsePrice(row.querySelector('.p-price').value);
      if (Number.isNaN(price)) { bad = true; return; }
      if (row.dataset.auto && price == null) return; // resta automatico
      const urlInput = row.querySelector('.p-url');
      const url = urlInput ? cleanUrl(urlInput.value) : null;
      const old = priceEntry(p, chain) || {};
      const oldPrice = old.price != null && old.price !== '' ? Number(old.price) : null;
      if (price === oldPrice && (url || null) === (old.url || null)) return;
      act('set_price', { p_id: p.id, p_chain: chain, p_price: price, p_url: url }, () => {
        p.prices = { ...(p.prices || {}) };
        for (const k of Object.keys(p.prices)) if (norm(k) === norm(chain)) delete p.prices[k];
        if (price != null || url) p.prices[chain] = { price, url, updated_at: new Date().toISOString() };
      });
    });
    if (bad) toast(t('err_bad_price'));
  });

  $('#form-house').addEventListener('submit', (ev) => {
    ev.preventDefault();
    $('#dlg-house').close();
    const name = $('#house-name-input').value.trim() || t('house_default');
    if (name !== state.house.name) {
      act('rename_house', { p_name: name }, () => { state.house.name = name; });
    }
    const list = $('#house-chains-input').value.split(',').map((s) => s.trim()).filter(Boolean);
    const seen = new Set();
    const newChains = list.filter((c) => !seen.has(norm(c)) && seen.add(norm(c))).slice(0, 12);
    if (newChains.length && newChains.join('|') !== chains().join('|')) {
      act('set_chains', { p_chains: newChains }, () => { state.house.chains = newChains; });
    }
  });

  document.addEventListener('click', (ev) => {
    const tabBtn = ev.target.closest('.tabs button');
    if (tabBtn) { showTab(tabBtn.dataset.tab); return; }
    const viewBtn = ev.target.closest('.view-toggle button');
    if (viewBtn) { setView(viewBtn.dataset.view); return; }

    const el = ev.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    const li = el.closest('[data-id]');
    const p = li ? findById(li.dataset.id) : null;
    if (p && p.id.startsWith('tmp-')) return; // ancora in salvataggio

    switch (action) {
      case 'pantry-new': $('#form-pantry').requestSubmit(); break;
      case 'sugg-add': if (p) { addToList(p.name); $('#list-input').value = ''; renderListSugg(); $('#list-input').focus(); } break;
      case 'sugg-new': addToList(el.dataset.name || ''); $('#list-input').value = ''; renderListSugg(); $('#list-input').focus(); break;
      case 'buy': if (p) buy(p); break;
      case 'unlist': if (p) act('set_on_list', { p_id: p.id, p_on_list: false }, () => { p.on_list = false; p.list_qty = 1; if (p.status !== 'ok') p.status = 'ok'; }); break;
      case 'list': if (p) act('set_on_list', { p_id: p.id, p_on_list: true }, () => { p.on_list = true; }); break;
      case 'cycle': if (p) cycleStatus(p); break;
      case 'edit': if (p) openProductDialog(p); break;
      case 'qty-plus': if (p) { const q = Math.min(99, qtyOf(p) + 1); act('set_list_qty', { p_id: p.id, p_qty: q }, () => { p.list_qty = q; }); } break;
      case 'qty-minus': if (p && qtyOf(p) > 1) { const q = qtyOf(p) - 1; act('set_list_qty', { p_id: p.id, p_qty: q }, () => { p.list_qty = q; }); } break;
      case 'share': share(); break;
      case 'house-settings': openHouseDialog(); break;
      case 'copy-link': copyText(inviteLink()); break;
      case 'close-dialog': el.closest('dialog').close(); break;
      case 'delete-product': {
        if (!el.dataset.confirm) { el.dataset.confirm = '1'; el.textContent = t('sure'); return; }
        const target = findById(state.editingId);
        $('#dlg-product').close();
        if (target) {
          act('delete_product', { p_id: target.id }, () => {
            state.products = state.products.filter((x) => x.id !== target.id);
          });
          toast(t('t_deleted', { name: target.name }));
        }
        break;
      }
      case 'leave-house': {
        if (!el.dataset.confirm) { el.dataset.confirm = '1'; el.textContent = t('sure'); return; }
        $('#dlg-house').close();
        leaveHouse();
        const rest = houses();
        if (rest.length) {
          enterHouse(rest[0].code);
          toast(t('t_left'));
        } else {
          showWelcome(t('welcome_left'));
        }
        break;
      }
      case 'house-switch': {
        const code = el.dataset.code;
        $('#dlg-house').close();
        if (code && code !== state.code) enterHouse(code);
        break;
      }
      case 'house-new':
        $('#house-join-box').hidden = true;
        $('#house-new-box').hidden = false;
        $('#house-new-name').focus();
        break;
      case 'house-join':
        $('#house-new-box').hidden = true;
        $('#house-join-box').hidden = false;
        $('#house-join-link').focus();
        break;
      case 'house-new-go': {
        el.disabled = true;
        createHouse($('#house-new-name').value).then((ok) => {
          el.disabled = false;
          if (ok) $('#dlg-house').close();
          else toast(t('err_create_pantry'));
        });
        break;
      }
      case 'house-join-go': {
        const code = codeFrom($('#house-join-link').value);
        if (!code) { toast(t('err_bad_link')); break; }
        $('#dlg-house').close();
        enterHouse(code);
        break;
      }
    }
  });

  // Riallineamento quando torni sull'app o torna la rete
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('online', () => refresh());
  window.addEventListener('hashchange', () => {
    const code = codeFrom(location.hash);
    if (code && code !== state.code) enterHouse(code);
  });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
}

// ---------------------------------------------------------------------
//  Avvio
// ---------------------------------------------------------------------
// Trasloco dal vecchio indirizzo (Netlify): la pagina di rinvio passa nel link
// l'elenco delle dispense e le preferenze salvate su quel telefono.
function importFromOldAddress() {
  const m = location.hash.match(/[#&]importa=([A-Za-z0-9_-]+)/);
  if (!m) return;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(escape(atob(b64)));
    const d = JSON.parse(json);
    if (Array.isArray(d.houses)) for (const h of d.houses) if (h && /^[a-z0-9]{16}$/.test(h.code)) rememberHouse(h.code, h.name);
    if (d.code && /^[a-z0-9]{16}$/.test(d.code)) save('dispensa.code', d.code);
    if (d.view) save('dispensa.view', d.view);
    if (d.prices === '1') save('dispensa.prices', '1');
  } catch { /* link rovinato: pazienza */ }
  history.replaceState(null, '', location.pathname + location.hash.replace(/&?importa=[A-Za-z0-9_-]+/, '').replace(/^#$/, ''));
}

function boot() {
  if (!configured) {
    document.body.innerHTML = `<div class="welcome"><div class="welcome-card">
      <h1>Quasi pronto</h1>
      <p class="lead">Apri <code>config.js</code> e incolla l'URL e la chiave del tuo progetto Supabase (vedi README).</p>
    </div></div>`;
    return;
  }
  applyI18n();
  const ls = $('#lang-select');
  ls.innerHTML = Object.entries(LANG_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  ls.value = LANG_CHOICE;
  ls.addEventListener('change', () => { setLang(ls.value); location.reload(); });
  bindEvents();
  pricesOn = load('dispensa.prices') === '1';
  document.body.classList.toggle('prices-on', pricesOn);
  $('#prices-on').checked = pricesOn;
  $('#prices-on').addEventListener('change', (ev) => {
    pricesOn = ev.target.checked;
    save('dispensa.prices', pricesOn ? '1' : null);
    document.body.classList.toggle('prices-on', pricesOn);
    renderData();
    if (pricesOn) autoPrices();
  });
  importFromOldAddress();
  const code = codeFrom(location.hash) || load('dispensa.code');
  if (code) enterHouse(code);
  else showWelcome();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();
