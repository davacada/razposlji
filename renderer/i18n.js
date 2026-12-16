'use strict';
// English is written in the code; this file holds the Slovene for each English text.
// %{name} marks a value filled in at run time.

const SL = {
  // sidebar
  'Bulk email & SMS': 'Množična e-pošta in SMS',
  'Contacts': 'Kontakti',
  'Message': 'Sporočilo',
  'Review & send': 'Pregled in pošiljanje',
  'Settings': 'Nastavitve',
  'Email: not tested': 'E-pošta: ni preverjena',
  'Phone: not tested': 'Telefon: ni preverjen',
  'Email: connected': 'E-pošta: povezana',
  'Email: problem': 'E-pošta: težava',
  'Phone: connected': 'Telefon: povezan',
  'Phone: problem': 'Telefon: težava',

  // contacts
  'Open an Excel or CSV file. The first row must hold the column names (for example Ime, Priimek, E-pošta, Telefon).':
    'Odprite datoteko Excel ali CSV. V prvi vrstici morajo biti imena stolpcev (na primer Ime, Priimek, E-pošta, Telefon).',
  'Open Excel / CSV…': 'Odpri Excel / CSV …',
  'No file loaded': 'Ni naložene datoteke',
  'Email column': 'Stolpec z e-pošto',
  'Additional recipients': 'Dodatni prejemniki',
  extraSum: 'ljudje, ki niso v preglednici',
  extraHint: 'En prejemnik na vrstico: ime, e-pošta in/ali telefonska številka, ločeno z vejicami. Na primer <code>Ana Novak, ana@primer.si, 041 123 456</code> ali samo <code>041 123 456</code>. Ostanejo shranjeni za naslednjič; odstranite jih z ✕ na seznamu.',
  'Add to the list': 'Dodaj na seznam',
  'Added: %{n}': 'Dodano: %{n}',
  'Not added (no valid email or phone number), fix and add again: %{n}': 'Ni dodano (ni veljavnega e-naslova ali številke), popravite in dodajte znova: %{n}',
  'Added by hand': 'Dodano ročno',
  'added': 'ročno',
  'Phone column': 'Stolpec s telefonom',
  'Name column (for the report)': 'Stolpec z imenom (za poročilo)',
  '— none —': '— brez —',
  '%{file} — %{n} rows': '%{file} — vrstic: %{n}',
  '%{sel} of %{all} selected': 'izbranih: %{sel} od %{all}',
  'Valid emails: %{n}': 'Veljavni e-naslovi: %{n}',
  'Missing/invalid email: %{n}': 'Brez/neveljaven e-naslov: %{n}',
  'Valid phone numbers: %{n}': 'Veljavne številke: %{n}',
  'Missing/invalid phone: %{n}': 'Brez/neveljavna številka: %{n}',
  'Could not read that file:\n%{err}': 'Datoteke ni bilo mogoče prebrati:\n%{err}',
  emptyContacts: 'Ni še kontaktov. Vsak stolpec v datoteki postane polje, ki ga lahko uporabite v sporočilu, na primer <code>{Ime}</code>.',

  // message
  'Click a placeholder to insert it. Each contact gets their own values filled in.':
    'Kliknite polje, da ga vstavite. Vsak kontakt dobi svoje podatke.',
  'Email': 'E-pošta',
  'Load contacts to see placeholders.': 'Naložite kontakte, da se prikažejo polja.',
  'Subject': 'Zadeva',
  'Text': 'Besedilo',
  'Attach files…': 'Priloži datoteke …',
  'Remove': 'Odstrani',
  'Preview': 'Predogled',
  'To': 'Za',
  '(no subject)': '(brez zadeve)',
  'Your email text will appear here.': 'Tukaj se bo prikazalo besedilo e-pošte.',
  '%{len} characters · %{seg} SMS per person · %{enc}': 'znakov: %{len} · SMS na osebo: %{seg} · %{enc}',
  ' — letters like č, š, ž switch the SMS to Unicode, which allows only 70 characters per SMS.':
    ' — črke č, š, ž preklopijo SMS v Unicode, kjer gre v en SMS le 70 znakov.',
  'Up to 160 characters fit in one SMS (70 if the text contains č, š, ž or emoji).':
    'V en SMS gre do 160 znakov (70, če besedilo vsebuje č, š, ž ali emoji).',
  'No column named %{list} in your contacts. These will be sent as written.':
    'Med kontakti ni stolpca %{list}. Poslano bo dobesedno, tako kot je napisano.',

  // send
  'Send a test to yourself first, then send to everyone.': 'Najprej pošljite preizkus sebi, nato vsem.',
  'Test to myself': 'Preizkus meni',
  'Send test': 'Pošlji preizkus',
  'Send test: %{what}': 'Pošlji preizkus: %{what}',
  'Email is not set up yet, so the test sends SMS only.': 'E-pošta še ni nastavljena, zato preizkus pošlje samo SMS.',
  'You are not signed in to Microsoft 365 yet, so the test sends SMS only.': 'Z Microsoft 365 še niste prijavljeni, zato preizkus pošlje samo SMS.',
  'The email has no subject or text yet.': 'E-pošta še nima zadeve ali besedila.',
  'Enter your own email under “My email” to test the email.': 'Za preizkus e-pošte vpišite svoj naslov pod »Moja e-pošta«.',
  'The SMS has no text yet.': 'SMS še nima besedila.',
  'Enter your own number under “My phone” to test the SMS.': 'Za preizkus SMS vpišite svojo številko pod »Moj telefon«.',
  'My email': 'Moja e-pošta',
  'My phone': 'Moj telefon',
  'Send test (uses contact 1)': 'Pošlji preizkus (s podatki 1. kontakta)',
  'Send': 'Pošlji',
  'Stop': 'Ustavi',
  'Save report…': 'Shrani poročilo …',
  'Row': 'Vrstica', 'Name': 'Ime', 'Channel': 'Kanal', 'Status': 'Stanje', 'Detail': 'Podrobnosti',
  'contacts selected': 'izbranih kontaktov',
  'emails to send': 'e-sporočil za pošiljanje',
  'SMS to send': 'SMS-ov za pošiljanje',
  ' (%{n} parts each)': ' (vsak iz %{n} delov)',
  'estimated time with pauses': 'predviden čas s premori',
  'No contacts selected. Open a contact list on the Contacts page.': 'Ni izbranih kontaktov. Seznam odprite na strani Kontakti.',
  'Choose Email, SMS or both on the Message page.': 'Na strani Sporočilo izberite e-pošto, SMS ali oboje.',
  'Pick which column holds the email addresses (Contacts page).': 'Izberite stolpec z e-naslovi (stran Kontakti).',
  'The email has no subject.': 'E-pošta nima zadeve.',
  'The email has no text.': 'E-pošta nima besedila.',
  'Email server is not set up yet (Settings).': 'Poštni strežnik še ni nastavljen (Nastavitve).',
  'Pick which column holds the phone numbers (Contacts page).': 'Izberite stolpec s telefonskimi številkami (stran Kontakti).',
  'The SMS has no text.': 'SMS nima besedila.',
  'Phone is not set up yet (Settings).': 'Telefon še ni nastavljen (Nastavitve).',
  'Placeholder %{list} has no matching column and will be sent as written.': 'Polje %{list} nima ustreznega stolpca in bo poslano dobesedno.',
  'Contacts without a valid email (skipped for email): %{n}': 'Kontakti brez veljavnega e-naslova (e-pošta bo preskočena): %{n}',
  'Contacts without a valid phone number (skipped for SMS): %{n}': 'Kontakti brez veljavne številke (SMS bo preskočen): %{n}',
  'Attachments total %{mb} MB. Many mail servers reject emails over 10–25 MB.': 'Priloge skupaj merijo %{mb} MB. Številni strežniki zavrnejo e-pošto nad 10–25 MB.',
  'Enter your own email address for the test.': 'Za preizkus vpišite svoj e-naslov.',
  'Enter your own phone number for the test.': 'Za preizkus vpišite svojo telefonsko številko.',
  'Send %{what}?': 'Pošljem %{what}?',
  'You already sent to this list in this session — everyone will get it a second time. ':
    'Temu seznamu ste že poslali — vsi bodo sporočilo dobili še enkrat. ',
  'This sends to %{n} contacts and takes about %{time}. Keep the app open (and the phone on Wi-Fi) until it finishes. You can stop at any time.':
    'Pošiljanje na izbrane kontakte (%{n}) traja približno %{time}. Program naj bo odprt (telefon pa na Wi-Fi), dokler ne konča. Ustavite ga lahko kadar koli.',
  'Cancel': 'Prekliči',
  'Send now': 'Pošlji zdaj',
  'Sending test…': 'Pošiljam preizkus …',
  'Starting…': 'Začenjam …',
  'Stopped. ': 'Ustavljeno. ',
  'Test done. ': 'Preizkus končan. ',
  'Done. ': 'Končano. ',
  '%{sent} sent, %{failed} failed, %{skipped} skipped': 'poslano: %{sent}, napake: %{failed}, preskočeno: %{skipped}',
  ' — check your inbox and phone.': ' — preverite e-pošto in telefon.',
  'Stopping after the current message…': 'Ustavljam po trenutnem sporočilu …',
  ' · report saved': ' · poročilo shranjeno',
  sent: 'poslano', failed: 'napaka', skipped: 'preskočeno', test: 'preizkus',
  'no address': 'ni naslova', 'invalid address': 'neveljaven naslov',
  'no number': 'ni številke', 'invalid number': 'neveljavna številka',
  'queued on phone, id %{id}': 'v vrsti na telefonu, id %{id}',


  // events
  'Upcoming events': 'Prihajajoči dogodki',
  '↻ Update': '↻ Posodobi',
  'Select:': 'Izberi:',
  'next 30 days': 'naslednjih 30 dni',
  'all': 'vse',
  'none': 'nobenega',
  evHint: 'Izbrani dogodki se dodajo pod vaše besedilo. Če jih želite drugje, napišite <code>{Dogodki}</code> v svojo vrstico.',
  'Loading events from the IKC website…': 'Nalagam dogodke s spletne strani IKC …',
  'Could not load events: %{err}. Check the internet connection and try again.': 'Dogodkov ni bilo mogoče naložiti: %{err}. Preverite internetno povezavo in poskusite znova.',
  'Updated %{when} · %{n} upcoming events · %{sel} selected': 'Posodobljeno %{when} · prihajajočih dogodkov: %{n} · izbranih: %{sel}',
  'Not loaded yet. Click Update.': 'Še ni naloženo. Kliknite Posodobi.',
  'CANCELLED': 'ODPOVEDANO',
  'Events heading': 'Naslov razdelka z dogodki',
  'Event link text': 'Besedilo povezave pri dogodku',
  // microsoft
  'Work email': 'Službena e-pošta',
  'Microsoft 365 sign-in': 'Prijava z Microsoft 365',
  'Other mail server (SMTP)': 'Drug poštni strežnik (SMTP)',
  'Sign in with Microsoft 365': 'Prijava z Microsoft 365',
  'Sign in with another account': 'Prijava z drugim računom',
  'Check': 'Preveri',
  'Sign out': 'Odjava',
  'Signed in as': 'Prijavljeni kot',
  'Not signed in. Click “Sign in with Microsoft 365” and log in with your work account.': 'Niste prijavljeni. Kliknite »Prijava z Microsoft 365« in se prijavite s službenim računom.',
  'One-time setup by the IT administrator': 'Enkratna nastavitev (skrbnik IT)',
  'Application (client) ID': 'ID aplikacije (Application / client ID)',
  'Directory (tenant) ID': 'ID imenika (Directory / tenant ID)',
  ms1: 'Kot skrbnik se prijavite na <b>entra.microsoft.com</b> in odprite <b>App registrations → New registration</b>.',
  ms2: 'Ime: <i>Razpošlji</i>. Supported account types: <i>this organizational directory only</i>. Redirect URI: platforma <b>Public client/native (mobile &amp; desktop)</b>, naslov <code>http://localhost</code>.',
  ms3: 'Pod <b>API permissions</b> dodajte dovoljenji Microsoft Graph (delegated) <b>Mail.Send</b> in <b>User.Read</b> ter kliknite <b>Grant admin consent</b>.',
  ms4: 'Na strani Overview kopirajte <b>Application (client) ID</b> in <b>Directory (tenant) ID</b> v polji zgoraj. Sodelavci nato samo kliknejo »Prijava«.',
  'Enter the Application (client) ID first (ask your IT administrator).': 'Najprej vpišite ID aplikacije (vpraša se skrbnika IT).',
  'Sign-in timed out. Try again.': 'Prijava je potekla. Poskusite znova.',
  'Sign-in was cancelled.': 'Prijava je bila preklicana.',
  'Microsoft says: %{err}': 'Microsoft sporoča: %{err}',
  'Finish signing in in the browser window that just opened…': 'Prijavo dokončajte v oknu brskalnika, ki se je pravkar odprlo …',
  '✓ Signed in. Emails will be sent from %{email}.': '✓ Prijavljeni. E-pošta bo poslana z naslova %{email}.',
  'Sign in with Microsoft 365 first (Settings).': 'Najprej se prijavite z Microsoft 365 (Nastavitve).',

  // layout editor
  'Phone': 'Telefon',
  'Computer': 'Računalnik',
  'Design': 'Oblikovanje',
  secHint: 'Kliknite del e-pošte ali nanj spustite sliko.',
  'Header': 'Glava', 'Text': 'Besedilo', 'Events': 'Dogodki', 'Footer': 'Noga', 'Around': 'Okoli',
  'Same as the text': 'Enako kot besedilo',
  'IKC logo in the header': 'Logotip IKC v glavi',
  'Light panel behind the logo': 'Svetla podlaga za logotip',
  'Colour': 'Barva',
  'Custom colour': 'Barva po meri',
  'Picture': 'Slika',
  'Remove picture': 'Odstrani sliko',
  'Reset this part': 'Ponastavi ta del',
  'Background': 'Ozadje',
  'Behind the text': 'Pod besedilom',
  'Around the email': 'Okoli e-pošte',
  bgHint: 'Sliko povlecite na predogled: spustite jo na e-pošto za ozadje pod besedilom ali na rob za ozadje okoli e-pošte. Vaše besedilo ostane popolnoma enako.',
  'Choose a picture…': 'Izberi sliko …',
  'Fill': 'Zapolni',
  'Pattern': 'Vzorec',
  'Zoom': 'Povečava',
  'Pattern size': 'Velikost vzorca',
  'Fade (for readable text)': 'Bledenje (za berljivo besedilo)',
  bgMoveHint: 'Za premik povlecite po predogledu · za povečavo ščip ali Ctrl + kolesce',
  'Remove': 'Odstrani',
  dropHint: 'Slike povlecite sem (iz mape ali iz prilog) in jih spustite med dele e-pošte. Kliknite sliko, da ji spremenite velikost, poravnavo ali jo odstranite. Vaše besedilo ostane nespremenjeno.',
  'Pictures in the email: %{n} (%{mb} MB). Microsoft 365 accepts up to 4 MB per email.': 'Slike v e-pošti: %{n} (%{mb} MB). Microsoft 365 sprejme največ 4 MB na e-pošto.',
  'That file is not a picture.': 'Ta datoteka ni slika.',

  // updates
  'Updates': 'Posodobitve',
  '↻ Check for updates': '↻ Preveri posodobitve',
  'Download and install': 'Prenesi in namesti',
  'Version %{v}': 'Različica %{v}',
  'Checking…': 'Preverjam …',
  'You have the latest version.': 'Imate najnovejšo različico.',
  'New version %{v} is available.': 'Na voljo je nova različica %{v}.',
  'Could not check for updates: %{err}': 'Posodobitev ni bilo mogoče preveriti: %{err}',
  'Downloading… %{pct}': 'Prenašam … %{pct}',
  'Download finished.': 'Prenos končan.',
  'The installer is starting. Razpošlji will close; follow the installer, then open Razpošlji again.': 'Namestitev se zaganja. Razpošlji se bo zaprl; sledite namestitvi in ga nato znova odprite.',
  'The new version has opened. Quit Razpošlji, drag the new Razpošlji onto Applications and choose Replace, then open it again.': 'Nova različica se je odprla. Zaprite Razpošlji, novo povlecite v mapo Applications (Programi), izberite Zamenjaj in jo znova odprite.',
  'The download was saved; open it to install.': 'Prenos je shranjen; odprite ga za namestitev.',
  'Installing the update. Razpošlji closes and opens again by itself in a few seconds.': 'Nameščam posodobitev. Razpošlji se bo zaprl in čez nekaj sekund sam znova odprl.',
  'Razpošlji is running from Downloads or a disk image, so it can’t update itself. In the Finder window that opened, drag the new Razpošlji into Applications (choose Replace), then always open it from Applications.': 'Razpošlji teče iz mape Prenosi ali z diskovne slike, zato se ne more posodobiti sam. V oknu Finderja, ki se je odprlo, novi Razpošlji povlecite v mapo Applications (Programi) in izberite Zamenjaj. Odslej ga vedno odpirajte iz mape Applications.',
  'Razpošlji can’t replace itself here (no permission). In the Finder window that opened, drag the new Razpošlji into Applications and choose Replace.': 'Razpošlji se tukaj ne more zamenjati sam (ni dovoljenja). V oknu Finderja, ki se je odprlo, novi Razpošlji povlecite v mapo Applications (Programi) in izberite Zamenjaj.',
  'Download failed: %{err}': 'Prenos ni uspel: %{err}',
  'Open the download page': 'Odpri stran za prenos',
  'Your settings, contacts and sign-in are kept when you update.': 'Nastavitve, kontakti in prijava ostanejo ob posodobitvi ohranjeni.',

  // settings
  'Passwords are stored encrypted with your system keychain.': 'Gesla so shranjena šifrirano v sistemski shrambi gesel.',
  'Note: this system has no keychain available, so passwords are stored in plain text in the app settings file.':
    'Opomba: ta sistem nima shrambe gesel, zato so gesla shranjena nešifrirano v nastavitvah programa.',
  'Work email (SMTP)': 'Službena e-pošta (SMTP)',
  'Preset': 'Prednastavitev',
  'Custom / my work mail server': 'Po meri / moj službeni strežnik',
  'Server (host)': 'Strežnik (host)',
  'Port': 'Vrata (port)',
  'Username': 'Uporabniško ime',
  'Password': 'Geslo',
  'Sender name': 'Ime pošiljatelja',
  'Sender address': 'Naslov pošiljatelja',
  'Reply-to (optional)': 'Odgovor na (neobvezno)',
  'Allow self-signed certificate': 'Dovoli samopodpisano potrdilo',
  'Test connection': 'Preveri povezavo',
  'usually your email address': 'običajno vaš e-naslov',
  'password or app password': 'geslo ali geslo za aplikacijo',
  smtpHint: 'Strežnik SMTP in vrata vam pove skrbnik službene e-pošte IKC. Računi Microsoft 365 in Gmail z dvostopenjsko prijavo tukaj potrebujejo <i>geslo za aplikacijo</i>, ne običajnega gesla.',
  'Android phone (SMS)': 'Telefon Android (SMS)',
  step1: 'Na telefon namestite <b>SMS Gateway for Android</b> (brezplačno, odprtokodno). Ni v trgovini Google Play: na telefonu odprite <b>github.com/capcom6/android-sms-gateway/releases</b>, prenesite datoteko <b>.apk</b> in jo namestite (dovolite »nameščanje neznanih aplikacij«).',
  step2: 'Odprite aplikacijo, vklopite <b>Local server</b> in tapnite <b>Online</b>.',
  step3: 'Naslov, uporabniško ime in geslo, ki jih prikaže, prepišite v spodnja polja.',
  step4: 'Telefon in ta računalnik morata biti na istem omrežju Wi-Fi.',
  'Phone address': 'Naslov telefona',
  'Same Wi-Fi (local)': 'Isti Wi-Fi (lokalno)',
  'Anywhere (internet)': 'Kjerkoli (prek interneta)',
  'Messages go through the gateway’s relay server (sms-gate.app), so the phone can be on any network.': 'Sporočila gredo prek posredniškega strežnika aplikacije (sms-gate.app), zato je telefon lahko v katerem koli omrežju.',
  'Messages go straight from this computer to the phone. Nothing passes through other servers.': 'Sporočila gredo neposredno z računalnika na telefon, brez drugih strežnikov.',
  cstep2: 'Odprite aplikacijo, vklopite <b>Cloud server</b>, tapnite <b>Online</b> in potrdite <b>Sign Up</b> (e-pošta ali telefonska številka ni potrebna).',
  cstep3: 'Uporabniško ime in geslo iz razdelka <b>Cloud server</b> v aplikaciji prepišite v spodnji polji.',
  cstep4: 'Telefon potrebuje le internetno povezavo: kateri koli Wi-Fi ali mobilne podatke.',
  'Enter the username and password first.': 'Najprej vpišite uporabniško ime in geslo.',
  '✓ Connected. Phones on this account: %{n}': '✓ Povezano. Telefonov na tem računu: %{n}',
  'The account works, but no phone is connected. Open the app on the phone and tap Online.': 'Račun deluje, vendar ni povezan noben telefon. Na telefonu odprite aplikacijo in tapnite Online.',
  'Default country code': 'Privzeta klicna koda države',
  'Test phone': 'Preveri telefon',
  'How the email looks': 'Videz e-pošte',
  'Designed email with IKC header and footer (otherwise plain text)': 'Oblikovana e-pošta z glavo in nogo IKC (sicer navadno besedilo)',
  'Show attached pictures (e.g. the poster) inside the email': 'Priložene slike (npr. plakat) prikaži v e-pošti',
  'Footer (you can use placeholders like {Ime})': 'Noga (uporabite lahko polja, npr. {Ime})',
  'Unsubscribe line': 'Vrstica za odjavo',
  'Default button text': 'Privzeto besedilo gumba',
  lookHint: 'Odstavek, ki je samo povezava, postane gumb. Napišite <code>Kupi vstopnice | https://…</code>, da sami izberete besedilo gumba.',
  'Email preview': 'Predogled e-pošte',
  'Pacing': 'Hitrost pošiljanja',
  'Pausing between messages keeps your mail server and mobile operator from flagging you as spam.':
    'Premori med sporočili preprečijo, da bi vas poštni strežnik ali mobilni operater označil kot pošiljatelja neželene pošte.',
  'Seconds between emails': 'Sekund med e-sporočili',
  'Seconds between SMS': 'Sekund med SMS-i',
  'Save settings': 'Shrani nastavitve',
  'Saved': 'Shranjeno',
  'Enter the server first.': 'Najprej vpišite strežnik.',
  'Connecting…': 'Povezujem …',
  '✓ Connected and signed in': '✓ Povezano in prijavljeno',
  'Enter the phone address first.': 'Najprej vpišite naslov telefona.',
  'Contacting phone…': 'Kličem telefon …',
  '✓ Phone is ready': '✓ Telefon je pripravljen',
  'Phone answered but the username/password is wrong.': 'Telefon se je odzval, vendar sta uporabniško ime ali geslo napačna.',
  'Phone answered with HTTP %{status}': 'Telefon je odgovoril s HTTP %{status}',
  'Could not reach the phone. Is it on the same Wi-Fi and is "Local server" switched on? (%{info})':
    'Telefona ni mogoče doseči. Je na istem Wi-Fi in je »Local server« vklopljen? (%{info})',
  'Email server says: %{err}': 'Poštni strežnik sporoča: %{err}',
};

// Slovene has four plural forms: 1 / 2 / 3–4 / 5+.
const PLURALS = {
  email: { en: ['email', 'emails'], sl: ['e-sporočilo', 'e-sporočili', 'e-sporočila', 'e-sporočil'] },
};

const I18N = {
  lang: 'sl',
  t(en, vars) {
    let s = this.lang === 'sl' && SL[en] != null ? SL[en] : en;
    if (vars) s = s.replace(/%\{(\w+)\}/g, (w, k) => (k in vars ? vars[k] : w));
    return s;
  },
  plural(n, word) {
    const f = PLURALS[word][this.lang];
    if (this.lang === 'en') return `${n} ${n === 1 ? f[0] : f[1]}`;
    const m = n % 100;
    return `${n} ${m === 1 ? f[0] : m === 2 ? f[1] : m === 3 || m === 4 ? f[2] : f[3]}`;
  },
  // Translate the static page: text nodes whose English text is in the dictionary,
  // placeholders/titles, and elements marked data-th="key" (HTML content).
  apply(root = document.body) {
    document.documentElement.lang = this.lang;
    const skip = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'svg']);
    const walk = (node) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) {
          if (n.__en === undefined) {
            const key = n.nodeValue.trim();
            if (!key || !(key in SL)) continue;
            n.__en = key; n.__ws = n.nodeValue.match(/^\s*/)[0]; n.__we = n.nodeValue.match(/\s*$/)[0];
          }
          n.nodeValue = n.__ws + this.t(n.__en) + n.__we;
        } else if (n.nodeType === 1 && !skip.has(n.nodeName) && !n.hasAttribute('data-dynamic')) {
          if (n.dataset.th) {
            if (n.__enHtml === undefined) n.__enHtml = n.innerHTML;
            n.innerHTML = this.lang === 'sl' ? SL[n.dataset.th] : n.__enHtml;
            continue;
          }
          for (const a of ['placeholder', 'title']) {
            const v = n.getAttribute(a);
            if (!v) continue;
            if (n['__en_' + a] === undefined) { if (!(v in SL)) continue; n['__en_' + a] = v; }
            n.setAttribute(a, this.t(n['__en_' + a]));
          }
          walk(n);
        }
      }
    };
    walk(root);
  },
};
window.I18N = I18N;
window.t = (en, vars) => I18N.t(en, vars);
