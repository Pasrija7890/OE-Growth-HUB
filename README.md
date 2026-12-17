# Operating Engineers Growth Hub — Render par chalane ka tarika

Ye folder poori website hai: `public/index.html` (portal), `server.js` (server + login check), `render.yaml` (Render ko batata hai ki website aur database dono banane hain).

## 1. GitHub par daalein (5 minute)
1. https://github.com par login karein (account na ho to free banayein).
2. Upar **+** → **New repository** → naam: `oe-growth-hub` → **Private** chunein → **Create repository**.
3. Naye page par **"uploading an existing file"** link dabayein.
4. Is zip ko unzip karke andar ki **saari files aur `public` folder** drag karke daal dein
   (`package.json`, `server.js`, `render.yaml`, `README.md`, `public/index.html`).
5. Neeche **Commit changes** dabayein.

## 2. Render par chalayein (5–10 minute)
1. https://render.com par **GitHub se Sign in** karein.
2. **New +** → **Blueprint** → apni `oe-growth-hub` repository chunein → **Apply**.
3. Render khud do cheezein banayega: website (`oe-growth-hub`) aur database (`oe-growth-hub-db`). 3–5 minute lagte hain.
4. Ban jaane par website ka link milega, jaise `https://oe-growth-hub.onrender.com`. Yahi link sabko bhejna hai.

## 3. Pehli baar setup
1. Link kholkar **admin / admin123** se login karein.
2. **Employees and logins** page par **"Copy to shared database"** dabayein (sirf ek baar).
   Isse test papers, trainings aur sample employees aa jaate hain. Sample employees baad mein Remove kar sakte hain.
3. Usi page par **Built-in logins** card mein admin, trainer aur kaizenlead ke **password turant badlein**.
4. Ab asli employees onboard karein (ek-ek karke ya CSV se), supervisors aur leads ke login banayein.

## Zaroori baatein
- **Free plan sirf trial ke liye hai.** Free database **30 din baad expire** ho jaata hai. Asli use se pehle Render dashboard mein
  database ko **Basic** plan par upgrade karein (lagbhag $7/mahina), warna data chala jayega.
- Free website kuch der use na ho to so jaati hai; agli baar kholne mein ~1 minute lagta hai. **Starter** plan par ye nahi hota.
- Login server par check hota hai. Bina login koi data nahi dekh sakta (sirf login page ki team photos public hain).
- Employee data browser mein save nahi hota; logout karte hi page saaf ho jaata hai.
- Backup: admin → Employees and logins → **Download all data** → "Full backup (JSON)". Har hafte ek baar le lein.
- Apna domain (jaise growthhub.company.com) Render → Settings → Custom Domains se jod sakte hain.

## Bina database ke local chalana (test ke liye)
```
npm install
node server.js        # http://localhost:3000, data ./data.json mein
```
