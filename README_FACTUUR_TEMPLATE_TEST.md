# G MARTINA – factuursjabloon testbranch
Uitsluitend de factuuruitvoer is gewijzigd: één sjabloon voor Facturatie PRO (opgeslagen factuur en voorbeeld) en de bestaande projectfacturatie.
- Gecombineerde documenten: factuur, betalingsvoorwaarden als afzonderlijke pagina en indien nodig projectdetailbijlage.
- Logo afkomstig uit het aangeleverde voorbeeld. Bedrijfsprofiel levert echte KvK, BTW, adres en IBAN; bij ontbrekende gegevens blijft de uitvoer concept.
- Voorschotten op een individuele factuur worden uitsluitend afgetrokken wanneer factuurId overeenkomt; losse projectbetalingen worden niet zonder koppeling op een willekeurige factuur in mindering gebracht. Projectfacturatie gebruikt projectbetalingen en rekent alleen ritten binnen het gekozen project mee; ritten met doorberekenen=false worden niet opgenomen.
- Menu, globale thema's, cloudschrijflogica en database-schema niet gewijzigd.
- De aangeleverde voorwaarden blijven uitdrukkelijk concept (geen definitieve juridische beoordeling).
Test: node tests/check_factuur.cjs (geen externe dependencies). Rekensom: €2.200 excl., €462 BTW, €2.662 incl., €1.000 ontvangen, €1.662 openstaand.
Browser-PDF test in tests/check_factuur.py vereist Chromium, Playwright, PyMuPDF en een statische server van public op poort 8765. In het lokale uitvoerplatform is Chromium niet geïnstalleerd; echte afdruk/Android en Vercel-preview moeten nog worden gecontroleerd. Testbranch niet samenvoegen zonder die controle.

## 22-12-2026 — offerte overnemen
- Na het opslaan van een offerte maakt **Naar factuur** een nieuw, nog niet opgeslagen factuurconcept met dezelfde klant, project, omschrijving, factuurregels, aantallen, eenheden, tarieven en btw.
- In Facturatie PRO kan ook via het bestaande veld Offerte een opgeslagen offerte worden gekozen. Bestaande regels worden dan pas na bevestiging vervangen.
- Bij een eerder gekoppelde factuur wordt die geopend; een tweede factuur maken via deze omzetting is geblokkeerd.
- Een afgesproken offerte wordt als momentopname opgeslagen bij de factuur. Latere wijzigingen van de offerte veranderen de factuur niet. Niet gekozen opties zijn niet automatisch in rekening gebracht. Verborgen offerte-informatie wordt samengevat per btw-tarief; materiële specificaties worden niet dubbel belast.
- Print: A4 behoudt witruimte, laat lange tekst doorlopen, herhaalt de tabelkop en zet de betalingsvoorwaarden op een nieuwe pagina.
- Test: `node tests/check_offerte_factuur.cjs` en `node tests/check_factuur.cjs`. De daadwerkelijke browser/Android-PDF moet nog worden gecontroleerd; de lokale Chromium-binary ontbreekt.
