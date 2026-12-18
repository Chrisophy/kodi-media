<img width="650" height="650" alt="icon" src="https://raw.githubusercontent.com/Chrisophy/kodi-media/main/icon.png" />


# IT('s) Possible – Kodi für Android

Eine deutsche Kodi-Version mit eigenem Namen, eigenen Bildern und den Addons aus unserem Team. Jeder kann sich seine eigene APK in der Cloud bauen lassen, ganz ohne Technik-Wissen und ohne Token.

**Webseite zum Herunterladen und Bestellen:** [https://chrisophy.github.io/kodi-media](https://chrisophy.github.io/kodi-media)


**Oder ganz ohne GitHub Account mit unserer Kodi-bauen Android App:**
[https://github.com/Chrisophy/kodi-media/raw/main/Kodi-bauen.apk](https://github.com/Chrisophy/kodi-media/raw/main/Kodi-bauen.apk) 

> Inoffizielles Projekt. Es gehört nicht zum Team Kodi und nicht zur XBMC Foundation. Kodi ist eine Marke der XBMC Foundation.

> **Wichtig:** Wir übernehmen keine Verantwortung, keine Garantie und keine Haftung für irgendetwas. Das gilt zum Beispiel für Fehler, Ausfälle, Datenverlust, Schäden an Geräten und für Inhalte von Addons. Die Nutzung erfolgt auf eigene Gefahr.

---

## Was ist drin?

- **Kodi 21.3 (stabil, empfohlen)** als Basis. Zusätzlich gibt es **Kodi 22 als Vorabversion**. Sie ist neuer, aber noch nicht fertig und läuft nicht auf allen Geräten. Wenn sie bei dir nicht startet, nimm Kodi 21.3.
- Umbenannt in „IT('s) Possible“ (Name, App-Symbol, TV-Banner, Startbild und alle Bilder in der App). Name, Bilder und Paketname kannst du bei der eigenen Bestellung frei wählen.
- Schon eingestellt: Sprache Deutsch, Region Deutschland, QWERTZ-Tastatur, deutsche Audio- und Untertitelsprache und „Unbekannte Quellen“ an. Klick-Töne im Menü sind aus.
- Der **IT('s) Possible Wizard** ist enthalten. Wie er bedient wird, steht in der [Buildbauer-Anleitung](https://chrisophy.github.io/KSG/buildbauer.html). Auf der Webseite gibt es eine Bildvorschau.
- Unsere Addons und der Skin „IT('s) Possible“ sind einfach zu integrieren. Hilfsbibliotheken werden automatisch ergänzt.
- **Ansicht (optional, entweder oder):**
  - **Desktop-Ansicht:** Die gewählten Addons liegen als Symbole auf einem eigenen Kodi-Desktop (Addon „Kodi Desktop“) in vier Designs zur Auswahl. Er startet automatisch mit Kodi.
  - **Startmenü mit Kacheln:** Die gewählten Addons erscheinen als große Kacheln in einem eigenen Startmenü (Addon „IT('s) Possible Startmenü“) mit Hintergrundbild, Favoriten und Beenden-Knopf. Es öffnet sich automatisch mit Kodi. Kacheln lassen sich später in den Einstellungen des Startmenüs hinzufügen, umbenennen und sortieren.
- **Zusätzliche Repositories (optional):** Aus einer von uns gepflegten Liste lässt sich ein Fremd-Repository wie das „Kodinerds Addon Repo“ einbauen. Das Repository wird eingebaut. Zusätzlich lassen sich einzelne Addons daraus gleich mit einbauen. Die Liste stammt aus dem Repository selbst (mit Suche). Addons, die nur für ältere Kodi-Versionen gebaut sind, werden entsprechend gekennzeichnet und können Probleme machen. Alle anderen Addons des Repositories installierst du später selbst in Kodi („Addons“ → „Aus Repository installieren“). Skins daraus lassen sich auch als Standard-Skin wählen. Für fremde Repositories und deren Inhalte sind allein deren Betreiber verantwortlich.
- **Bildschirmschoner** zur Wahl: Kodi-Standard (abdunkeln), schwarzer Bildschirm, Asteroids oder aus.
- Gebaut für Android (Handy, Tablet, Android TV, Fire TV) in 64 Bit (`arm64-v8a`) und 32 Bit (`armeabi-v7a`).

## Für Nutzer

### Variante 1: Standard-APK
1. Seite öffnen: https://chrisophy.github.io/kodi-media/
2. Unter „Sofort-Download“ die passende Version laden. 64 Bit passt für fast alle Handys und Tablets, 32 Bit für ältere Geräte und die meisten Fire-TV-Sticks. Im Zweifel 32 Bit nehmen.
3. Kodi 21.3 ist die empfohlene Version. Die Dateien der Kodi-22-Vorabversion haben `Kodi22` im Namen.
4. Installieren (siehe unten).

### Variante 2: Eigene APK bauen lassen
1. Auf der Seite unter „Eigene APK bauen lassen“ den **App-Namen** eintragen (frei wählbar), die Kodi-Version, den Prozessor und die Addons wählen. Addons sind nicht vorausgewählt.
2. Unter **Mehr Möglichkeiten** kannst du ein eigenes App-Symbol, ein TV-Banner, ein Startbild und einen eigenen Paketnamen angeben. Leer heißt Standard.
3. Unter **Ansicht** optional Desktop-Ansicht oder Startmenü mit Kacheln wählen, dazu den Bildschirmschoner.
4. Auf **APK bauen lassen** tippen. GitHub öffnet ein vorausgefülltes Ticket. Dort **Submit new issue** drücken, Titel und Text nicht ändern. Ein kostenloses GitHub-Konto wird benötigt.
5. Zurück auf der Seite zeigt der Status oben den Fortschritt. Nach etwa 3 bis 10 Minuten erscheint der Download.

Es stehen nur Addons aus unserem Team zur Auswahl.

### Installieren
1. APK laden. Fragt der Browser, auf **Trotzdem behalten** tippen.
2. Datei öffnen und die Installation aus dieser Quelle erlauben.
3. Meldet Google Play Protect eine unbekannte App: **Mehr Details**, dann **Trotzdem installieren** (oder **App scannen**).
4. Bei „App nicht installiert“: alte Kodi- oder ITs-Possible-Version zuerst deinstallieren. Deren Daten gehen dabei verloren.
5. Beim ersten Start den Zugriff auf Dateien und Medien erlauben. Dieses erste Fenster kann bei Kodi 21.3 noch auf Englisch erscheinen. Danach ist alles auf Deutsch.
6. Danach den IT('s) Possible Wizard öffnen.

Fire TV und Android TV: Mit der App **Downloader** den APK-Link von der Webseite eingeben und installieren. Auf dem Fire TV vorher unter Einstellungen, Mein Fire TV, Entwickleroptionen den Download aus unbekannten Quellen für Downloader erlauben. Fire-TV-Geräte brauchen meist die 32-Bit-Version, die 64-Bit-Version lässt sich dort oft nicht installieren.

### Sicherheit
- Der Inhalt eines Tickets wird nur als Daten gelesen und nie als Befehl ausgeführt.
- Es werden nur Addons aus `addons-erlaubt.json` angenommen. Bild-Links müssen mit `https://` beginnen, dürfen höchstens 3 MB groß sein und müssen ein echtes PNG, JPG oder WebP sein.
- Pro Nutzer läuft immer nur ein Bau gleichzeitig.

## Für Betreiber

- `prepare.mjs` prüft den Auftrag aus dem Ticket, `build.mjs` baut die APK um, `tools/Dx.java` kopiert beim Umbenennen des Pakets die Java-Klassen in den neuen Paketnamen. Ohne diese Kopie startet Kodi mit einem eigenen Paketnamen nicht.
- `standard.json` beschreibt die Standard-APK. Sie wird mit dem Workflow „Standard-APK bauen“ gebaut und im Release `standard` veröffentlicht.
- Kodi 21.3 wird beim Bauen von den offiziellen Kodi-Spiegeln geladen. Die APK für Kodi 22 liegt im Release `basis`.
- Der Ordner `extra/` enthält Zusatz-ZIPs, die fest eingebaut werden: das Sprachpaket Deutsch, das Addon „Kodi Desktop“ und das Addon „IT('s) Possible Startmenü“. Desktop und Startmenü werden nur eingebaut, wenn sie bestellt wurden.
- `addons-erlaubt.json` ist die Liste der Addons, die bestellt werden dürfen.
- `repos-erlaubt.json` ist die Liste der Repositories, die bestellt werden dürfen (Kennung, Name, Beschreibung und feste Adresse der Repository-ZIP mit Version). Das Repository wird beim Bauen von dieser Adresse geladen. Liegt eine passende ZIP in `extra/`, hat diese Vorrang. Nicht bestellte Repositories werden nie eingebaut. Bei jedem Repository stehen dort auch die Zweige für Kodi 21 (`omega`) und Kodi 22 (`piers`) sowie die Liste der einzeln bestellbaren Addons (Kennung, Name, Beschreibung, Zweige). Beim Bauen wird die jeweils neueste Fassung geladen, zuerst aus dem Zweig der gewählten Kodi-Version, danach aus den älteren Zweigen (so wie Kodi es selbst tut). Fehlende Hilfs-Addons werden, wenn möglich, aus demselben Repository ergänzt. `repos-katalog.json` ist die daraus erzeugte Liste aller wählbaren Addons. Sie wird vom Workflow „Repo-Katalog aktualisieren“ (`tools/katalog.mjs`) wöchentlich und bei Änderungen an `repos-erlaubt.json` neu erstellt. Was in `ausgeschlossen` steht, wird nie angeboten. Ohne Katalog gilt die kurze Liste `addons` aus `repos-erlaubt.json`. Ein neues Repository wird dort eingetragen, nachdem geprüft wurde, dass es zu Kodi 21 (Omega) und Kodi 22 (Piers) passt.
- Ohne eigenen Paketnamen heißt die App `de.itspossible.media`. Die Kodi-22-Vorabversion bekommt `de.itspossible.media.pre`, damit sie neben der stabilen Version installiert werden kann.

## Mitwirkende
Team IT('s) Possible 
- kato14
- kangool
- stonetester
- mr-evil1
- zusatzmetall
  
Addon-Repo: [https://bu4s.short.gy/kodimedia](https://bu4s.short.gy/kodimedia)

## Lizenz und Hinweise
Kodi steht unter der GPL-2.0-or-later. Der Quellcode von Kodi ist unter https://github.com/xbmc/xbmc verfügbar. Dieses Projekt verändert nur die fertige APK (Name, Bilder, Voreinstellungen, eingebettete Addons). Für die Addons gelten die Lizenzen ihrer jeweiligen Autoren.
