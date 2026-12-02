# Software Modeling and Design — herhalingsquiz

Een quiz om de leerstof van het vak *Software Modeling and Design* (Thomas More) in te oefenen:
requirements en use cases, prototyping, niet-functionele vereisten, datamodellering, UML-diagrammen,
klassendiagrammen, van UML naar Java, sequentie- en state diagrams, GRASP-patronen en projectfasering.
In totaal 254 vragen in 12 onderwerpen.

De quiz gebruikt **slimme herhaling** (spaced repetition): vragen die je fout had, komen snel terug,
vragen die je goed kent pas na steeds langere tijd. Je voortgang wordt in je eigen browser bewaard.

## Gebruiken

- Open `index.html` in een browser (dubbelklikken volstaat, er is geen server of installatie nodig).
- Kies de onderwerpen die je wil oefenen en klik op **Start herhaling**.
- Lees de vraag, denk na over het antwoord en klik op **Toon antwoord** (of druk op spatie).
- Geef aan hoe het ging: **Fout** (1), **Twijfel** (2) of **Goed** (3). De knoppen tonen wanneer de vraag terugkomt.
- **Alles oefenen** toont alle vragen van de gekozen onderwerpen, de zwakste eerst. Handig vlak voor een examen.

## Hoe de herhaling werkt

De quiz gebruikt het Leitner-systeem met zes dozen.

| Antwoord | Wat er gebeurt |
|----------|----------------|
| Fout     | Terug naar doos 1. De vraag komt in dezelfde sessie na drie andere vragen terug. Daarna moet je ze één keer goed hebben voor ze naar morgen gaat. |
| Twijfel  | De vraag blijft in dezelfde doos (minstens doos 1) en komt terug na de helft van het interval, minstens 10 minuten. |
| Goed     | Eén doos verder. |

| Doos      | 1     | 2      | 3      | 4       | 5       | 6       |
|-----------|-------|--------|--------|---------|---------|---------|
| Interval  | 1 dag | 3 dagen | 7 dagen | 14 dagen | 30 dagen | 60 dagen |

Vanaf doos 5 telt een vraag als *beheerst*. Per sessie komen eerst de vragen die aan de beurt zijn
(langst overtijd eerst), daarna maximaal het ingestelde aantal nieuwe vragen (standaard 20) in de volgorde van de cursus.

In de modus *Alles oefenen* telt een fout antwoord altijd mee. Een goed antwoord op een vraag die nog
niet aan de beurt was, verschuift het schema niet: anders zou vooruit oefenen de intervallen opblazen.

## Voortgang

- De voortgang staat in `localStorage` van de browser (sleutel `smd-quiz:voortgang:v1`), per browser en per toestel.
- Via **Instellingen en voortgang** kan je ze exporteren naar een JSON-bestand en op een ander toestel importeren, of alles wissen.
- Laat de browser geen opslag toe (bv. sommige privévensters), dan toont de quiz een waarschuwing en werkt hij zonder bewaren.

## Projectstructuur

```
index.html          pagina met de drie schermen: overzicht, vraag, einde sessie
css/style.css       opmaak (licht en donker thema)
js/questions.js     vragenbank: onderwerpen + vragen met vaste id
js/scheduler.js     herhalingslogica (Leitner), pure functies zonder DOM
js/storage.js       bewaren, laden, importeren en controleren van de voortgang
js/app.js           koppelt alles aan de pagina (knoppen, sneltoetsen, weergave)
Resources/          afbeeldingen die in de antwoorden gebruikt worden
```

`scheduler.js` en `storage.js` werken zowel in de browser als in Node (`require`), zodat ze los te testen zijn.

```
tests/              unit tests (Vitest)
e2e/                browsertests (Playwright)
vitest.config.mjs   testconfiguratie + minimale dekking
playwright.config.mjs
package.json        testscripts en vaste versies van de testtools
```

## Tests

De logica en de pagina worden automatisch getest. Nodig: Node.js 22.12 of hoger en Google Chrome.

```bash
npm install              # eenmalig: installeert Vitest en Playwright (geen browser-download, gebruikt je Chrome)
npm test                 # unit tests: scheduler, opslag en vragenbank (Vitest)
npm run test:coverage    # idem, met dekkingsrapport in coverage/ (faalt onder 90% lijnen)
npm run test:e2e         # browsertests: de echte pagina in Chrome (Playwright)
npm run test:all         # alles na elkaar
```

| Map / bestand | Wat wordt getest |
|---|---|
| `tests/scheduler.test.js` | dozen en intervallen, fout/twijfel/goed, oefenmodus, wachtrij, tellingen |
| `tests/storage.test.js` | bewaren, laden, importeren, controleren en werken zonder `localStorage` |
| `tests/questions.test.js` | vragenbank: unieke ids, bestaande onderwerpen, afbeeldingen bestaan, geen ingeslikte Java-generics |
| `e2e/quiz.spec.mjs` | volledige sessie in Chrome: fout antwoord komt terug, voortgang na herladen, onderwerpfilter, afbeeldingen, waarschuwing zonder opslag |

Pas je de logica of de vragen aan (zelf of met een AI-agent), draai dan `npm run test:all`. Pas pas iets in
`js/` aan als de tests daarna nog groen zijn; nieuwe logica krijgt een nieuwe test in `tests/`.

## Vragen toevoegen of aanpassen

Voeg in `js/questions.js` een object toe aan `questions`:

```js
{
  id: "q255",                // nieuw, uniek nummer; bestaande ids nooit hergebruiken
  topic: "data",             // id van een onderwerp uit `topics`
  question: "Wat is ...?",   // gewone tekst
  answer: "Uitleg ... <img src=\"Resources/voorbeeld.JPG\" alt=\"voorbeeld\">", // eenvoudige HTML mag
},
```

Draai daarna `npm test`: de test op de vragenbank controleert of de id uniek is, het onderwerp bestaat en elke afbeelding gevonden wordt.

De voortgang hangt aan de `id`. Pas je de tekst van een vraag aan, dan blijft de voortgang behouden;
geef je ze een andere id, dan begint ze opnieuw als nieuwe vraag.
