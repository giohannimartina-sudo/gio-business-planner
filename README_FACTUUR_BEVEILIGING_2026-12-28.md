# Factuurbeveiliging — testversie 28 december 2026

- Historische projectfacturen zonder unieke ID of volledige regels zijn alleen-lezen. De factuurnummers en de opgeslagen totale/openstaande bedragen blijven zichtbaar. Ze worden niet stilzwijgend geconverteerd naar PRO-facturen. Een onvolledig record kan niet als nieuwe factuur worden geprint, gewijzigd, verwijderd of betaald via de PRO-acties.
- Definitieve facturen en facturen met gekoppelde betalingen hebben een alleen-lezen formulier met afdrukmogelijkheid. Een formulier dat ondertussen definitief werd, kan niet meer worden opgeslagen. Concepten zonder betalingen blijven bewerkbaar en verwijderbaar.
- De cloudroute controleert vóór de conditionele write of historische factuurrecords, definitieve factuurvelden, hun bestaande historie en geregistreerde gekoppelde betalingen behouden blijven. De browser toont een specifieke blokkademelding en behoudt lokale wijzigingen bij conflicten. Een nieuw bedrag op een historische factuur vereist een toekomstige expliciete correctie-/migratiefunctie; geen stilzwijgende overschrijving of verzonnen btw.
- Dit is een API-/appbeveiliging voor deze nieuwe code, geen volledige onveranderbare boekhoudadministratie. Andere oude routes/deployments moeten worden afgesloten, de definitieve factuursnapshot, factuurvalidatie, creditfacturen/tegenboekingen en servergebonden audit trail worden apart gebouwd. De staat van de liveadministratie is niet gewijzigd.

## Verificatie
- `node tests/check_invoice_protection.cjs` reproduceerde eerst dat het verwijderen van ID `undefined` twee historische testfacturen verwijderde; na de reparatie slaagt de test.
- `node tests/check_cloud_invoice_protection.cjs` reproduceerde dat de server een historische factuur kon accepteren als verwijderd; na de reparatie slaagt de test op een gesimuleerde Supabase-interface. Legitieme nieuwe uren, conceptverwijdering en bijschrijving van betalingen/historie blijven mogelijk.
- Alle negen `tests/*.cjs` geslaagd, inclusief integratie met fictieve data op SQLite en gesimuleerde Auth/PostgREST. Er is geen echte Supabase-schrijftest gedaan.
- Werkelijke PDF-afdruk en mobiel/desktop browsercontrole nog nodig; Chromium-launcher aanwezig maar browserbinary ontbreekt in deze lokale omgeving.
