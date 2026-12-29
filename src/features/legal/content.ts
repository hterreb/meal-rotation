// Legal texts. Inline links use [label](url). Facts are checked against worker/*.ts and the product spec.
import type { Language } from '../../i18n'
import { IMPRINT_URL } from '../../config/legal'

export interface Section { h: string; p?: string[]; ul?: string[] }
export interface Doc { title: string; sections: Section[] }

const CF_AI = 'https://developers.cloudflare.com/workers-ai/platform/data-usage/'
const CF_TS = 'https://www.cloudflare.com/turnstile-privacy-policy/'
const CF_PP = 'https://www.cloudflare.com/privacypolicy/'
const BRING = 'https://getbring.com/en/legal/privacy.html'
const DPF = 'https://www.dataprivacyframework.gov/'

/** `address` is the controller block built from src/config/legal.ts. */
export function privacyDoc(lang: Language, address: string): Doc {
  return lang === 'de' ? {
    title: 'Datenschutzerklärung',
    sections: [
      { h: 'Verantwortlicher', p: [address, 'Meal Chaser ist ein kostenloses privates Angebot ohne Konto und ohne Login.'] },
      { h: 'Was auf Ihrem Gerät bleibt', p: ['Rezepte, Wochenplan, Vorrat und Einkaufslisten speichert die App nur in der IndexedDB Ihres Browsers. Der Betreiber kann sie nicht sehen. Sie verlassen Ihr Gerät nur in den Fällen, die unten beschrieben sind: beim Speichern und Importieren von Rezepten, beim Vorrats-Scan und beim Export zu Bring!. Löschen Sie die Website-Daten im Browser, sind sie weg. Speichern Sie in den Einstellungen eine Sicherung, entsteht eine Datei mit diesen Daten, die bei Ihnen bleibt und nicht an uns gesendet wird. Zusätzlich speichert die App Einstellungen und einen Merker, dass Sie den Foto-Hinweis gesehen haben (lokal, technisch erforderlich, § 25 Abs. 2 Nr. 2 TDDDG). Es gibt keine Tracking-Cookies und keine Analyse- oder Werbedienste.'] },
      { h: 'Hosting und Serverdaten (Cloudflare)', p: [
        'Die App und ihr Server laufen auf Cloudflare (Cloudflare, Inc., USA; Cloudflare Workers). Beim Aufruf verarbeitet Cloudflare Ihre IP-Adresse und Anfragedaten (z. B. Zeitpunkt, Adresse, Browserkennung), um die Seite auszuliefern und vor Missbrauch zu schützen. Pro IP-Adresse gilt eine Begrenzung der Anfragen je Minute. Die Verarbeitung kann auch in den USA stattfinden. Cloudflare ist unter dem [EU-US Data Privacy Framework](' + DPF + ') zertifiziert. Details: [Datenschutzerklärung von Cloudflare](' + CF_PP + ').',
        'Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (sicherer, stabiler Betrieb).',
      ] },
      { h: 'Bot-Prüfung (Cloudflare Turnstile)', p: [
        'Vor jeder KI-Anfrage, jedem Rezept-Import und jedem Export zu Bring! nutzt die App Cloudflare Turnstile von challenges.cloudflare.com. Turnstile verarbeitet dabei u. a. IP-Adresse, TLS-Fingerabdruck, User-Agent sowie Website-Schlüssel und Herkunft, um Bots zu erkennen. Der Server prüft das Ergebnis bei Cloudflare und übermittelt dazu auch Ihre IP-Adresse. Solange Sie keine dieser Funktionen nutzen, wird Turnstile nicht geladen. Auch das Speichern eines Rezepts kann eine KI-Anfrage auslösen (siehe „KI-Funktionen“). Siehe [Turnstile-Zusatz von Cloudflare](' + CF_TS + ').',
        'Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (Schutz vor Missbrauch und Überlastung des kostenlosen Dienstes).',
      ] },
      { h: 'KI-Funktionen (Cloudflare Workers AI)', p: [
        'In den folgenden Fällen sendet die App Daten an den Server, der sie an Cloudflare Workers AI weitergibt (Modell: Mistral Small 3.1 24B):',
      ], ul: [
        'Rezept-Import: der Text der Rezeptseite oder Ihre Rezeptfotos.',
        'Speichern eines Rezepts: Zuerst ordnet die App die Zutaten auf Ihrem Gerät zu. Erkennt sie eine Zutat nicht, sendet sie deren Namen. Hat ein selbst eingegebenes Rezept keine Schlagwörter (Tags), sendet sie auch den Titel und alle Zutatenzeilen, um Schlagwörter zu vergeben. Die Zubereitungsschritte sendet sie dabei nicht. Die App weist Sie vor dem ersten Speichern darauf hin. In den Einstellungen können Sie diese KI-Hilfe jederzeit abschalten.',
        '„Zutaten neu zuordnen“: Tippen Sie darauf, sendet die App die Namen der Zutaten, die noch nicht zugeordnet sind.',
        'Vorrats-Scan: Ihre Fotos von Regal, Schrank oder Kühlschrank.',
      ] },
      { h: 'Fotos und Inhalte bei der KI', p: [
        'Fotos werden im Arbeitsspeicher verarbeitet, nicht gespeichert und nicht protokolliert. Nach der Antwort sind sie weg. Cloudflare gibt an, Inhalte von Workers-AI-Kunden nicht zum Training von KI-Modellen zu verwenden und sie nur so lange zu verarbeiten, wie es für den Dienst nötig ist ([Cloudflare: Workers AI Data Usage](' + CF_AI + ')). Bitte fotografieren Sie keine Personen oder Dokumente und geben Sie in Titeln und Zutaten keine personenbezogenen Daten anderer Personen ein.',
        'Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (die von Ihnen angeforderte Funktion).',
      ] },
      { h: 'Rezept-Import per Link', p: ['Geben Sie einen Link ein, ruft unser Server die Seite selbst ab. Die Zielseite sieht dann die Server-Adresse, nicht Ihre IP-Adresse. Das Ergebnis (Rezeptdaten zu diesem Link) kann bis zu 24 Stunden im Cache von Cloudflare liegen, damit gleiche Importe schneller sind. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.'] },
      { h: 'Export zu Bring!', p: [
        'Beim Export zu Bring! sendet die App Titel, Portionszahl und die Einkaufszeilen (Artikelnamen und Mengen) an unseren Server. Der Server verpackt sie in einen signierten Link, der 60 Minuten gilt. Der Server speichert die Liste nicht; sie steckt im Link selbst. Öffnen Sie den Link in Bring!, ruft der Server von Bring! Labs AG (Zürich, Schweiz) diese Seite ab. Ab dann gilt dessen [Datenschutzerklärung](' + BRING + '). Ohne Ihren Tipp auf den Bring!-Link passiert nichts. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.',
      ] },
      { h: 'Fehlerberichte (Sentry)', p: [
        'Tritt in der App oder auf dem Server ein Fehler auf, kann die App einen Fehlerbericht an Sentry senden (Sentry, EU-Server in Frankfurt, Betreiber Functional Software, Inc., USA). Ohne Fehler sendet die App nichts an Sentry, außer Feedback, das Sie selbst senden (siehe unten). Es gibt kein Tracking der Nutzung und keine Sitzungsaufzeichnung.',
        'Ein Bericht enthält technische Daten: App-Version, Browser- und Gerätetyp, die Fehlerart mit Fundstelle im Programmcode und die letzten Netzwerkaufrufe der App (nur Methode, Pfad und Status). Er enthält keine Rezepte, Titel, Zutaten, Listeneinträge, Fotos oder Linkinhalte, keinen Namen und keine E-Mail-Adresse. Vor dem Senden entfernt die App aus jeder Adresse den Teil nach dem Fragezeichen (dort steht z. B. ein geteilter Link), verwirft Klick-, Eingabe- und Konsolenprotokolle sowie Anfrage- und Antwortinhalte. Der Server sendet nur Fehlerart, Fundstelle, Methode und Pfad, ohne Fehlertext, Kopfzeilen, Inhalte und IP-Adresse. Die App weist Sentry an, die IP-Adresse nicht aus der Anfrage zu übernehmen, daher wird sie nicht gespeichert. Sentry speichert auch keinen Standort: Eine Regel in unserem Sentry-Projekt entfernt Land und Stadt, die Sentry aus der IP-Adresse ableitet.',
        'Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (Fehler finden und beheben). Sentry löscht Berichte nach spätestens 90 Tagen.',
      ] },
      { h: 'Feedback (Sentry)', p: [
        'In den Einstellungen können Sie uns Feedback senden. Erst wenn Sie auf „Senden“ tippen, sendet die App Ihre Nachricht an Sentry (Anbieter und Server wie oben), dazu Ihre E-Mail-Adresse, nur wenn Sie sie eintragen. Mit dem Feedback gehen dieselben technischen Daten wie in einem Fehlerbericht mit (App-Version, Browser- und Gerätetyp, die letzten Netzwerkaufrufe mit Methode, Pfad und Status) und die Adresse der Seite ohne den Teil nach dem Fragezeichen. Es gehen keine Rezepte, Listen, Fotos und kein Bildschirmfoto mit, außer Sie schreiben sie selbst in die Nachricht.',
        'Wir nutzen Ihr Feedback, um die App zu verbessern, und Ihre E-Mail-Adresse nur, um Ihnen zu antworten. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (App verbessern, Fragen beantworten). Sentry löscht Feedback nach spätestens 90 Tagen.',
      ] },
      { h: 'Entscheidungen und Weitergabe', p: ['Es gibt keine automatisierte Entscheidung im Sinne von Art. 22 DSGVO. Der Betreiber gibt Daten nicht an weitere Empfänger weiter, außer an die genannten Dienstleister.'] },
      { h: 'Ihre Rechte', p: ['Sie haben das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21 DSGVO). Wegen der lokalen Speicherung kennt der Betreiber Ihre Rezepte nicht; Sie löschen sie selbst im Browser. Schreiben Sie bei Fragen an die E-Mail-Adresse oben. Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren, z. B. an Ihrem Wohnort oder am Sitz des Betreibers.'] },
    ],
  } : {
    title: 'Privacy policy',
    sections: [
      { h: 'Controller', p: [address, 'Meal Chaser is a free private service. It has no account and no login.'] },
      { h: 'What stays on your device', p: ['The app stores recipes, week plan, pantry and shopping lists only in your browser\'s IndexedDB. The operator cannot see them. They leave your device only in the cases described below: when you save or import a recipe, scan your pantry, or export to Bring!. If you clear the site data in your browser, they are gone. If you save a backup in Settings, you get a file with this data; it stays with you and is not sent to us. The app also stores your settings and a flag that you saw the photo notice (local, strictly necessary, section 25(2) no. 2 TDDDG). There are no tracking cookies and no analytics or advertising services.'] },
      { h: 'Hosting and server data (Cloudflare)', p: [
        'The app and its server run on Cloudflare (Cloudflare, Inc., USA; Cloudflare Workers). When you open the site, Cloudflare processes your IP address and request data (for example time, address, browser identifier) to deliver the site and to protect it from abuse. Each IP address is rate limited per minute. Processing can also take place in the US. Cloudflare is certified under the [EU-US Data Privacy Framework](' + DPF + '). Details: [Cloudflare privacy policy](' + CF_PP + ').',
        'Legal basis: Art. 6(1)(f) GDPR (secure and stable operation).',
      ] },
      { h: 'Bot check (Cloudflare Turnstile)', p: [
        'Before each AI request, each recipe import and each export to Bring!, the app uses Cloudflare Turnstile from challenges.cloudflare.com. Turnstile processes, among other things, your IP address, TLS fingerprint, user agent, and the site key with its origin, to detect bots. The server verifies the result with Cloudflare and sends your IP address for that as well. Turnstile is not loaded until you use one of these functions. Saving a recipe can also start an AI request (see “AI features”). See the [Cloudflare Turnstile Privacy Addendum](' + CF_TS + ').',
        'Legal basis: Art. 6(1)(f) GDPR (protection of the free service against abuse and overload).',
      ] },
      { h: 'AI features (Cloudflare Workers AI)', p: [
        'In the following cases, the app sends data to the server, which passes it to Cloudflare Workers AI (model: Mistral Small 3.1 24B):',
      ], ul: [
        'Recipe import: the text of the recipe page, or your recipe photos.',
        'Saving a recipe: the app first matches the ingredients on your device. If it does not recognise an ingredient, it sends the name of that ingredient. If a recipe that you typed in has no tags, it also sends the title and all ingredient lines, to assign tags. It does not send the cooking steps. The app tells you about this before your first save. You can switch this AI help off in Settings at any time.',
        '“Match ingredients again”: if you tap it, the app sends the names of the ingredients that have no match yet.',
        'Pantry scan: your photos of a shelf, cupboard or fridge.',
      ] },
      { h: 'Photos and content in AI', p: [
        'Photos are processed in memory, not stored and not logged. They are gone after the answer. Cloudflare states that it does not use Workers AI customer content to train AI models, and that it processes content only as long as needed to provide the service ([Cloudflare: Workers AI data usage](' + CF_AI + ')). Please do not photograph people or documents, and do not enter personal data about other people in titles or ingredients.',
        'Legal basis: Art. 6(1)(b) GDPR (the function you requested).',
      ] },
      { h: 'Recipe import from a link', p: ['If you enter a link, our server fetches the page itself. The target site sees the server, not your IP address. The result (recipe data for that link) can stay in the Cloudflare cache for up to 24 hours, so that identical imports are faster. Legal basis: Art. 6(1)(b) GDPR.'] },
      { h: 'Export to Bring!', p: [
        'For a Bring! export, the app sends the title, the servings and the shopping lines (item names and amounts) to our server. The server puts them into a signed link that is valid for 60 minutes. The server does not store the list; it is inside the link itself. When you open the link in Bring!, the server of Bring! Labs AG (Zurich, Switzerland) fetches that page. From then on, its [privacy policy](' + BRING + ') applies. Nothing happens unless you tap the Bring! link. Legal basis: Art. 6(1)(b) GDPR.',
      ] },
      { h: 'Error reports (Sentry)', p: [
        'If an error happens in the app or on the server, the app can send an error report to Sentry (Sentry, EU server in Frankfurt, operated by Functional Software, Inc., USA). Without an error, the app sends nothing to Sentry, except feedback that you send yourself (see below). There is no usage tracking and no session replay.',
        'A report contains technical data: the app version, the browser and device type, the type of error with its place in the program code, and the last network calls of the app (only method, path and status). It contains no recipes, titles, ingredients, list items, photos or link contents, no name and no email address. Before sending, the app removes the part after the question mark from every address (it can hold, for example, a shared link), and drops click, input and console logs and request and response contents. The server sends only the error type, the place in the code, the method and the path, without error text, headers, contents or IP address. The app tells Sentry not to take the IP address from the request, so it is not stored. Sentry does not store a location either: a rule in our Sentry project removes the country and city that Sentry derives from the IP address.',
        'Legal basis: Art. 6(1)(f) GDPR (finding and fixing errors). Sentry deletes reports after at most 90 days.',
      ] },
      { h: 'Feedback (Sentry)', p: [
        'In Settings you can send us feedback. Only when you tap Send does the app send your message to Sentry (provider and server as above), plus your email address only if you enter it. The feedback carries the same technical data as an error report (app version, browser and device type, the last network calls with method, path and status) and the page address without the part after the question mark. It carries no recipes, lists, photos and no screenshot, unless you write them into the message yourself.',
        'We use your feedback to improve the app, and your email address only to answer you. Legal basis: Art. 6(1)(f) GDPR (improving the app, answering questions). Sentry deletes feedback after at most 90 days.',
      ] },
      { h: 'Decisions and recipients', p: ['There is no automated decision-making under Art. 22 GDPR. The operator does not pass data to other recipients, except the providers named here.'] },
      { h: 'Your rights', p: ['You have the right of access (Art. 15), rectification (Art. 16), erasure (Art. 17), restriction (Art. 18), data portability (Art. 20) and objection (Art. 21 GDPR). Because data is stored locally, the operator does not know your recipes; you delete them yourself in the browser. For questions, write to the email address above. You may complain to a data protection supervisory authority, for example at your place of residence or at the operator\'s seat.'] },
    ],
  }
}

export function imprintDoc(lang: Language, address: string): Doc {
  return lang === 'de' ? {
    title: 'Impressum',
    sections: [
      { h: 'Angaben gemäß § 5 DDG', p: [address, `Die Postanschrift steht im [Impressum von chaser studios](${IMPRINT_URL.de}). Es gilt für alle Apps von chaser studios.`] },
      { h: 'Kontakt', p: ['E-Mail: siehe oben. Das Angebot wird privat und nicht gewerblich betrieben.'] },
      { h: 'Haftung für Inhalte und Links', p: ['Meal Chaser importiert Rezepte von Seiten, die Sie selbst angeben. Für deren Inhalte sind die jeweiligen Betreiber verantwortlich. KI-Ergebnisse (Schlagwörter, Zutaten, Vorrats-Scan) können Fehler enthalten; bitte prüfen Sie sie, besonders bei Allergien.'] },
      { h: 'Essen-bis-Daten', p: ['Die Essen-bis-Daten für Reste sind allgemeine Richtwerte nach öffentlichen Empfehlungen, keine Garantie, dass ein Lebensmittel sicher ist. Sie hängen von Kühlung, Zubereitung und Lagerung ab, die die App nicht kennt. Sie können jedes Datum selbst ändern. Was Sie essen, entscheiden Sie selbst.'] },
      { h: 'Nährwerte', p: [
        'Die Nährwert-Kennzeichnung (Leicht, Mittel, Reichhaltig) ist eine Schätzung aus den Zutaten und allgemeine Orientierung für gesunde Erwachsene. Sie ersetzt keine Beratung durch Ärztin, Arzt oder Ernährungsfachkraft und passt nicht für Kinder, Schwangerschaft oder besondere Ernährungsformen.',
        'Datenquellen: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – Deutsche Nährstoffdatenbank. Karlsruhe. DOI: 10.25826/Data20251217-134202-0. Lizenz: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/): McCance and Widdowson’s Composition of Foods Integrated Dataset (CoFID) 2021, © Crown copyright. U.S. Department of Agriculture, Agricultural Research Service, FoodData Central (gemeinfrei, CC0 1.0). Meal Chaser hat Einträge ausgewählt und Natrium in Salz umgerechnet.',
      ] },
    ],
  } : {
    title: 'Legal notice',
    sections: [
      { h: 'Information under section 5 DDG (Germany)', p: [address, `The postal address is in the [imprint of chaser studios](${IMPRINT_URL.en}). It applies to all apps of chaser studios.`] },
      { h: 'Contact', p: ['Email: see above. The service is run privately and not commercially.'] },
      { h: 'Liability for content and links', p: ['Meal Chaser imports recipes from pages that you name yourself. Their operators are responsible for their content. AI results (tags, ingredients, pantry scan) can contain errors; please check them, especially for allergies.'] },
      { h: 'Eat-by dates', p: ['Eat-by dates for leftovers are general guidance taken from public recommendations, not a guarantee that food is safe. They depend on cooling, cooking and storage, which the app cannot know. You can change any date yourself. You decide what you eat.'] },
      { h: 'Nutrition', p: [
        'The nutrition label (Light, Medium, Rich) is an estimate from the ingredients and general guidance for healthy adults. It does not replace advice from a doctor or dietitian, and it does not fit children, pregnancy or special diets.',
        'Data sources: Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/): McCance and Widdowson’s Composition of Foods Integrated Dataset (CoFID) 2021, © Crown copyright. Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – Deutsche Nährstoffdatenbank. Karlsruhe. DOI: 10.25826/Data20251217-134202-0. Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). U.S. Department of Agriculture, Agricultural Research Service, FoodData Central (public domain, CC0 1.0). Meal Chaser selected entries and converted sodium to salt.',
      ] },
    ],
  }
}
