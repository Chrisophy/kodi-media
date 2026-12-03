# ITs Possible – Kodi für Android

Eine deutsche Kodi-Version (Basis: Kodi 22) mit eigenem Namen, eigenen Bildern und den Addons aus unserem Team. Jeder kann sich seine eigene APK in der Cloud bauen lassen, ganz ohne Technik-Wissen und ohne Token.

**Webseite zum Herunterladen und Bestellen:** https://chrisophy.github.io/kodi-media/

> Inoffizielles Projekt. Es gehört nicht zum Team Kodi und nicht zur XBMC Foundation. Kodi ist eine Marke der XBMC Foundation.

---

## Was ist drin?

- Offizielles Kodi, umbenannt in „ITs Possible“ (Name, App-Symbol, TV-Banner, Startbild und alle Bilder in der App).
- Schon eingestellt: Sprache Deutsch, Region Deutschland, QWERTZ-Tastatur, deutsche Audio- und Untertitelsprache und „Unbekannte Quellen“ an.
- Unsere Addons und der Skin „It('s) Possible“ sind direkt eingebaut. Hilfsbibliotheken werden automatisch ergänzt.
- Optional: **Desktop-Ansicht**. Die gewählten Addons liegen als Symbole auf einem eigenen Kodi-Desktop (Addon „Kodi Desktop“), der automatisch mit Kodi startet.
- Gebaut für Android (Handy, Tablet, Android TV, Fire TV) in 64 Bit (`arm64-v8a`) und 32 Bit (`armeabi-v7a`).

## Für Nutzer

### Variante 1: Standard-APK
1. Seite öffnen: https://chrisophy.github.io/kodi-media/
2. Unter „Sofort-Download“ die passende Version laden. 64 Bit passt für fast alle Handys und Tablets, 32 Bit für ältere Geräte und die meisten Fire-TV-Sticks.
3. Installieren (siehe unten).

### Variante 2: Eigene APK bauen lassen
1. Auf der Seite unter „Eigene APK bauen lassen“ Namen, Prozessor und Addons wählen. Es ist nichts vorausgewählt.
2. Auf **APK bauen lassen** tippen. GitHub öffnet ein vorausgefülltes Ticket. Dort **Submit new issue** drücken, Titel und Text nicht ändern. Ein kostenloses GitHub-Konto wird benötigt.
3. Zurück auf der Seite zeigt der Status oben den Fortschritt. Nach etwa 3 bis 10 Minuten erscheint der Download.

Es stehen nur Addons aus unserem Team zur Auswahl.

### Installieren
1. APK laden. Fragt der Browser, auf **Trotzdem behalten** tippen.
2. Datei öffnen und die Installation aus dieser Quelle erlauben.
3. Meldet Google Play Protect eine unbekannte App: **Mehr Details**, dann **Trotzdem installieren** (oder **App scannen**).
4. Bei „App nicht installiert“: alte Kodi- oder ITs-Possible-Version zuerst deinstallieren. Deren Daten gehen dabei verloren.
5. Beim ersten Start den Zugriff auf Dateien und Medien erlauben.

Fire TV und Android TV: Mit der App **Downloader** den APK-Link von der Webseite eingeben und installieren. Auf dem Fire TV vorher unter Einstellungen, Mein Fire TV, Entwickleroptionen den Download aus unbekannten Quellen für Downloader erlauben.

## Für das Team

### Wie es funktioniert
- **Bestellseite** (`index.html`, GitHub Pages): liest die erlaubten Addons aus `addons-erlaubt.json` und deren Namen aus dem Addon-Repo. Beim Absenden öffnet sie ein GitHub-Ticket mit dem Auftrag und verfolgt dessen Status.
- **Ticket-Build** (`.github/workflows/anfrage.yml`): Jedes Ticket mit dem Titel `[Build] …` startet einen Bau. `prepare.mjs` prüft den Auftrag, `build.mjs` baut die APK um, danach wird sie signiert und als Release `anfrage-<Nummer>` veröffentlicht. Die neuesten 30 Builds bleiben erhalten, ältere werden gelöscht. Schlägt ein Bau fehl, steht der Grund im Ticket.
- **Standard-APK** (`.github/workflows/standard.yml`): baut aus `standard.json` die fertige Standard-APK und legt sie im Release `standard` ab. Sie wird bei Änderungen an den Build-Dateien und jeden Montag neu gebaut. Von Hand starten geht unter Actions mit Run workflow.
- **Team-Bau** (`.github/workflows/build.yml`): manueller Bau mit der Konfiguration aus `build.json`.

### Dateien im Repo

| Datei oder Ordner | Zweck |
|---|---|
| `index.html` | Webseite: Download, Anleitung, Bestellung, Status |
| `addons-erlaubt.json` | Liste der erlaubten Addons (Whitelist). Alles, was hier fehlt, wird abgelehnt. |
| `standard.json` | Inhalt der Standard-APK (Name, Skin, Addons, Prozessoren, optional `"desktop": true`) |
| `build.json` | Basis-Konfiguration: Paketname, Version, Addon-Repo, Kodi-Basis-APKs |
| `build.mjs` | Baut die APK um (Name, Bilder, Voreinstellungen, Addons einbetten) |
| `prepare.mjs` | Prüft Aufträge (Name, Paketname, Addons, Bild-Links) und schreibt die Konfiguration für den Bau |
| `icon.png`, `banner.png`, `splash.png`, optional `logo.png` | Standardbilder. Sie werden automatisch erkannt, auch als `.jpg` oder `.webp`. |
| `extra/` | ZIP-Dateien, die in jede APK eingebaut werden (z. B. Sprachpaket `resource.language.de_de`). Das Desktop-Addon wird nur eingebaut, wenn die Desktop-Ansicht gewählt ist. |
| `.github/workflows/` | Die drei Workflows |

### Einrichtung
- **Release `basis`**: Hier liegen die offiziellen Kodi-APKs (`Kodi-arm64-v8a.apk`, `Kodi-armeabi-v7a.apk`). Der Dateiname muss `arm64-v8a` bzw. `armeabi-v7a` enthalten. Für ein Kodi-Update einfach die neuen APKs in diesem Release ersetzen.
- **Signatur**: Unter Settings, Secrets and variables, Actions die Secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` und `KEY_PASSWORD` anlegen. Ohne sie wird mit einem Zufallsschlüssel signiert. Dann lässt sich eine App nicht über eine früher gebaute Version drüberinstallieren, weil Android die Signatur vergleicht. Den Keystore sicher aufbewahren und niemals ins Repo legen.
- **Pages**: Settings, Pages, Quelle ist der Hauptordner des Hauptzweigs.
- **Neues Addon freigeben**: Addon-ID in `addons-erlaubt.json` eintragen. Sie muss im Addon-Repo vorhanden sein: https://github.com/mr-evil1/kodi-media-repo
- **Standard-APK ändern**: `standard.json` bearbeiten. Der Bau startet automatisch.

### Sicherheit
- Der Inhalt eines Tickets wird nur als Daten gelesen und nie als Befehl ausgeführt.
- Es werden nur Addons aus `addons-erlaubt.json` angenommen. Bild-Links müssen mit `https://` beginnen, dürfen höchstens 3 MB groß sein und müssen ein echtes PNG, JPG oder WebP sein.
- Pro Nutzer läuft immer nur ein Bau gleichzeitig.

## Mitwirkende
Team ITs Possible. Addon-Repo: [mr-evil1/kodi-media-repo](https://github.com/mr-evil1/kodi-media-repo).

## Lizenz und Hinweise
Kodi steht unter der GPL-2.0-or-later. Der Quellcode von Kodi ist unter https://github.com/xbmc/xbmc verfügbar. Dieses Projekt verändert nur die fertige APK (Name, Bilder, Voreinstellungen, eingebettete Addons). Für die Addons gelten die Lizenzen ihrer jeweiligen Autoren.
