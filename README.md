# Razpošlji — bulk email & SMS

A desktop app for Windows and Mac. It sends a personalised email (from your work account) and/or SMS (from your own Android phone) to every contact in an Excel or CSV file.

## How it works

1. **Contacts**: open an `.xlsx`, `.xls`, `.ods` or `.csv` file. The first row holds the column names. The app finds the email and phone columns by itself, and you can change them. Untick anyone you want to leave out. `samples/kontakti-primer.xlsx` shows the layout.
2. **Message**: choose Email, SMS or both. Every column becomes a placeholder such as `{Ime}`, `{Priimek}` or `{Skupina}`, and you click a placeholder to insert it. The preview on the right shows the message as each contact will get it. The SMS counter warns when č, š or ž cut the limit to 70 characters per SMS.
3. **Review & send**: shows how many messages will go out and who gets skipped. Send a **test to yourself** first, then send to everyone. Each result is logged live, and you can save the report as a CSV that opens in Excel.

Phone numbers like `041 123 456` are converted to `+38641123456` automatically. The default country code can be changed in Settings.

## One-time setup

### Work email (Settings → Work email)
**Microsoft 365 (recommended for IKC).** Microsoft turns off password-based sending (SMTP AUTH) for Microsoft 365 by default at the end of December 2026, so Razpošlji signs in with your Microsoft account instead and sends through Microsoft Graph.

One-time setup by the IT administrator (about 5 minutes):
1. Sign in to https://entra.microsoft.com and open **App registrations → New registration**.
2. Name: *Razpošlji*. Supported account types: *this organizational directory only*. Redirect URI: platform **Public client/native (mobile & desktop)**, address `http://localhost`.
3. Under **API permissions** add Microsoft Graph delegated permissions **Mail.Send** and **User.Read**, then **Grant admin consent**.
4. Copy the **Application (client) ID** and **Directory (tenant) ID** from Overview into Razpošlji (Settings → Work email → One-time setup).

After that, each person clicks **Sign in with Microsoft 365** and logs in with their own work account. Emails go out from that account and show up in its Sent folder. Microsoft allows about 30 emails a minute and 10,000 recipients a day per mailbox, and each email (with attachments) must be under 4 MB.

**Other mail server (SMTP)** is still available for non-Microsoft accounts.

### Android phone (Settings → Android phone)
1. On the phone, install **SMS Gateway for Android** (free, open source). It is **not in Google Play**: open https://github.com/capcom6/android-sms-gateway/releases on the phone, download the latest `.apk` file and install it (allow "install unknown apps" for your browser when Android asks).
2. Open it, switch on **Local server**, then tap **Online**.
3. Copy the shown **address** (e.g. `192.168.1.50:8080`), **username** and **password** into the app.
4. The phone and the computer must be on the same Wi-Fi. Keep the phone unlocked and charging during big sends.
5. Click **Test phone**.

**Phone not always on the same Wi-Fi?** Choose **Kjerkoli (prek interneta)** in Settings. In the phone app, switch on **Cloud server**, tap **Online** and confirm **Sign Up**, then copy the username and password from its Cloud server section into Razpošlji. Messages then go through the gateway's relay server (sms-gate.app), and the phone only needs some internet connection: any Wi-Fi or mobile data.

SMS are sent from your own SIM, so they cost whatever your mobile plan charges.

Passwords are stored encrypted with Windows' or macOS' own keychain.

## Running it

### Windows — ready-made
Unzip `Razpošlji-1.0.0-win.zip` anywhere and run `Razpošlji.exe`. Windows SmartScreen may warn because the app isn't signed: click **More info → Run anyway**.

### Mac (or Windows) — from this folder
Install Node.js LTS from https://nodejs.org, then in a terminal inside this folder:

```
npm install
npm start            # run the app
npm run dist:mac     # build Razpošlji.dmg into dist/ (on a Mac)
npm run dist:win     # build a Windows installer into dist/ (on Windows)
```

The first time you open the unsigned Mac app: right-click it → **Open** → **Open**.

### Download link (GitHub)
Every push to `main` builds a Windows installer and a Mac `.dmg` and publishes them at
`https://github.com/<owner>/<repo>/releases/latest`. That link always gives the newest version.

## Recipients outside the spreadsheet
On the Kontakti page, open **Dodatni prejemniki** and type or paste one person per line: name, email and/or phone, separated by commas (e.g. `Ana Novak, ana@primer.si, 041 123 456` or just `041 123 456`). They are added to the list (marked *ročno*), work with or without a spreadsheet, and are remembered for next time. Remove one with ✕.

## Email design by sections
Under the preview, **Oblikovanje** lets you design each part of the email separately: **Glava** (header), **Besedilo** (title and text), **Dogodki** (events), **Noga** (footer) and **Okoli** (around the email). Click a part in the preview to select it, or drop a picture straight onto it.

For each part:
- **Barva** (colour): pick a Kino colour or any colour of your own. The text in that part automatically turns light on dark colours and dark on light ones.
- **Slika** (picture): **Zapolni** (fill) with **Povečava** (zoom); drag on the preview to choose which part shows. **Vzorec** (pattern) repeats it. **Bledenje** (fade) keeps the text readable.
- **Dogodki** follows the text's look until you change it (*Enako kot besedilo*).
- **Glava** becomes one picture, with or without the IKC logo panel, so it looks the same in every email program.
- **Ponastavi ta del** (reset this part) returns it to the default.

The text is never changed. Pictures are cropped and faded in the app and sent embedded. Each part also gets a matching background colour, so programs that don't show background pictures (some Gmail apps, older Outlook for Windows) still look right; old Outlook gets VML code. The design is saved in layout.json.

## Upcoming events
On the Message page, **Upcoming events** loads the event list from https://www.knjiznica-sentjur.si/ikc/dogodki/ (automatically when the app starts if the list is more than 6 hours old, or with **Update**). Tick the events to include. By default, the next 30 days are ticked and cancelled events are left out. Each event appears in the email with its picture, date and time, venue, price and a link to its page. They go below your text, or wherever you write `{Dogodki}` on its own line.

If the website's layout changes and events stop loading, `lib/events.js` is the one file to adjust.

## Good practice
- Send only to people who agreed to get messages from IKC (GDPR). Adding a line like *"Če ne želite več prejemati obvestil, odgovorite NE."* is a good idea.
- Keep the default pauses (3 s per email, 5 s per SMS). Your mail server and mobile operator may block you if you send too fast. Many mail servers also cap sends at a few hundred a day.

## Developer notes
- `lib/` holds the sending logic (no Electron), `renderer/` the UI, and `main.js` the window, dialogs and settings.
- `npm test` runs a full send against a fake mail server and a fake phone.
