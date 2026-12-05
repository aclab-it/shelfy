# Shelfy · Dispensa & spesa

Lista della spesa e dispensa condivise, senza registrazione: si entra con un link d'invito.
Multilingua (it, en, fr, es, de) in base alla lingua del telefono.

## Dove gira

- **App**: GitHub Pages (questa repository, branch `main`, cartella principale). Ogni push pubblica la nuova versione, senza limiti di pubblicazioni.
- **Database**: Supabase, progetto "Dispensa e Spesa" (tabelle e funzioni in `supabase*.sql`).
- **Lettore prezzi Conad**: Edge Function Supabase `prezzi` (`supabase/functions/prezzi/index.ts`).

---

## Installazione da zero (storico)

Lista della spesa e dispensa condivise, senza registrazione. Si entra con un link d'invito.

## Cosa c'è nella cartella

| File | A cosa serve |
|---|---|
| `supabase.sql` | Crea il database: va incollato una volta su Supabase |
| `config.js` | L'unico file da modificare: URL e chiave di Supabase |
| `index.html`, `app.js`, `style.css` | L'app |
| `manifest.webmanifest`, `sw.js`, `icons/` | La rendono installabile sul telefono |

## 1. Crea il database su Supabase (5 min)

1. Vai su **supabase.com**, accedi (anche con GitHub) e crea un **New project**. Come regione scegli quella europea (Frankfurt). La password del database salvala, ma all'app non serve.
2. Quando il progetto è pronto apri **SQL Editor** → **New query**, incolla tutto il contenuto di `supabase.sql` e premi **Run**. Deve comparire "Success".
3. Apri **Project Settings → API** (oppure il pulsante **Connect** in alto) e copia:
   - **Project URL**, ad esempio `https://abcdxyz.supabase.co`
   - **anon public key**, oppure la **publishable key** che inizia con `sb_publishable_`
4. Controlla che in **Realtime → Settings** sia consentito l'accesso ai canali pubblici. Di solito è già attivo. Serve per vedere in diretta le modifiche fatte dall'altro telefono.

## 2. Inserisci le chiavi (1 min)

Apri `config.js` con un editor di testo e sostituisci i due `XXXX` con i valori copiati. Queste chiavi sono pubbliche per natura: la sicurezza sta nel database, dove senza il codice della casa non si legge niente.

## 3. Metti l'app online (3 min)

Il modo più semplice è **Netlify Drop**:

1. Vai su **app.netlify.com/drop**.
2. Trascina l'intera cartella `dispensa` nella pagina.
3. Dopo qualche secondo ottieni un indirizzo `https://qualcosa.netlify.app`. Registrati gratis per non farlo scadere e per rinominarlo, ad esempio `dispensa-rossi.netlify.app`.

Per aggiornare l'app in futuro basta trascinare di nuovo la cartella nella sezione **Deploys** del sito.

In alternativa vanno bene Cloudflare Pages, GitHub Pages o il tuo VPS: sono file statici. L'importante è che il sito sia in **https**, altrimenti l'app non si installa.

## 4. Usala sui telefoni

**Tu:** apri l'indirizzo, scrivi il nome della casa e tocca **Crea la dispensa**. Poi tocca **Invita** e manda il link a tua moglie su WhatsApp.

**Installare l'app:**
- **Android (Chrome):** menu ⋮ → **Installa app** (o **Aggiungi a schermata Home**).
- **iPhone (Safari):** tasto Condividi → **Aggiungi alla schermata Home**.

**Attenzione su iPhone:** l'app installata non vede quello che hai fatto in Safari. La prima volta che la apri dall'icona mostra la schermata di benvenuto. Incolla il link d'invito in **Hai ricevuto un link d'invito?** → **Entra**, e da lì in poi resta collegata.

## Come funziona

- **Lista:** scrivi e premi +. La categoria la indovina da sola (latte → Latticini e uova). Tocca il cerchio quando metti il prodotto nel carrello: sparisce dalla lista e l'app registra l'acquisto. Per 5 secondi puoi toccare **Annulla**.
- **Dispensa:** sono i prodotti che tenete in casa. Tocca lo stato per cambiarlo: **c'è → sta finendo → finito**. Quando un prodotto sta finendo o è finito va in lista da solo.
- **Forse vi serve:** dopo 2–3 acquisti dello stesso prodotto l'app capisce ogni quanto lo comprate. Quando è passato quasi tutto l'intervallo te lo propone in fondo alla lista.
- **Condivisione:** chi ha il link vede e modifica tutto, in tempo reale. Il pallino accanto al nome della casa è verde se è sincronizzato, giallo mentre salva e rosso se manca la rete.
- **Esci da questa casa:** scollega solo quel telefono. I dati restano e con il link si rientra.

## Cose da sapere

- **Il link è la chiave.** Chi lo ha entra, quindi non pubblicarlo. Se finisce in mani sbagliate, crea una nuova casa: il vecchio link non dà accesso a quella nuova.
- **Piano gratuito di Supabase:** il progetto va in pausa dopo 7 giorni senza alcun utilizzo. Se usate l'app non succede. Se succede, lo riattivi dalla dashboard con un clic.
- **Senza rete:** l'app si apre lo stesso, ma per vedere e salvare le modifiche serve la connessione.

## Prezzi e costo della spesa

1. Su Supabase apri **SQL Editor → New query**, incolla tutto `supabase-prezzi.sql` e premi **Run** (una volta sola; si può rilanciare senza danni).
2. Nell'app tocca il nome di un prodotto: per ogni supermercato puoi mettere il prezzo e, se vuoi, il link alla pagina del prodotto sullo shop online ("Cerca" apre una ricerca, "Apri" il link salvato).
3. Nella **Lista** compare **Quanto costa la lista**: il totale per supermercato, quanti prezzi mancano, quale conviene e quanto spenderesti prendendo ogni prodotto dove costa meno.
4. I supermercati si cambiano toccando il nome della casa in alto.

## Prossimi passi possibili

1. Scansione del codice a barre per aggiungere i prodotti, con il nome preso da Open Food Facts.
2. Lettura dello scontrino con foto, per segnare tutto come comprato in un colpo.
3. Stima del costo della lista nei supermercati con la spesa online.
