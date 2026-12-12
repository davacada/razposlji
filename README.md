# Razpošlji — bulk email & SMS

A desktop app for Windows and Mac. It sends a personalised email (from your work account) and/or SMS (from your own Android phone) to every contact in an Excel or CSV file.

## How it works

1. **Contacts**: open an `.xlsx`, `.xls`, `.ods` or `.csv` file. The first row holds the column names. The app finds the email and phone columns by itself, and you can change them. Untick anyone you want to leave out. `samples/kontakti-primer.xlsx` shows the layout.
2. **Message**: choose Email, SMS or both. Every column becomes a placeholder such as `{Ime}`, `{Priimek}` or `{Skupina}`, and you click a placeholder to insert it. The preview on the right shows the message as each contact will get it. The SMS counter warns when č, š or ž cut the limit to 70 characters per SMS.
3. **Review & send**: shows how many messages will go out and who gets skipped. Send a **test to yourself** first, then send to everyone. Each result is logged live, and you can save the report as a CSV that opens in Excel.

Phone numbers like `041 123 456` are converted to `+38641123456` automatically. The default country code can be changed in Settings.

## One-time setup

### Work email (Settings → Work email)
- Ask whoever runs the IKC mail for the **SMTP server**, **port** (usually 587) and your username.
- Microsoft 365 / Outlook and Gmail accounts with two-step sign-in need an **app password**, not your normal password.
- Click **Test connection**.

### Android phone (Settings → Android phone)
1. On the phone, install **SMS Gateway for Android** (free, open source): https://github.com/capcom6/android-sms-gateway/releases (or from Google Play).
2. Open it, switch on **Local server**, then tap **Online**.
3. Copy the shown **address** (e.g. `192.168.1.50:8080`), **username** and **password** into the app.
4. The phone and the computer must be on the same Wi-Fi. Keep the phone unlocked and charging during big sends.
5. Click **Test phone**.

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

## Good practice
- Send only to people who agreed to get messages from IKC (GDPR). Adding a line like *"Če ne želite več prejemati obvestil, odgovorite NE."* is a good idea.
- Keep the default pauses (3 s per email, 5 s per SMS). Your mail server and mobile operator may block you if you send too fast. Many mail servers also cap sends at a few hundred a day.

## Developer notes
- `lib/` holds the sending logic (no Electron), `renderer/` the UI, and `main.js` the window, dialogs and settings.
- `npm test` runs a full send against a fake mail server and a fake phone.
