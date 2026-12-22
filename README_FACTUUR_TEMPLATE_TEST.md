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

## 22-12-2026 — offertesjabloon
- Beide offertesystemen gebruiken hetzelfde G MARTINA-logo, A4-documentstijlen en vierkolommige tabel als de factuur. Offertenummer, datum, geldigheid, project, regels, totale prijs, voorwaarden en akkoordvelden blijven aanwezig.
- Gewone offerte: live voorbeeld in een geïsoleerd document, PDF/Print en HTML-download gebruiken dezelfde documentgenerator. HTML-download bevat het logo offline indien het logo kon worden opgehaald.
- Offerte PRO: opgeslagen en conceptoffertes gebruiken hetzelfde document; de late oude printoverride is verwijderd. Bestaande regels, btw, verborgen details, opties, materiaalspecificatie en foto behouden hun betekenis. Opties en losse specificaties worden niet dubbel belast.
- Tests: `node tests/check_offerte_layout.cjs`, `node tests/check_factuur.cjs`, `node tests/check_offerte_factuur.cjs` geslaagd. Browser-PDF-test `python tests/check_offerte_layout.py` voorbereid, nog niet uitvoerbaar omdat Chromium ontbreekt; controleer één A4 en lange offertes op de testversie vóór livegang.
- Geen wijziging in database, menu of cloudlogica. Publicatie uitsluitend op de afzonderlijke testbranch na bevestiging.

## Uitgebreide offerte en klantnotities
- Gouden scheiding tussen klantgegevens en opdrachtomschrijving op offerte en factuur. Het G MARTINA-logo is als hoge-kwaliteit WebP in de gedeelde documentgenerator ingebed en vereist geen aparte afbeeldingsaanvraag.
- Vink **Uitgebreide offerte** aan in Offertes of Offerte PRO. Tabbladen Werkzaamheden en Materialen hebben afzonderlijke beschrijvingen en bewerkbare regels (omschrijving, aantal, eenheid, tarief, btw, soort). De oorspronkelijke regels zijn de enige bron voor prijzen; geen dubbele facturatie. Vink uit om de compacte weergave te herstellen zonder regels kwijt te raken.
- De PDF heeft gescheiden werk- en materiaaltabellen met subtotale bedragen. De factuur behoudt de zichtbare specificaties wanneer de offerte wordt overgenomen. Bestaande zichtbaarheidsschakelaars blijven leidend.
- Opslaan van een uitgebreide offerte maakt automatisch één aan de gekozen klant gekoppelde Werkboek-notitie. Opnieuw opslaan hergebruikt de koppeling, houdt ongewijzigde automatisch gegenereerde tekst bij en laat handmatig bewerkte notities intact. Geen notitie bij voorbeeld/afdruk; notities komen nooit automatisch in klantdocumenten. Klanten → Notities en Klantenboek PRO tonen deze notities, inclusief een link terug naar de offerte.
- Geen gewijzigde Supabase-tabellen, cloudlogica of productiebranch. Alle vier Node-tests geslaagd; `node tests/check_offerte_uitgebreid.cjs` controleert de weergave, tabinteractie, werk-/materiaalberekening, privacy, daadwerkelijke gewone-offerte-opslag en eenmalige klantnotitiekoppeling. Visuele PDF-/browsercontrole blijft nodig: lokale Chromium-binary ontbreekt.

## Dropdown beschrijving
- In de compacte offerte-regels: Arbeid, Materiaal, KM-vergoeding en Anders (eigen omschrijving). De eenheid wordt als aanpasbaar voorstel ingesteld op uur, stuk of km. Tarief en btw worden niet automatisch gewijzigd. Uitgebreide tabbladen behouden vrije omschrijvingen. `node tests/check_offerte_dropdown.cjs` controleert de keuze, invoer, validatie en regelopslag. Alle vijf Node-tests geslaagd.
