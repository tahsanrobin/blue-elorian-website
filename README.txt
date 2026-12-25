BLUE ELORIAN WEBSITE: KIBHABE LIVE KORBEN (Windows 11)

Apnar lagbe: Node.js (22 ba notun) ar ekta free Cloudflare account (https://dash.cloudflare.com/sign-up)

1. Ei zip-ta extract korun. Folder-er bhitor khali jaygay right click > "Open in Terminal" (PowerShell).

2. Ei command gula ekta ekta kore PowerShell-e likhun:

   npm install
   npx wrangler login          (browser khulbe, Allow chapun)
   npx wrangler deploy         (prothom bar account-er jonno ekta naam chaibe. Database nije banabe.)

   Sheshe ekta link dibe, jemon: https://blue-elorian.APNAR-NAAM.workers.dev

3. Ekta gopon setup key boshan:

   npx wrangler secret put SETUP_KEY

   Ekta lomba, kothin key likhe Enter din. Karo sathe share korben na.

4. Browser-e khulun:  https://blue-elorian.APNAR-NAAM.workers.dev/#panel
   Setup key, apnar naam ar password (kompokkhe 12 okkhor) diye Owner account banan. Eta ekbar-i kora jay.

5. Staff area > Settings-e boshan: server address, bKash/Nagad/Rocket number, Discord/Facebook/Instagram/YouTube link, email.
   Number faka rakhle oi payment method site-e dekhabe na.

DAM BA ITEM BODLANO
   public/catalog.js file Notepad-e khule dam ba lekha bodlan, save korun, tarpor abar:  npx wrangler deploy

NIJER PC-TE TEST
   .dev.vars name ekta file banan, bhitore likhun:  SETUP_KEY=test
   Tarpor:  npm run dev      ar browser-e khulun:  http://localhost:8787

ORDER KIBHABE CHOLE
   Player item bachbe > Send Money korbe > TrxID dibe.
   Owner ba Admin: Staff area > Orders. Age nijer bKash/Nagad/Rocket app-e taka ar TrxID miliye dekhun, tarpor "Payment is correct".
   Command copy kore server console-e chalan ba item din, tarpor "Mark as delivered".
   Rank command LuckPerms plugin-er jonno. Group-er naam frost, glacier, lunar, elorian hote hobe.

EKHONO NEI: auto payment verify, card payment, game-e auto delivery.
