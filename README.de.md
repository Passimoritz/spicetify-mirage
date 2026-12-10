<p align="center">
  <img src="assets/hero.svg" alt="Mirage – ein lebendiges Theme für Spotify" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Deutsch</b>
</p>

<p align="center">
  <a href="#-in-2-minuten-installiert"><img alt="Spicetify" src="https://img.shields.io/badge/Spicetify-2.40%2B-b69cff?style=for-the-badge&labelColor=12101c"></a>
  <a href="https://github.com/Passimoritz/spicetify-mirage/releases/latest"><img alt="Version" src="https://img.shields.io/github/v/release/Passimoritz/spicetify-mirage?style=for-the-badge&labelColor=12101c&color=7c5cff&label=Version"></a>
  <img alt="Sprachen" src="https://img.shields.io/badge/Sprachen-14-4fe3ff?style=for-the-badge&labelColor=12101c">
  <img alt="Lizenz" src="https://img.shields.io/badge/Lizenz-MIT-e6deff?style=for-the-badge&labelColor=12101c">
</p>

<h3 align="center">Mirage färbt Spotify in den Farben deiner Musik<br>und macht deinen Bildschirm zur Bühne mit Karaoke, Lichtshow und Partyspielen.</h3>

<p align="center">
  <a href="#-in-2-minuten-installiert"><img alt="Installieren" src="https://img.shields.io/badge/Installieren-in_2_Minuten-7c5cff?style=for-the-badge&labelColor=12101c"></a>
  <a href="#-was-mirage-kann"><img alt="Was Mirage kann" src="https://img.shields.io/badge/Was_Mirage-kann-4fe3ff?style=for-the-badge&labelColor=12101c"></a>
  <a href="#-party-mit-freunden"><img alt="Party mit Freunden" src="https://img.shields.io/badge/Party-mit_Freunden-ff6fb5?style=for-the-badge&labelColor=12101c"></a>
</p>

<p align="center">
  <img src="assets/clips/edm.webp" alt="Party-Modus: EDM-Festival mit beweglichen Scheinwerfern, Lichtstrahlen und einem Publikum, das beim Drop springt" width="100%">
</p>

<p align="center"><a href="https://passimoritz.github.io/spicetify-mirage/"><b>▶ Farben im Browser ausprobieren</b></a> – ohne Installation.</p>

---

## 📦 In 2 Minuten installiert

**Bevor du startest:** Du brauchst die normale Spotify-App für den Computer von [spotify.com/download](https://www.spotify.com/de/download/). Öffne sie einmal und melde dich an.
Unter Windows funktioniert die Version aus dem Microsoft Store nicht, unter Linux nicht die Snap-Version.

Mirage nutzt **Spicetify** (ein kostenloses Werkzeug, mit dem Spotify Themes laden kann). Hast du es noch nicht, richtet der Installer es für dich ein.

### Windows

1. Drück die **Windows-Taste**, tippe **PowerShell** und öffne es (das normale, nicht „als Administrator“).
2. Kopiere diese Zeile, füge sie ins blaue Fenster ein (Rechtsklick fügt ein) und drück **Enter**:

   ```powershell
   iwr -useb https://raw.githubusercontent.com/Passimoritz/spicetify-mirage/main/install.ps1 | iex
   ```

3. Warte etwa eine Minute. Spotify schließt sich und startet von selbst neu.
4. Steht da in Grün **„Mirage is installed.“**, bist du fertig.

### Mac und Linux

1. Öffne das **Terminal** (Mac: <kbd>Cmd</kbd>+<kbd>Leertaste</kbd>, *Terminal* tippen, Enter).
2. Kopiere diese Zeile, füge sie ein und drück **Enter**:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/Passimoritz/spicetify-mirage/main/install.sh | bash
   ```

3. Warte etwa eine Minute. Spotify startet neu.
4. Steht da in Grün **„Mirage is installed.“**, bist du fertig.

> **Gut zu wissen:** Der Installer macht nur vier Dinge: Er installiert Spicetify, falls es fehlt, kopiert die Mirage-Dateien, stellt Spotify auf Mirage um und startet Spotify neu. Du kannst ihn jederzeit nochmal ausführen, zum Beispiel für ein Update. Seine Meldungen sind auf Englisch.

**Du nutzt schon den Spicetify Marketplace?** Öffne **Marketplace → Themes**, such nach **Mirage** und klick auf *Install*.

### Deine ersten Schritte

- Drück <kbd>Strg</kbd>+<kbd>Umschalt</kbd>+<kbd>M</kbd> (oder den Kreis-Knopf oben), um die Vollbild-Bühne zu öffnen.
- Alle Einstellungen findest du in Spotifys eigenen **Einstellungen** (dein Bild oben rechts **→ Einstellungen**) im Reiter **Mirage-Einstellungen**.

<details>
<summary><b>Bei der Installation ging etwas schief</b></summary>

- **„You are using the Microsoft Store version of Spotify“** – deinstalliere sie, hol dir Spotify von [spotify.com](https://www.spotify.com/de/download/windows/), öffne es einmal und füge die Zeile nochmal ein.
- **„Spotify is installed as a Snap“** (Linux) – genauso: Snap entfernen, Spotify von spotify.com oder Flathub installieren.
- **„spicetify apply failed“** – das passiert meist direkt nach einem Spotify-Update. Siehe [Hilfe nach einem Spotify-Update](#-hilfe-nach-einem-spotify-update).
- **„not on the PATH yet“** – Fenster schließen, ein neues öffnen und die Zeile nochmal einfügen.
- **Linux: keine Schreibrechte für Spotifys Ordner** – der Installer zeigt dir den genauen Befehl, der das behebt.
- Der Installer für Mac und Linux ist neu. Klappt er bei dir nicht, folge der [Anleitung von Spicetify](https://spicetify.app/docs/getting-started) und installiere Mirage dann über den Marketplace.
</details>

<details>
<summary><b>Mirage wieder entfernen</b></summary>

Ein anderes Theme wählst du unter **Marketplace → Themes**. Um Spotify genau so zurückzusetzen, wie es war, gib das in PowerShell oder im Terminal ein:

```bash
spicetify restore
```
</details>

## ✨ Was Mirage kann

### Spotify in den Farben deiner Musik

<p align="center"><img src="assets/shots/playlist.png" alt="Eine Playlist-Seite mit Mirage: mattes Glas in den Farben des Albumcovers" width="100%"></p>

<table>
  <tr>
    <td width="50%"><img src="assets/shots/album.png" alt="Eine Albumseite mit Mirage, der Kopfbereich geht ins Glas über"></td>
    <td width="50%"><img src="assets/shots/visualizer.png" alt="Der Visualizer in den Farben des aktuellen Covers"></td>
  </tr>
  <tr>
    <td align="center"><sub>Jedes Album bekommt eigene Farben</sub></td>
    <td align="center"><sub>Der Visualizer in den Farben des Covers</sub></td>
  </tr>
</table>

- **Farben aus dem Cover** – jeder Song färbt Knöpfe, Balken und Markierungen neu, immer gut lesbar.
- **Ein lebendiger Hintergrund** – das Cover schwebt hinter dem Glas und atmet im Takt.
- **Cover, CD oder Schallplatte** – zeig das Cover, wie es ist, als drehende CD oder als Platte mit dem Albumbild als Etikett – oder als schlichte Scheibe ohne Albumbild; in der Wiedergabeleiste und auf Wunsch auch das große Cover auf der Vollbild-Bühne. Bei Pause läuft es sanft aus, und die Farben kommen weiter vom Cover.
- **Sechs Farbschemata** – *Mirage* folgt dem Cover; *Obsidian*, *Sakura*, *Abyss* und *Ember* sind ruhige dunkle, *Pearl* ist hell. Oder du baust dir dein eigenes.

<p align="center"><img src="assets/schemes.svg" alt="Die Farbschemata Mirage, Obsidian, Sakura, Abyss und Ember" width="100%"></p>

### Eine Vollbild-Bühne

Drück <kbd>Strg</kbd>+<kbd>Umschalt</kbd>+<kbd>M</kbd>. Mit <kbd>1</kbd> bis <kbd>6</kbd> wechselst du zwischen sechs Ansichten.

<table>
  <tr>
    <td width="33%"><img src="assets/shots/mode-cover.jpg" alt="Cover-Ansicht: das große Albumcover mit Bedienelementen"></td>
    <td width="33%"><img src="assets/shots/mode-lyrics.jpg" alt="Liedtext-Ansicht: großer Liedtext im Takt des Songs"></td>
    <td width="33%"><img src="assets/shots/mode-viz.jpg" alt="Visualizer-Ansicht: Licht, das sich zur Musik bewegt"></td>
  </tr>
  <tr>
    <td align="center"><b>1 · Cover</b></td>
    <td align="center"><b>2 · Liedtext</b></td>
    <td align="center"><b>3 · Visualizer</b></td>
  </tr>
  <tr>
    <td><img src="assets/shots/mode-mix.jpg" alt="Mix-Ansicht: Visualizer-Kranz und Liedtext zugleich"></td>
    <td><img src="assets/shots/mode-party.jpg" alt="Party-Ansicht: Bühne, Licht und Publikum"></td>
    <td><img src="assets/clips/karaoke.webp" alt="Karaoke: die Wörter füllen sich Silbe für Silbe mit Farbe"></td>
  </tr>
  <tr>
    <td align="center"><b>4 · Mix</b></td>
    <td align="center"><b>5 · Party</b></td>
    <td align="center"><b>Karaoke</b> – füllt sich beim Singen</td>
  </tr>
</table>

**6 · Uhr** – eine ruhige Uhr mit dem laufenden Song, für Musik im Hintergrund.

**Oder lass Mirage wählen** – mit dem Chip **Auto** neben den Ansichten (oder <kbd>0</kbd>) bekommst du den Liedtext, wenn er zeitgenau ist, den Visualizer bei Songs ohne Text, das Cover bei Podcasts und Hörbüchern und nach einer längeren Pause die Uhr. Wählst du selbst eine Ansicht, bleibt sie. Beim Songwechsel gleiten Cover, Farben und Titel in einer einzigen weichen Bewegung zum nächsten Song.

- **Liedtext für fast jeden Song** – Mirage fragt Spotify und mehrere freie Liedtext-Sammlungen gleichzeitig, deshalb ist der Text nach wenigen Sekunden da. Spotify hat Vorrang; „kein Liedtext“ merkt sich Mirage eine Woche lang.
- **Das Timing, auf das sich die meisten einigen** – gibt es mehrere zeitgenaue Fassungen, nimmt Mirage die Zeiten, die die meisten teilen, und lässt Ausreißer weg. Spotifys eigene Zeiten werden nur ersetzt, wenn mindestens zwei andere Quellen übereinstimmen und mehr als eine Sekunde abweichen.
- **Passend zum Gesang** – Mirage schiebt den Liedtext von selbst auf den Gesang, aber vorsichtig: höchstens etwa eine Sekunde, auch bei gesprochenem oder geschrienem Gesang, und du kannst es je Song zurücknehmen.
- **Karaoke Wort für Wort** – die Buchstaben füllen sich genau dann, wenn sie gesungen werden.
- **Verspielter Stil** (wenn du magst, *Einstellungen → Liedtext*) – der Text spielt wie ein Lyric-Video. Jede Zeile hat ihren eigenen Auftritt, passend zu Songteil, Energie, Tempo und Stimmung: Wörter steigen auf, fallen herein oder kommen von beiden Seiten, ein Schlüsselwort wird riesig, Buchstaben laufen als Welle, Rufe knallen in Großbuchstaben herein, schneller Rap tippt sich ein, Balladen glimmen auf, die erste Refrain-Zeile trifft am härtesten und Wiederholungen wechseln ihren Auftritt. Wörter reagieren auf ihre Bedeutung, in 45 Sprachen und nie, wenn verneint: Feuer flackert, Regen tropft, Kälte zittert, das Herz schlägt, „fliegen“ hebt ab, „fallen“ fällt, „Boom“ zerspringt in Buchstaben. Backing Vocals stehen klein neben der Zeile, Duett-Stimmen bekommen je eine eigene Seite. Mit *Ruhig*, *Keine Blitze* oder reduzierter Bewegung ändern sich nur Größe, Stärke und Satz der Schrift. Mit *Nur wo er glänzt* gilt er nur für Songs mit echten Wortzeiten; <kbd>V</kbd> schaltet ihn an und aus.
- **Jedes Genre mit eigener Handschrift** – im verspielten Stil steht Rap eng gesetzt mit hervorgehobenen Reimen, Balladen groß und weich, Rock schräg, Metal wuchtig, Elektronisches auf einem Raster – acht Handschriften insgesamt. Zeilenenden, die sich reimen, teilen sich eine Farbe, ein gehaltener Ton behält ein weiches Leuchten, „baby baby baby“ klingt aus wie ein Echo, Ad-libs schweben klein wie eine zweite Stimme, und im Refrain leuchtet die Hook riesig und blass hinter dem Text wie Schrift auf einer LED-Wand.
- **Mitsing-Hilfe** – nach einem Intro oder einer Pause zählen dich ein paar Taktmarken ein, und die nächste Zeile leuchtet schon früher auf; lang gehaltene Wörter bekommen eine dünne Fortschrittslinie. An in Party, auf Wunsch überall.
- **Übersetzung und lateinische Buchstaben** unter dem Liedtext, wenn du magst (zum Beispiel unter Koreanisch, Japanisch, Chinesisch, Russisch, Griechisch oder Hindi) – für alle Songs oder nur diesen. Hat Spotify eine eigene Übersetzung, nimmt Mirage zuerst diese.
- **Liedtext etwas daneben?** *Früher* / *Später* in der Liedtext-Leiste oder im Menü **Mehr** verschiebt ihn um 0,25 s für diesen Song. **Falscher Liedtext?** *Fassung wählen* zeigt, woher er kommt, wie viele Fassungen übereinstimmen und ob Mirage ihn verschoben hat, und bietet andere Fassungen, *Nicht der richtige Liedtext*, *Automatische Verschiebung zurücknehmen* und *Neu suchen*.
- **Dreizehn Visualizer-Stile**, von einfachen Balken bis zu Galaxie oder 3D-Tunnel.

### Deine eigenen Musikdateien

Lokale Dateien bekommen dieselbe Show wie Songs aus Spotify.

- **Cover, Takt und Liedtext** – Mirage findet denselben Song bei Spotify, sonst bei iTunes oder Deezer, und übernimmt Cover, Genre, Tempo, Canvas und Liedtext. Unordentliche Namen wie „01 - Künstler - Titel (Official Video)“ werden aufgeräumt.
- **Ein eigens gemaltes Cover** – nirgends gefunden? Dann malt Mirage eins in einem von zwölf Layouts, vom Schrift-Plakat bis zur Synthwave-Sonne, passend zu Genre und Tempo. Dieselbe Datei bekommt immer dasselbe Cover.
- **Genre und Tempo aus dem Namen** – ein Ordner „Techno“, ein Zusatz wie „[Deep House]“ oder „128 BPM“ im Dateinamen reicht.
- **Falsch erkannt?** *Falsches Cover oder falscher Song* im Song-Menü probiert den nächsten Treffer. Mirage merkt sich alles, deshalb geht es beim zweiten Abspielen sofort und auch offline.
- **Tempo antippen** – kann Mirage den Takt nur schätzen, drück sechsmal <kbd>T</kbd> im Takt: Das setzt das Tempo, und Mirage merkt es sich für diesen Song.

### Eine Lichtshow, die den Song kennt

<table>
  <tr>
    <td width="50%"><img src="assets/clips/rock.webp" alt="Rock im Stadion: Flammen beim Drop und ein headbangendes Publikum"></td>
    <td width="50%"><img src="assets/clips/techno.webp" alt="Techno in der Lagerhalle: Lauflichter, Laser und Stroboskop"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Rock · Stadion</b> – Flammen beim Drop</sub></td>
    <td align="center"><sub><b>Techno · Lagerhalle</b> – Laser und Lauflichter</sub></td>
  </tr>
  <tr>
    <td><img src="assets/clips/house.webp" alt="House im Club mit Discokugel und Lichtwellen"></td>
    <td><img src="assets/clips/finale.webp" alt="Der letzte Refrain im Stadion mit Feuerwerk"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>House · Club</b> – Discokugel und Lichtwellen</sub></td>
    <td align="center"><sub><b>Pop · Stadion</b> – Feuerwerk zum letzten Refrain</sub></td>
  </tr>
</table>
<sub>Aufgenommen mit dem echten Theme und ausgedachten Demo-Songs.</sub>

Der Party-Modus hört sich den ganzen Song an, **bevor** er läuft. Er weiß, wo der Refrain beginnt und wo der Drop kommt, und plant das Licht für jeden Teil.

- **Folgt der Stimmung** – ein euphorischer Drop, eine zarte Pause und eine traurige Bridge bekommen jeweils eigene Farben und ein eigenes Tempo. Die Szenen wechseln während des Songs, immer im Takt.
- **336 Musikstile** – Techno bekommt Laser-Scanner, House eine Discokugel, Rock harte Spots, Balladen ein Lichtermeer aus Handys. Mirage kennt jeden Genre-Namen, den Spotify, MusicBrainz, Apple Music und Deezer verwenden – rund 13.700 – und ordnet jeden dem passendsten Stil zu. Das Menü **Mehr** zeigt, was erkannt wurde, und du kannst für einen Künstler einen Stil festlegen oder ihn selbst wählen.
- **Reagiert auf die Wörter** – auf rund 200 Arten von Wörtern in 45 Sprachen: Nachtleben, Geld, Bewegung, Gefühle als Farbstimmung, Orte und Zeiten und Rufe, auf die das Publikum antwortet. Mirage achtet auf den Zusammenhang („kein Geld“, Redewendungen, traurige Songs, wiederholte Refrains) und reagiert deshalb seltener, aber passender. Derbe Texte erscheinen nie als Text, sie bekommen nur Licht und Stimmung; die Einstellung *Derbe Texte* bietet *Licht & Stimmung*, *Nur Farbe* oder *Ignorieren* (und ist aus, solange Spotifys Filter für explizite Inhalte an ist).
- **17 Orte** – Club, Lagerhalle, Festival, Stadion, Strand, Wohnzimmer, Dachterrasse, Kathedrale, Jazz-Bar, Waldbühne, Konzertsaal, Gewölbekeller, Weltall, Neon-Straße, Pub, Skihütte und Wüstennacht.
- **Ein Publikum, das mittanzt** – Sprünge auf dem Schlag, Hände hoch im Refrain, Feuerzeuge bei Balladen. Ausschalten kannst du es mit *Publikum zeigen* im Menü **Mehr**; die Reaktionen der Gäste steigen dann vom unteren Rand auf.
- **Weiches Licht** – Effekte blenden ein, statt hart zu starten, der Licht-Wischer gleitet über zwei Schläge, Leuchten zeigen keine Streifen, und die Bildrate richtet sich nach deinem Bildschirm.
- **Instrumente bekommen ihren Moment** – nennen die Song-Credits Trompete, Saxofon, Gitarre, Klavier, Streicher, Chor und ein paar mehr, bekommt das Instrument einen eigenen Effekt. Außerdem hört Mirage die 30-s-Hörprobe des Songs (nur gerechnet, nie abgespielt): Kick, 808, Hi-Hats, Gitarren, Klavier, Streicher, Flächen und Soundeffekte wie Riser, Einschläge, Stopps oder Sirenen bekommen eigenes Licht – nur wenn Mirage sicher ist.
- **Jedes Genre mit eigener Lichtsprache** – Phonk bekommt dunkelroten Dunst und VHS-Körnung, Techno harte weiße Schläge mit langen dunklen Lücken, Amapiano eine warme Lichtwelle, die durch den Raum rollt, Hyperpop einen blitzkurzen Farbversatz beim Drop, K-Pop ein Lichtermeer aus Handys, Lo-Fi Lampenlicht in halbem Tempo.
- **Eine Bühne mit Tiefe** – Lichtstrahlen mit hellem Kern und Dunst-Schein, hintere Publikumsreihen, die im Nebel verschwinden, LED-Wände und ein leuchtender Horizont in den Farben des Covers, ein gemalter Mond in der Wüste und ein seitlich beleuchteter Planet im Weltall.
- **Liedtext, der im Takt bleibt** – Text ohne Zeitangaben stünde still, während die Musik läuft, deshalb blendet Party ihn aus (*Liedtext ohne Takt in Party zeigen* holt ihn zurück).
- **Fünf Stärken** von *Sanft* bis *Wahnsinn*. Das Bild bleibt ruhig – nur wenn ein Refrain oder Drop beginnt, gleitet es ein kleines Stück näher und ruht danach mindestens eine halbe Minute (*Ruhige Bildausschnitte*, abschaltbar).

**3D-Tiefe (Beta)** – aus, bis du sie einschaltest, unter *Mirage-Einstellungen → Party-Modus* oder mit der Kachel *3D-Tiefe* im Menü **Mehr**. Die Bühne zerfällt in Ebenen – Himmel, Licht, Kulisse, Dunst und jede Reihe des Publikums –, und eine Kamera fährt mit der Musik hindurch: langsam in der Strophe, näher beim Aufbau, ein Schwung über die Köpfe beim Drop, neue Blickwinkel bei großen Wechseln. Vorne schaust du Gästen mit erhobenem Handy über die Schulter, eine Discokugel verteilt Lichtpunkte im Raum, und Konfetti fliegt in echter Tiefe. Der Raum antwortet dem Song: Beim Drop rollt eine Druckwelle von der Bühne zur Kamera und die Reihen springen nacheinander, im Refrain laufen Lichtwellen im Takt nach vorn, beim Aufbau rücken die Lichtkegel näher. Und er antwortet dir: Der Blick neigt sich sanft zum Mauszeiger, ein Klick lässt die Gäste drumherum jubeln, gedrückt halten holt einen Verfolger-Spot aus dem Rig. Zieh auf dem leeren Hintergrund, um dich umzusehen, scroll, um näher heranzugehen, Doppelklick führt zurück. In Ruhe sieht alles genau aus wie die flache Bühne.

**Erwachsenen-Modus (ab 18)** – aus, bis du ihn unter *Mirage-Einstellungen → Party-Modus* einschaltest, und nur nachdem du bestätigt hast, dass du mindestens 18 bist. Dann antwortet die Lichtshow auch auf gesungene Wörter zu Waffen, Explosionen, Polizei, Sex, Geld, Alkohol und mehr – nur mit Licht, Dunst und Kamera: ein Mündungsblitz bei „shot“, Rot und Blau bei „police“, goldenes Funkeln bei Geld. Keine Bilder, kein Blut, keine Nacktheit. Schimpfwörter werden nicht zensiert, und Wörter, die der Liedtext schon maskiert (etwa „f\*\*k“), schreibt Mirage nur dann aus, wenn sicher ist, welches Wort gemeint ist. Ein sorgfältig ausgewählter Wortschatz in sechs Sprachen ist eingebaut; dazu kannst du *Eigene Wörter* anlegen, die nur auf deinem Computer bleiben und nie in exportierten Einstellungen landen. Einträge, die Gruppen herabsetzen, werden nie angenommen.

<p align="center"><img src="assets/shots/venues-de.jpg" alt="Sechs der Orte: Club, Lagerhalle, Festival, Stadion, Strand und Wohnzimmer" width="100%"></p>
<p align="center"><img src="assets/shots/instruments-de.jpg" alt="Instrument-Effekte für Bläser, Saxofon, E-Gitarre, Klavier, Streicher und Chor" width="100%"></p>

<details>
<summary><b>Alle 336 Stile in 17 Familien</b></summary>

| Familie | Stile |
|---|---|
| Elektronisch (54) | Rave · EDM & Big Room · Electro House · Progressive House · Future & Slap House · House · Deep House · Tropical House · Tech House · Bass House · Acid House · Chicago & Classic House · French House · Nu-Disco · UK Garage · Jersey Club · Techno · Minimal & Microhouse · Detroit Techno · Dub Techno · Melodic Techno · Hard Techno · EBM & Industrial Dance · Trance · Progressive Trance · Uplifting & Vocal Trance · Psytrance · Drum & Bass · Liquid Drum & Bass · Neurofunk · Jungle · Breakbeat · Footwork & Juke · Electro & Miami Bass · Dubstep · Festival Trap · Future Bass · Moombahton · Hardstyle · Gabber & Hardcore · Happy Hardcore · Eurodance · Eurobeat · Hands Up · Italo Disco · Synthwave · Darksynth · Vaporwave · Hyperpop · Chiptune & 8-Bit · Electro Swing · Breakcore · Deep Tech · Uptempo & Terrorcore |
| Hip-Hop & R&B (30) | Hip-Hop · Boom Bap · Gangsta- & Hardcore-Rap · West Coast & G-Funk · Southern Hip-Hop & Crunk · Alternativer & Underground-Hip-Hop · Trap · Pop-Rap & Melodic Rap · Cloud Rap · Drill · Phonk · UK-Rap · Grime · Deutschrap · Französischer Rap · Italienischer Rap · Spanischer Rap · Russischer Rap · Türkischer Rap · Arabischer & Maghreb-Rap · Brasilianischer Hip-Hop & Trap · R&B · Alternative R&B · New Jack Swing · Soul & Funk · Neo-Soul · Northern & Classic Soul · Funk · Hyphy & Bay-Area-Rap · Jerk |
| Rock (31) | Rock · Classic Rock · Rock ’n’ Roll & Rockabilly · Hard Rock · Glam Rock · Blues Rock · Southern Rock · Psychedelic Rock · Stoner & Desert Rock · Progressive & Art Rock · Krautrock · Surf Rock · Garage Rock · Alternative · Grunge · Indie · Britpop & UK-Indie · Shoegaze & Dream Pop · Post-Punk & Darkwave · Post-Rock · Folk Rock · Soft Rock & Yacht Rock · Deutschrock · Punk · Pop-Punk · Hardcore Punk · Post-Hardcore & Screamo · Emo · Oi! & Streetpunk · Riot Grrrl · Slowcore & Sadcore |
| Metal (17) | Metal · Heavy Metal & NWOBHM · Thrash Metal · Glam & Hair Metal · Power Metal · Symphonic & Gothic Metal · Progressive Metal & Djent · Doom & Sludge · Death Metal · Black Metal · Grindcore & Powerviolence · Groove & Alternative Metal · Metalcore · Deathcore · Nu Metal & Rap Metal · Industrial Metal & NDH · Folk & Viking Metal |
| Pop (11) | Pop · Dance-Pop · Electropop · Synth-Pop & New Wave · Teenie-Pop & Boybands · Pop-Rock & Power-Pop · Indie-Pop & Bedroom-Pop · Art-Pop & Chamber-Pop · Disco & Funk · Ballade · Musical |
| Asien (34) | K-Pop · K-Indie · K-Rock · K-Hip-Hop · K-R&B · Trot · J-Pop & Anime · J-Rock & Visual Kei · J-Hip-Hop · Anime & Anisong · Vocaloid & Utaite · City Pop · Shibuya-kei · Enka & Kayōkyoku · Traditionelle japanische Musik · C-Pop · Mandopop · Cantopop · Chinesischer Hip-Hop · Traditionelle chinesische Musik · T-Pop · Luk Thung & Mor Lam · V-Pop · OPM & P-Pop · Dangdut & Indo-Pop · Gamelan & südostasiatische Tradition · Bollywood · Südindische Filmmusik · Punjabi & Bhangra · Desi-Hip-Hop · Hindustanische Klassik · Karnatische Klassik · Qawwali & Sufi · Bhojpuri |
| Lateinamerika (33) | Latin · Latin-Pop · Reggaeton · Latin Trap · Dembow · Bachata · Merengue · Salsa & Tropical · Son & Trova (Kuba) · Bolero & Balada · Cumbia · Vallenato · Tango · Mariachi & Ranchera · Regional Mexican · Banda · Norteño & Tejano · Corridos & Sierreño · Rock en Español · Anden-Musik & Folklore · Brasilianisch · Samba · Pagode · Axé & Frevo · Forró & Piseiro · Sertanejo · Funk Carioca & Baile Funk · MPB · Bossa Nova · Cuarteto · Mambo & Boogaloo · Tecnobrega · Champeta |
| Afrika & Karibik (25) | Afrobeats · Afrobeat & Afro-Funk · Highlife & Hiplife · Amapiano · Gqom · Afro House · Bongo Flava & Ostafrika · Soukous & kongolesische Rumba · Kuduro · Kizomba & Semba · Desert Blues · Reggae · Roots Reggae & Lovers Rock · Dub · Rocksteady · Ska · Dancehall · Soca · Calypso & Steelpan · Zouk · Kompa · Shatta · Ragga · Jùjú & Fuji · Mbalax |
| Naher Osten & Nordafrika (14) | Arabisch · Arabischer Pop · Khaleeji · Tarab & arabische Klassik · Raï · Gnawa & Chaabi · Dabke · Mahraganat & Shaabi · Türkischer Pop · Arabesk & türkische Volksmusik · Anatolischer Rock · Persischer Pop · Persische Klassik · Mizrahi & israelischer Pop |
| Europa (19) | Schlager · Après-Ski & Ballermann · Volksmusik & Alpenländisches · Polka & Blasmusik · Karneval & Levenslied · Deutschpop & NDW · Chanson & Variété · Canzone & Italo-Pop · Europop & Eurovision · Disco Polo · Russischer Pop & Estrada · Griechisch: Laïko & Rebetiko · Fado · Flamenco · Balkan · Turbo-Folk · Chalga & Manele · Klezmer · Irisch & keltisch · Nordischer Folk |
| Country & Folk (10) | Country & Folk · Klassischer & Outlaw-Country · Country-Pop · Country-Rock & Red Dirt · Americana & Alt-Country · Bluegrass & Old-Time · Cajun & Zydeco · Folk · Indie-Folk & Folk-Pop · Akustik |
| Jazz & Blues (17) | Jazz · New Orleans & Dixieland · Swing & Big Band · Bebop & Hard Bop · Cool & West Coast Jazz · Modal & Spiritual Jazz · Free & Avantgarde-Jazz · Vocal Jazz & Standards · Latin Jazz · Gypsy-Jazz (Manouche) · Jazz-Fusion & Jazz-Funk · Acid Jazz · Nu Jazz & UK-Jazz · Smooth Jazz · Blues · Delta & Acoustic Blues · Electric & Chicago Blues |
| Gospel & Spirituelles (7) | Gospel · Christlicher Pop & CCM · Worship & Lobpreis · Christlicher Rock & Metal · Christlicher Hip-Hop · Bhajan · Kirtan & Mantra · Nasheed & islamische Musik |
| Klassik & Filmmusik (12) | Klassik · Barock & Alte Musik · Wiener Klassik · Romantik · Oper & Operette · Chor & geistliche Musik · Kammermusik · Orchester & Sinfonik · Minimal Music · Neue Musik · Film & Epik · Videospielmusik |
| Ruhig & klassisch (10) | Chill · Lo-Fi · Downtempo & Chillout · Trip-Hop · Easy Listening & Lounge · Ambient · New Age & Heilmusik · Meditation & Yoga · Schlaf & Naturklänge · Neoklassik |
| Experimentell (6) | Experimentell & Avantgarde · IDM & Glitch · Industrial & Power Electronics · Noise & Noise-Rock · Dark Ambient & Drone · Dungeon Synth |
| Kinder, Feiertage & Gesprochenes (6) | Weihnachten · Halloween · Kindermusik · Disney & Familienfilm · Comedy & Spaßlieder · Wortbeitrag & Podcast |
</details>

## 🎉 Party mit Freunden

<p align="center"><img src="assets/shots/phone-de.png" alt="Die Handy-Seite, die Gäste sehen: Warteseite und laufende Party" width="70%"></p>

Deine Gäste machen mit dem Handy mit. **Keine App, kein Konto** – WLAN oder mobile Daten reichen.

1. Schalte unter **Mirage-Einstellungen → Party-Modus** **Handys mitleuchten lassen** ein.
2. Öffne den Party-Modus (<kbd>Strg</kbd>+<kbd>Umschalt</kbd>+<kbd>M</kbd>, dann <kbd>5</kbd>) und klick oben auf den **QR-Code**-Knopf.
3. Die Gäste scannen den Code mit der Handykamera, wählen **Namen und Farbe** – fertig.

**Was Gäste am Handy machen können**

- 💡 **Mitleuchten** – das Handy blinkt in den Farben des Songs; als *Lichtwelle* leuchten die Handys nacheinander.
- 🎤 **Mitsingen** – die aktuelle Liedzeile, groß und gut lesbar.
- 🎵 **Songs wünschen** – suchen wie in Spotify oder einen Spotify-Link einfügen; die anderen stimmen ab. Du entscheidest, was läuft, oder Songs kommen ab genug Stimmen von selbst in die Warteschlange.
- 🔥 **Reaktionen schicken** – Emojis steigen leise am Rand des großen Bildschirms auf.
- 📸 **Foto-Wand** (aus, bis du sie einschaltest) – Gäste schicken ein Foto; es erscheint erst, wenn du es freigibst.
- 📱 Die Handy-Seite spricht **14 Sprachen** und lässt sich wie eine App auf den Startbildschirm legen. Android-Handys vibrieren im Takt.

**Zwei extra QR-Codes, nur für dich**

- **Fernbedienung für dein Handy** (in den Party-Einstellungen): Wiedergabe, Lautstärke, Lichtstärke, Ort und Spiele vom Sofa aus.
- **Spielleitung am Handy** (im Spiele-Feld): Spiele starten, überspringen und beenden, Punkte korrigieren. Gäste können das nicht.

### 26 Partyspiele

Klick im Party-Modus auf den **Spiele**-Knopf. Der große Bildschirm zeigt Fragen und Punkte, alle antworten am eigenen Handy.
Spielt allein, gegeneinander oder in **2 bis 4 Teams**, oder als **Turnier** aus 3 bis 6 Spielen mit Siegertreppchen.

| | Ein paar Lieblinge |
|:-:|---|
| 🎶 | **Karaoke** – einer singt, sein Handy gibt Punkte für Timing, Töne und Dabeisein. Die Aufnahme verlässt das Handy nie. |
| 🎱 | **Musik-Bingo** – jedes Handy bekommt eine eigene Karte mit Songtiteln. |
| 🖼️ | **Cover-Rätsel** – ein verpixeltes Albumcover wird langsam scharf. Wer erkennt es zuerst? |
| ⚔️ | **Song-Duell** – der Raum stimmt ab, welcher von zwei Songs bleibt. |
| 📅 | **Älter oder jünger?** – welcher von zwei Songs ist zuerst erschienen? |

<details>
<summary><b>Alle 26 Spiele</b></summary>

- **Musik-Quiz:** Wer singt hier? · Wie heißt der Song? · Intro-Blitz · Liedtext-Lücken · Nächste Zeile · Echt oder Fake? · Beat-Treffer · Älter oder jünger? · Cover-Rätsel · Song-Duell
- **Schnelle Finger:** Musik-Stopp · Schnellster Finger · Tipp-Rennen · Tanz-Battle · Heiße Kartoffel
- **Party:** Wer würde am ehesten …? · Sing weiter · Karaoke · Turnier · Musik-Bingo · Glücksrad
- **Trinkspiele (ab 18, nur wenn ihr Lust habt; Wasser zählt auch):** Ich hab noch nie · Schluck-Quiz · Wort-Alarm · Wer würde … (Schluck-Ausgabe) · Schluck-Rad

Quizze gibt es leicht, normal oder schwer, mit Jahrzehnt-Filter oder einer deiner Playlists, und wer später kommt, kann noch einsteigen und behält seine Punkte.
**Keine Handys?** Zahlentasten antworten, <kbd>Leertaste</kbd> ist der Buzzer, <kbd>Enter</kbd> startet. Nach einem Spiel kannst du die Rangliste als Bild speichern.
</details>

**Mehr für die Party:** im Menü **Mehr** (<kbd>O</kbd>) ein DJ-Feld, das deine Warteschlange so sortiert, dass die Stimmung fließt, Gäste aus deinem Spotify Jam tanzen im Publikum, Konfetti auf <kbd>C</kbd>, und ein Rückblick auf den Abend, den du als Playlist speichern kannst.

## 💡 Overlay-App

<p align="center"><img src="assets/overlay.svg" alt="Overlay-Stile: Island, Card, Banner und Minimal" width="100%"></p>

Eine kleine kostenlose Zusatz-App. Sie zeigt den laufenden Song **über allen Fenstern**, auch beim Arbeiten oder Spielen, und verbindet Mirage mit den Lampen in deinem Zimmer.

| Windows | Mac | Linux |
|:-:|:-:|:-:|
| [**⬇ Mirage-Overlay-Setup.exe**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage-Overlay-Setup.exe) | [**⬇ Mirage-Overlay.dmg**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage-Overlay.dmg) | [**⬇ AppImage**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage-Overlay.AppImage) · [**⬇ .deb**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage-Overlay.deb) |
| Doppelklick zum Installieren. Sie sitzt dann neben der Uhr. | In *Programme* ziehen. | AppImage ausführbar machen oder die .deb öffnen. |

- 🪟 **Song-Einblendungen** in acht Stilen, auf dem Bildschirm und an der Stelle, die du magst.
- 💡 **Die Lampen im Zimmer tanzen mit** – Philips Hue (mit einem neuen, noch experimentellen schnellen Modus für *Hue Entertainment*), WLED, Govee, Nanoleaf, LIFX, Yeelight, Home Assistant, OpenRGB und Razer Chroma. Beim ersten Start sucht die App deine Lampen für dich. Du kannst eine Höchst-Helligkeit festlegen und das Timing je Lampe feinjustieren. Die Passwörter deiner Lampen werden verschlüsselt gespeichert.
- 📺 **Party auf dem Fernseher** – schick die Party an Chromecast, Google TV oder einen Smart-TV.
- 🌈 **Kantenlicht** – die Ränder deines Bildschirms leuchten im Takt.
- 🛠️ **Repariert Mirage für dich** – nach einem Spotify-Update bietet das Menü der App (neben der Uhr, am Mac oben in der Menüleiste) *Theme in Spotify reparieren* an, und sie sagt dir, wenn eine neue Mirage-Version bereitsteht.
- 🎛️ **Stream Deck** – [⬇ Mirage.streamDeckPlugin](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage.streamDeckPlugin) legt Abspielen, Weiter, Like und Party-Modus auf Tasten. Für Streamer gibt es außerdem eine Quelle für OBS.

> **Windows meldet „Der Computer wurde durch Windows geschützt“?** Die App ist noch nicht signiert ([warum](CODE_SIGNING.md)). Klick auf *Weitere Informationen → Trotzdem ausführen*.
>
> **Der Mac sagt, die App kann nicht geöffnet werden?** Rechtsklick auf die App → *Öffnen* → *Öffnen*.

## ⚙️ Einstellungen kurz erklärt

Öffne Spotifys **Einstellungen** (dein Bild oben rechts **→ Einstellungen**) und wähle oben den Reiter **Mirage-Einstellungen**. Auf der Vollbild-Bühne öffnet **Alle Einstellungen …** im Menü **Mehr** sie direkt über der Bühne, gleich beim passenden Bereich. Eine Leiste links ist gegliedert in *Aussehen* (Farben & Schrift, Cover & Hintergrund), *Immersiv-Modus* (Liedtext, Visualizer & Videos), *Party-Modus* (Bühne & Licht, Momente & Wörter, Gäste & Handys) und *Mirage* (Extras, Teilen, sichern & Hilfe); unter *Start* stehen die Presets, Sicherheit & Komfort und die Bildrate. Optionen, die von einem Schalter abhängen, erscheinen erst, wenn er an ist. Die Suche findet jede Einstellung auf jeder Seite, und **Von dir geändert** zeigt nur, was du gegenüber dem Standard verstellt hast. Jede Einstellung steht an genau einer Stelle, und jede Karte lässt sich einzeln zurücksetzen.

- **Aussehen & Leistung** – *Automatisch* (Standard bei neuen Installationen) misst deinen Computer einmal, in etwa einer Sekunde, und wählt Glas, Lichtstaub, Bewegung und den Rest selbst; im Betrieb passt es sich sanft an, nie mitten im Song. Eine Zeile nennt die Stufe und den Grund, und was du selbst einstellst, hat Vorrang. Oder wähl mit einem Klick *Voll*, *Ausgewogen*, *Leicht* oder *Ruhig*.
- **Energiesparen** – *Im Akkubetrieb*, *Immer* oder *Aus*: Mirage zeichnet weniger Bilder und Pixel und spart Strom.
- **Sicherheit & Komfort** – **Keine Blitze** für empfindliche Augen: kein Stroboskop, kein blendendes Licht, keine plötzlichen Blitze, auch nicht auf den Handys der Gäste und bei den Lampen im Raum. Schaltet sich von selbst ein, wenn dein Computer auf „Bewegung reduzieren“ steht. Daneben ist der Schalter **Ruhig** eine Abkürzung zum Preset *Ruhig* (keine Bewegung im Hintergrund, keine Funken, kein Kippen, keine Canvas-Videos); aus führt zurück zum Preset davor.
- **Ausgegraute Schalter** – ein Schalter, den *Keine Blitze* oder *Ruhig* stilllegt, zeigt „Aus wegen …“; ein Klick springt zur Ursache.
- **Liedtext** – der verspielte Stil bei *Jedem Song* oder *Nur wo er glänzt*, *Stil nach Genre* und die *Mitsing-Hilfe* (*Aus*, *Nur Party* oder *Überall*).
- **Party-Modus** – geordnet nach *Licht & Effekte*, *Momente*, *Publikum & Jam*, *Handys & Teilen* und *Bildschirm & Bedienung*, mit einem Schalter oder einer Wahl pro Idee: *Bühnenlicht*, *Blitze* (*Aus*, *Sanft*, *Voll*), *Bühneneffekte*, *Kamera* (*Still*, *Ruhig*, *Lebhaft*), *Songwechsel*, *Drama am Drop* und mehr. Dazu die *3D-Tiefe* (Beta) mit ihrer *3D-Kamera* (*Musik*, *Ruhig* oder *Von Hand*), *Liedtext ohne Takt in Party zeigen* und der *Erwachsenen-Modus (ab 18)*. 3D-Tiefe, Text ohne Takt und Erwachsenen-Modus sind aus, bis du sie einschaltest.
- **Menü „Mehr“** – der **⋯**-Knopf auf der Vollbild-Bühne. Oben Schnellschalter als Kacheln (Canvas-Video, Publikum, Konfetti, Übersetzung, verspielter Stil, 3D-Tiefe, Datum der Uhr – je nach Ansicht), darunter *Dieser Song* (Song-Menü, Liedtext-Fassung und -Timing), *Party* (DJ, Abstimmung, anderer Bildschirm, erkannter Stil), *Wiedergabe* in Party und Uhr (Lautstärke, Warteschlange, Geräte, Schlaf-Timer), *Aussehen & Leistung* (Presets, Energiesparen, Keine Blitze – <kbd>O</kbd> öffnet es direkt) und *Alle Einstellungen …*.
- **Licht und Liedtext zu früh oder zu spät?** Drück sechsmal <kbd>T</kbd> im Takt. Mirage misst die Verzögerung deiner Lautsprecher (Bluetooth bringt etwas mit). Bei Songs, deren Takt Mirage nur schätzt, setzen dieselben Taps das Tempo.

<details>
<summary><b>Party-Einstellungen ansehen</b></summary>
<p align="center"><img src="assets/shots/settings-de.jpg" alt="Party-Einstellungen: Stil, Stärke, Ort, Licht und Effekte" width="80%"></p>
</details>

## 🔧 Hilfe nach einem Spotify-Update

Spotify aktualisiert sich alle paar Wochen selbst. Manchmal ist Mirage danach weg, oder Spotify bleibt schwarz. **Kaputt ist nichts** – Spicetify muss nur neu eingerichtet werden.

1. **Kleine Probleme behebt Mirage oft selbst.** Es lädt kleine Reparaturen für neue Spotify-Versionen (abschaltbar unter *Nach Spotify-Updates selbst reparieren*).
2. **Du hast die Overlay-App?** Klick auf ihr Symbol (neben der Uhr, am Mac in der Menüleiste) → **Theme in Spotify reparieren**.
3. **Windows mit einem Klick:** [**⬇ fix-spicetify.cmd**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/fix-spicetify.cmd) herunterladen und doppelklicken ([was drinsteht](tools/fix-spicetify.cmd)). Es schließt Spotify, repariert Spicetify, bringt Mirage zurück und öffnet Spotify wieder. Deine Einstellungen bleiben.
4. **Mac, Linux oder von Hand:** diese zwei Zeilen ins Terminal oder in PowerShell einfügen:

   ```bash
   spicetify upgrade
   spicetify restore backup apply
   ```

Immer noch kaputt? Direkt nach einem großen Spotify-Update braucht Spicetify manchmal ein paar Tage. Sieht Mirage selbst seltsam aus, sag uns Bescheid über das [Fehlerformular für Spotify-Updates](https://github.com/Passimoritz/spicetify-mirage/issues/new/choose).

## 🔒 Datenschutz in einfachen Worten

- **Kein Konto, kein Tracking, keine Werbung.** Mirage hat keinen eigenen Server.
- **Bleibt auf deinem Computer:** deine Einstellungen, gespeicherte Liedtexte, was Mirage zu deinen lokalen Dateien gefunden hat, deine eigene Wortliste für den Erwachsenen-Modus (wird nie exportiert) und die Passwörter deiner Lampen (verschlüsselt).
- **Nur Song-Angaben verlassen deinen Computer**, nie, wer du bist: Um Liedtexte zu finden und zu vergleichen, fragt Mirage freie Liedtext-Sammlungen (LRCLIB, NetEase, Kugou, lyrics.ovh) gleichzeitig mit Spotify; hat Spotify für einen Song kein Tempo oder keinen Stil, fragt es Deezer, Apples iTunes-Suche und MusicBrainz. Zu eigenen lokalen Dateien sucht es denselben Song bei Spotify, iTunes und Deezer, um Cover, Genre und Taktdaten zu ergänzen; das Coverbild lädt dann vom Bildserver von Spotify, Apple oder Deezer. Geschickt werden nur Angaben wie Titel und Künstler. Diese Abfragen kannst du abschalten (für lokale Dateien: *Lokale Dateien online ergänzen* unter *System*).
- **Übersetzung** (aus, bis du sie einschaltest) nimmt Spotifys eigene Übersetzung, wenn es eine gibt; sonst schickt sie Liedzeilen an Google Übersetzer.
- **Handys auf der Party** (aus, bis du es einschaltest): alles ist Ende-zu-Ende verschlüsselt – niemand außer deinen Gästen kann es lesen, nicht einmal der Vermittlungsdienst, der es weiterreicht. Der Schlüssel steckt nur im QR-Code. Es funktioniert nur, solange der Party-Modus läuft, und verfällt 10 Minuten danach.
- **Karaoke:** der Gesang wird auf dem Handy des Sängers bewertet. Die Aufnahme verlässt es nie.
- **Foto-Wand:** aus, bis du sie einschaltest. Standort und versteckte Foto-Daten werden schon auf dem Handy entfernt, nichts erscheint ohne dein OK, und nichts wird gespeichert – nach der Party sind die Fotos weg.
- **Overlay-App:** spricht mit Mirage nur auf deinem eigenen Computer, steuert Lampen nur in deinem eigenen Heimnetz und fragt bei GitHub nach Updates (abschaltbar). Mehr in der [Datenschutzerklärung](CODE_SIGNING.md#privacy-policy) (Englisch).

## ❓ Fragen und Antworten

<details>
<summary><b>Kostet Mirage etwas?</b></summary>

Nein, Mirage ist komplett kostenlos und quelloffen.
</details>

<details>
<summary><b>Nach einem Spotify-Update ist Mirage weg.</b></summary>

Das ist normal. Folge der [Hilfe nach einem Spotify-Update](#-hilfe-nach-einem-spotify-update).
</details>

<details>
<summary><b>Der Party-Modus erkennt den falschen Musikstil.</b></summary>

Für einen Künstler: öffne im Party-Modus das Menü **Mehr** (<kbd>O</kbd>) – dort steht der erkannte Stil – und wähl *Für diesen Künstler immer …*. Für alles: wähl ihn unter **Mirage-Einstellungen → Party-Modus → Stil**. Die Liste hat ein Suchfeld.
</details>

<details>
<summary><b>Der Liedtext ist nicht synchron.</b></summary>

Nimm *Früher* / *Später* in der Liedtext-Leiste oder im Menü **Mehr** – jeder Klick verschiebt den Text um 0,25 s, nur für diesen Song. Hat Mirage ihn falsch verschoben, öffne *Fassung wählen* und klick auf *Automatische Verschiebung zurücknehmen*; *Neu suchen* fragt alle Quellen noch einmal. Sind Licht und Liedtext bei jedem Song zu spät, drück sechsmal <kbd>T</kbd> im Takt, um deine Lautsprecher zu messen.
</details>

<details>
<summary><b>Mein Laptop wird warm oder der Lüfter ist laut.</b></summary>

Drück auf der Vollbild-Bühne <kbd>O</kbd> und wähl unter *Aussehen & Leistung* *Leicht* oder *Ruhig*, oder stell Energiesparen auf *Immer*.
</details>

<details>
<summary><b>Die Handy-Seite zeigt „keine Verbindung“.</b></summary>

Das Handy braucht Internet. Ein VPN oder Werbeblocker auf dem Handy kann die Verbindung blockieren. Die Seite wartet, bis der Party-Modus in Spotify läuft.
</details>

<details>
<summary><b>Geht das auch mit dem iPhone?</b></summary>

Ja. iPhones lassen Websites nicht vibrieren, deshalb gibt es dort auf Wunsch ein leises Klicken im Takt.
</details>

## ⌨️ Tastenkürzel

| Taste | Was sie tut |
|---|---|
| <kbd>Strg</kbd>+<kbd>Umschalt</kbd>+<kbd>M</kbd> | Vollbild-Bühne öffnen oder schließen |
| <kbd>1</kbd> … <kbd>6</kbd> | Cover · Liedtext · Visualizer · Mix · Party · Uhr |
| <kbd>0</kbd> | automatische Ansicht an / aus |
| <kbd>Leertaste</kbd> | Abspielen / Pause |
| <kbd>O</kbd> | Menü **Mehr**: dieser Song, diese Ansicht, Party, Aussehen & Leistung |
| <kbd>?</kbd> | alle Tastenkürzel zeigen |

<details>
<summary><b>Alle Tastenkürzel auf der Vollbild-Bühne</b></summary>

| Taste | Was sie tut |
|---|---|
| <kbd>N</kbd> · <kbd>P</kbd> | nächster · vorheriger Song |
| <kbd>←</kbd> <kbd>→</kbd> | 5 Sekunden springen |
| <kbd>↑</kbd> <kbd>↓</kbd> | Lautstärke |
| <kbd>L</kbd> · <kbd>S</kbd> · <kbd>R</kbd> · <kbd>Q</kbd> | Like · Zufall · Wiederholen · Als Nächstes |
| <kbd>F</kbd> oder <kbd>F11</kbd> | Vollbild |
| <kbd>M</kbd>, <kbd>Umschalt</kbd>+<kbd>F10</kbd>, die Menütaste oder Rechtsklick | Song-Menü |
| <kbd>A</kbd> | zu Playlist hinzufügen |
| <kbd>Pos1</kbd> · <kbd>Ende</kbd> | erster · letzter Eintrag in Menüs und Ansichten |
| <kbd>C</kbd> | Konfetti (Party) |
| <kbd>T</kbd> (6×, im Takt) | Licht und Liedtext an deine Lautsprecher anpassen; setzt das Tempo, wenn Mirage es nur schätzt |
| <kbd>V</kbd> | verspielter Liedtext an / aus |
| <kbd>E</kbd>, dann <kbd>Enter</kbd> | Liedtext-Timing korrigieren: Enter drücken, wenn die markierte Zeile beginnt, <kbd>⌫</kbd> nimmt zurück |
| <kbd>1</kbd> … <kbd>9</kbd> · <kbd>Leertaste</kbd> | in Spielen: antworten · Buzzer / mitspielen |
| <kbd>Esc</kbd> | schließt zuerst ein offenes Menü, dann das Vollbild, dann die Bühne |
</details>

## ❤️ Danke & Lizenz

Mirage baut auf [Spicetify](https://spicetify.app) auf. Liedtexte kommen von Spotify, [LRCLIB](https://lrclib.net), NetEase, Kugou, lyrics.ovh und der [AMLL](https://github.com/amll-dev/amll-ttml-db)-Sammlung; Song-Angaben von Deezer, Apples iTunes-Suche und [MusicBrainz](https://musicbrainz.org). Danke!

Ideen und Fragen sind in den [Discussions](https://github.com/Passimoritz/spicetify-mirage/discussions) willkommen. Du willst mitbauen? Siehe [CONTRIBUTING.md](CONTRIBUTING.md) (Englisch) und das [Changelog](CHANGELOG.md).

MIT-Lizenz © Passimoritz – frei nutzen, teilen und verändern.
