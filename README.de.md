# M+ Mirror (v0.9.2)

[English](README.md) · **Deutsch**

Spiegelt eine Maschine+ (Firmware 2.4) auf den Computer: beide Displays als Bild, dazu Pads, Gruppen und die Tasten, deren Zustand der MCP-Server liefert. Die Anzeige passt sich der Fenstergröße an. Das Programm liest nur und ändert nichts an der Maschine.

**Zweck:** eine lokale Hilfe beim Einrichten der Maschine+ – Sounds, Pads, Skripte und Skins prüfen oder Screenshots der Displays am Computer machen. Für den Live-Einsatz ist es nicht gedacht.

**Inoffiziell, kostenlos und nicht kommerziell.** Keine Verbindung zu Native Instruments – siehe [Haftungsausschluss](#haftungsausschluss).

## Download
Das Paket für dein System gibt es im [aktuellen Release](https://github.com/DeLo1585/maschine-plus-mirror/releases/latest):

| System | Datei | Starten mit |
|---|---|---|
| Windows 10/11 | `mplus-mirror-<version>-windows.zip` | Doppelklick auf `start.cmd` |
| macOS | `mplus-mirror-<version>-macos.zip` | Doppelklick auf `start.command` |
| Linux | `mplus-mirror-<version>-linux.tar.gz` | `./start.sh` |

Irgendwohin entpacken, zum Beispiel in den Dokumente-Ordner. Alle Pakete brauchen Node.js (siehe unten). `SHA256SUMS.txt` im Release enthält die Prüfsummen der Dateien.

## Voraussetzungen
- Node.js 18.17 oder neuer (Windows, macOS oder Linux), keine weiteren Pakete
- An der Maschine+: Settings → SYSTEM → ADVANCED → MCP Server an
- Computer und Maschine im selben Netz

## Start und Beenden
- Windows: Doppelklick auf `start.cmd`
- macOS: Doppelklick auf `start.command`. Beim ersten Mal verweigert macOS eventuell das Öffnen einer aus dem Internet geladenen Datei: Rechtsklick, **Öffnen** wählen und bestätigen.
- Linux: `./start.sh`
- oder überall: `npm start`

Das Programm öffnet sich in einem eigenen Fenster (Edge oder Chrome im App-Modus, ohne Adressleiste). Gibt es keinen davon, öffnet es den Standardbrowser. Einstellbar unter Einstellungen → „Beim Start öffnen“.

**Beenden** oben rechts beendet das Programm und schließt das Konsolenfenster. Nur bei einem Fehler bleibt die Konsole offen, damit man die Meldung lesen kann.

Beim ersten Start entsteht `settings.json`. Diese Datei bei Updates nicht überschreiben, dann bleiben die Einstellungen erhalten.

## Bedienung
- **Einstellungen:** Adresse (Name oder IP), Port, Abrufintervalle, Überblendung, Fenster-Art, Port der Oberfläche. Der Pfad `/mcp` ist fest eingestellt (bei Bedarf in `settings.json` unter `"path"` änderbar). „Verbindung testen“ prüft, ohne zu speichern.
- **Screenshot** / Taste **S:** PNG beider Displays in den Download-Ordner.
- **Nur Displays** / Taste **V:** blendet Pads und Tasten aus, die Displays werden dann größer. Wird gespeichert (Einstellungen → Anzeige → Ansicht).
- **Pause** / **Leertaste:** Abruf anhalten.
- Maus über einer Taste zeigt, woher ihr Zustand kommt.

## Was angezeigt wird
| Anzeige | Zustand | Quelle |
|---|---|---|
| Displays | echt, weich überblendet | `get_hardware_screenshot` (nur geänderte Bilder werden übertragen) |
| Pads 1–16 | Farbe, Name, stumm, ausgewählt, leer | `list_sounds` |
| Gruppen A–H | Farbe, Name, stumm, ausgewählt, Bank | `list_groups` |
| PLAY, REC | echt | `get_transport` |
| RESTART (Loop) | gelb, wenn Loop an | `get_transport.loop_active` |
| PAD MODE | abgeleitet (an, wenn Keyboard, Chords und Step aus sind) | – |
| KEYBOARD | Keyboard-Modus ohne Akkorde | `get_note_settings.keyboard_mode`, `get_scale_engine.chord_mode` = Off |
| CHORDS | Keyboard-Modus mit Akkorden | `keyboard_mode` und `chord_mode` ≠ Off |
| STEP | am Display erkannt | Beschriftung „STEP MODE“ oben links im linken Display, mit gespeicherter Maske verglichen |
| LOCK | an bei Snapshot-Lock (abgeleitet) | `get_perform_settings` |
| Kopfzeile | Projekt, BPM, CPU, Skala, Link, Ideas/Song | `get_project`, `get_performance`, `get_scale_engine`, `get_system_settings`, `get_arranger` |

Ausgeblendet, weil der MCP-Server ihren Zustand nicht liefert: CHANNEL, PLUG-IN, ARRANGER, MIXER, BROWSER, SAMPLING, PAGE, FILE, SETTINGS, AUTO, MACRO, die 8 Display-Tasten, Regler, Encoder, VOLUME, SWING, TEMPO, NOTE REPEAT, Touch Strip mit PITCH/MOD/PERFORM/NOTES, ERASE, TAP, FOLLOW, STOP, SHIFT, FIXED VEL, SCENE, PATTERN, EVENTS, VARIATION, DUPLICATE, SELECT, SOLO, MUTE und gedrückte Pads.

## Abfrage
Drei getrennte Abläufe laufen gleichzeitig, damit sich nichts gegenseitig ausbremst:
- **Displays** (`screenshotIntervalMs`, Standard 1000, ab 200 ms)
- **Pads/Tasten** (`padsIntervalMs`, Standard 250, ab 200 ms): `get_transport`, `list_groups`, `list_sounds`, `get_note_settings` – parallel
- **Infos** (`infoIntervalMs`, Standard 2000): `get_project`, `get_performance`, `get_scale_engine`, `get_perform_settings`, `get_arranger`, alle 10 s `get_system_settings` – parallel

Die Oberfläche bekommt Änderungen sofort (Long-Poll), nicht erst beim nächsten Nachfragen. Über alle Abläufe hinweg laufen höchstens 3 Anfragen gleichzeitig an die Maschine. Ältere `settings.json` mit `stateIntervalMs` werden automatisch übernommen (als Info-Intervall).

## Sprachen
Englisch (Standard), Deutsch, Französisch, Spanisch. Umschalten unter Einstellungen → Programm → Sprache. Die Sprache gilt für Oberfläche, Fehlermeldungen, Konsole und den Bildraten-Test. Sprachdateien liegen in `public/i18n/<code>.json`. Eine neue Sprache ist eine Kopie von `en.json` mit übersetzten Texten, sie erscheint dann automatisch in der Auswahl.

## Optik
Pads und Tasten sind wie beleuchtete Gummitasten gezeichnet: Mitte heller, Ränder dunkler, Farben leicht gedämpft. Der ausgewählte Sound und die ausgewählte Gruppe leuchten voll, die anderen gedimmt, stumme deutlich dunkler.

## Überblendung
Einstellung „Überblendung (ms)“, Standard 150, 0 = aus. Sie wird automatisch auf höchstens 80 % des Display-Intervalls begrenzt, damit sich aufeinanderfolgende Bilder nicht vermischen.

## Farben
Farbnummern → RGB in `public/app.js` (`PALETTE`). Gemessen: 0, 1, 3, 6, 8, 10. Die übrigen sind geschätzt.

## Sicherheit
- **Nur lesend.** `src/mcp.mjs` enthält eine feste Liste der lesenden MCP-Werkzeuge, die M+ Mirror aufrufen darf (`READ_ONLY_TOOLS`). Jedes andere Werkzeug wird abgelehnt, bevor eine Anfrage den Computer verlässt. Der Display-Screenshot wird immer ohne Parameter angefordert und schreibt deshalb nie eine Datei auf die Maschine.
- **Nur lokal.** Die Oberfläche lauscht auf `127.0.0.1` und ist von anderen Geräten nicht erreichbar. Sie beantwortet nur Anfragen an `localhost`/`127.0.0.1`, und Änderungen brauchen eine JSON-Anfrage mit eigenem Kopfeintrag. Andere Webseiten im Browser können sie deshalb nicht steuern.
- **`settings.json`** wird bei jedem Start geprüft. Ungültige Werte fallen auf den Standard zurück und werden in der Konsole gemeldet.
- **Der MCP-Server der Maschine+ hat selbst kein Passwort** und ist für jedes Gerät im Netz erreichbar, für M+ Mirror wie für jeden anderen MCP-Client. Schalte ihn nur ein, wenn du ihn brauchst, und nur in vertrauenswürdigen Netzen, so empfiehlt es auch Native Instruments.

## Bildrate messen
`bench.cmd` (oder `npm run bench`): misst mit 1, 2, 4 und 5 Bildern pro Sekunde (bis zur Untergrenze von 200 ms) und bricht beim ersten Audio-Aussetzer ab. Vorher M+ Mirror pausieren, in der Maschine ein Projekt mit PLAY laufen lassen.

## Dateien
- `server.mjs` – Programm: MCP-Abruf, lokaler Webserver (nur 127.0.0.1), Fenster öffnen
- `src/mcp.mjs` – kleiner MCP-Client (Streamable HTTP)
- `src/i18n.mjs`, `public/i18n/` – Übersetzungen
- `public/` – Oberfläche
- `bench.mjs`, `bench.cmd` – Bildraten-Test
- `start.cmd`, `start.command`, `start.sh` – Starter für Windows, macOS, Linux
- `scripts/package.sh` – baut die Download-Pakete (`npm run package`, für Maintainer)
- `package.json`, `LICENSE` (MIT)

## Haftungsausschluss
**Inoffizielles Projekt.** M+ Mirror ist ein kostenloses, nicht kommerzielles Hobbyprojekt. Es steht in keiner Verbindung zu Native Instruments oder mit ihm verbundenen Unternehmen und wird von diesen weder unterstützt, gefördert noch empfohlen. Native Instruments, Maschine und Maschine+ sind Marken ihrer jeweiligen Inhaber. Sie werden hier nur genannt, um zu beschreiben, mit welchem Gerät das Tool funktioniert.

**Keine Verbindung zu Native Instruments.** Das Programm spricht ausschließlich mit der Maschine+ in deinem eigenen lokalen Netz, über den in ihre Firmware eingebauten MCP-Server. Es baut keine Verbindungen ins Internet oder zu Diensten von Native Instruments auf, sammelt keine Daten und sendet keine Telemetrie.

**Kein Support durch Native Instruments.** Bitte wende dich mit Fragen zu diesem Tool nicht an den Support von Native Instruments. Fragen und Fehlermeldungen gehören in den Issue-Tracker dieses Projekts.

**Keine Gewährleistung, Nutzung auf eigene Gefahr.** Die Software wird ohne jede Gewährleistung bereitgestellt, so wie in der Lizenz (`LICENSE`) beschrieben. Soweit gesetzlich zulässig, haften die Autoren nicht für Schäden, einschließlich des Verlusts von Daten, Projekten oder Einstellungen oder Fehlfunktionen von Gerät oder Computer. M+ Mirror nutzt nur lesende Funktionen, die Nutzung des MCP-Servers und von Drittanbieter-Tools erfolgt dennoch auf eigene Gefahr.
