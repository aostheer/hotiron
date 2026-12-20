# HotIron

Krafttraining-Tracker fürs iPhone als installierbare Web-App (PWA). Läuft nach dem ersten Öffnen komplett offline.

- Gewichtsbalken statt „Vorherige“-Spalte: Spanne aller bisherigen Gewichte einer Übung, letztes Mal, heute, neuer Rekord
- Eigene Zahlentastatur, Wert beim Antippen markiert, „✓ Next“ hakt den Satz ab
- Übungen einklappen, Pausentimer
- Historie: Höchstgewicht pro Monat
- Backup als JSON exportieren und wieder importieren

Daten liegen nur im Speicher des Geräts (localStorage), nichts wird an einen Server geschickt.

## Aufbau

Keine Build-Schritte. `index.html`, `app.js` (React 18 + htm, lokal in `vendor/`), `style.css`, `sw.js` (Offline-Cache), `manifest.webmanifest`.

**Neue Version ausliefern:** in `sw.js` die Konstante `VERSION` erhöhen, sonst behält das iPhone die alte Version im Cache.
