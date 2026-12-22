# Cloud Sync — beveiligde testpreview

- Bestaande accountdata en masterdata zijn verschillende administraties; deze test voegt ze niet samen.
- Alleen de geverifieerde eigenaar van het Supabase-loginproject krijgt toegang. Stel `GIO_SYNC_OWNER_ID` in op serverniveau (nooit NEXT_PUBLIC).
- `SUPABASE_URL` en een geldige service credential verwijzen naar de masterdatabase; de login gebruikt uitsluitend `NEXT_PUBLIC_SUPABASE_URL` en `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Preview deployments zijn altijd alleen-lezen. Productieschrijven vereist expliciet `GIO_SYNC_ALLOW_WRITES=true` na gecontroleerde live-migratie. Deze variabele is niet ingesteld voor de preview.
- De diagnose leest alleen aanwezigheidsinformatie. Geen writes bij GET. De schrijfroute gebruikt de exacte bekende revisietijd met een conditionele PATCH, of een eerste insert zonder upsert.
- Oude account-cloudknoppen sturen gebruikers naar dezelfde beveiligde masterroute. Geen rechtstreekse planner_data writes via die knoppen.
- Ophalen vereist bevestiging, schrijft eerst een lokale herstelkopie en loopt niet automatisch op de achtergrond. Automatisch schrijven wordt pas gewapend na een expliciete pull in de huidige sessie; conflictsituaties worden niet geforceerd.
- Tests: `node --test tests/check_cloud_sync_security.cjs`. De mocks gebruiken uitsluitend fictieve gegevens. Voer geen schrijftest op de echte database uit.
- Voor livegang: controleer app-login op mobiel en desktop met de eigenaar, vergelijk de twee bewaarde datasets op recordniveau, bepaal de canonieke bron, test echte synchronisatie op een afzonderlijke testdatabase, en bescherm/trek oude onveilige deployments in voordat productie wordt omgezet.
