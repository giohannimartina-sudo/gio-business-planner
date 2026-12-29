# Geïsoleerde echte browsertest (GIO) — testbranch
De GitHub Actions workflow `GIO isolated browser test` start uitsluitend voor de bestaande afzonderlijke testbranch. De job gebruikt een schone Chromium-browser, desktopviewport en gesimuleerde mobiele touchviewport. Er worden geen productieaccounts, tokens, privébonnen of echte klantrecords gebruikt. De testserver luistert uitsluitend op loopback; elke API-route is een lokale read-only 401-stub, en externe browserrequests worden geblokkeerd. Geen Vercel- of Supabase-authenticatie nodig.

De test draait het echte `public/planner.html`, de echte serviceworker en scripts uit de Git-versie, en de ongewijzigde iframe-loader uit `app/page.jsx`. De Next.js-shell wordt door een kleine lokale testserver vervangen; de eerder geverifieerde Vercel-build en exacte live bronbestanden zijn afzonderlijk bewijs. Het is geen volledige hosted end-to-end-/authenticatietest. De mobiele viewport is geen echte Android-telefoon.

## Wat wordt werkelijk beproefd?
- Desktop- en mobiele weergave; lokaal demo-login; fictief project en uren.
- Twee geldige synthetische bijlagen (PDF en PNG) van elk >50.000 data-URI-tekens via de echte PRO-formulieren. Een oude `pdf/pdfNaam`-boeking via de echte lokale save-route. Controle van oorspronkelijke bytes in actief geheugen, IndexedDB, compacte cache en daadwerkelijk gedownload JSON-bestand.
- Online herladen, sluiten/heropenen van Chromium met zijn testprofiel, offline herladen met de echte serviceworker, nieuwe offline materiaalboeking en offline export.
- Afzonderlijke negatieve test: een opgeslagen PRO-bon met naam en lege inhoud (`bonNaam/bon`) mag géén complete MASTER-export markeren. Als de bestaande code dit niet detecteert, rapporteert de test een fout; de productiecode is niet aangepast om die test groen te maken.
- Bewijs dat geen API-schrijfaanroep is gedaan; alle eventuele API-verzoeken eindigen uitsluitend in een lokale 401-stub.

De workflow voert eerst de bestaande elf Node-testbestanden uit en installeert Playwright 1.51.1 in een tijdelijke map van een expliciet vastgezette Ubuntu 24.04 CI-runner (de nieuwste Ubuntu 26.04 bleek niet ondersteund). Geen veranderingen in appdependencies of productieconfiguratie. Er worden geen testprofielen of downloads gepubliceerd. Testresultaten worden per stap gelogd en de job eindigt rood bij een fout. Een lokaal ontbrekende browserbinary is geen geslaagde browserproef.

De tweede CI-run installeerde Chromium succesvol, maar alle drie tests stopten bij het opstarten door een voortijdig geweigerde lokale save. De diagnoseversie registreert de call stack van de opslagwaarschuwing en JavaScript-fouten rechtstreeks. De echte appcode is niet gewijzigd om de fout te verbergen.
