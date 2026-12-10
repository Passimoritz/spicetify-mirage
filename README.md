<p align="center">
  <img src="assets/hero.svg" alt="Mirage – a living theme for Spotify" width="100%">
</p>

<p align="center">
  <b>English</b> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <a href="#-install-in-2-minutes"><img alt="Spicetify" src="https://img.shields.io/badge/Spicetify-2.40%2B-b69cff?style=for-the-badge&labelColor=12101c"></a>
  <a href="https://github.com/Passimoritz/spicetify-mirage/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/Passimoritz/spicetify-mirage?style=for-the-badge&labelColor=12101c&color=7c5cff"></a>
  <img alt="Languages" src="https://img.shields.io/badge/languages-14-4fe3ff?style=for-the-badge&labelColor=12101c">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-e6deff?style=for-the-badge&labelColor=12101c">
</p>

<h3 align="center">Mirage paints Spotify in the colours of your music<br>and turns your screen into a stage with karaoke, a light show and party games.</h3>

<p align="center">
  <a href="#-install-in-2-minutes"><img alt="Install" src="https://img.shields.io/badge/Install-in_2_minutes-7c5cff?style=for-the-badge&labelColor=12101c"></a>
  <a href="#-what-mirage-can-do"><img alt="What it can do" src="https://img.shields.io/badge/What_it-can_do-4fe3ff?style=for-the-badge&labelColor=12101c"></a>
  <a href="#-party-with-friends"><img alt="Party with friends" src="https://img.shields.io/badge/Party-with_friends-ff6fb5?style=for-the-badge&labelColor=12101c"></a>
</p>

<p align="center">
  <img src="assets/clips/edm.webp" alt="Party mode: an EDM festival with moving lights, beams and a crowd jumping on the drop" width="100%">
</p>

<p align="center"><a href="https://passimoritz.github.io/spicetify-mirage/"><b>▶ Try the colours in your browser</b></a> – nothing to install.</p>

---

## 📦 Install in 2 minutes

**Before you start:** you need the normal Spotify app for your computer from [spotify.com/download](https://www.spotify.com/download/). Open it once and log in.
On Windows, the Microsoft Store version does not work. On Linux, the Snap version does not work.

Mirage uses **Spicetify** (a free tool that lets Spotify load themes). The installer sets it up for you if you don't have it yet.

### Windows

1. Press the **Windows key**, type **PowerShell** and open it (the normal one, not "as administrator").
2. Copy this line, paste it into the blue window (right-click pastes) and press **Enter**:

   ```powershell
   iwr -useb https://raw.githubusercontent.com/Passimoritz/spicetify-mirage/main/install.ps1 | iex
   ```

3. Wait about a minute. Spotify closes and opens again by itself.
4. When you see **"Mirage is installed."** in green, you're done.

### Mac and Linux

1. Open the **Terminal** (Mac: press <kbd>Cmd</kbd>+<kbd>Space</kbd>, type *Terminal*, press Enter).
2. Copy this line, paste it and press **Enter**:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/Passimoritz/spicetify-mirage/main/install.sh | bash
   ```

3. Wait about a minute. Spotify restarts.
4. When you see **"Mirage is installed."** in green, you're done.

> **Tip:** the installer only does four things: it installs Spicetify if it's missing, copies the Mirage files, switches Spotify to Mirage and restarts Spotify. You can run it again at any time, for example to update Mirage.

**Already use the Spicetify Marketplace?** Open **Marketplace → Themes**, search for **Mirage** and click *Install*.

### Your first steps

- Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> (or the circle button at the top) to open the full-screen stage.
- All settings are in Spotify's own **Settings** (your picture, top right **→ Settings**), on the **Mirage settings** tab.

<details>
<summary><b>Something went wrong during installation</b></summary>

- **"You are using the Microsoft Store version of Spotify"** – uninstall it, get Spotify from [spotify.com](https://www.spotify.com/download/windows/), open it once, then run the line again.
- **"Spotify is installed as a Snap"** (Linux) – same idea: remove the Snap and install Spotify from spotify.com or Flathub.
- **"spicetify apply failed"** – this usually happens right after a Spotify update. See [Help after a Spotify update](#-help-something-looks-wrong-after-a-spotify-update).
- **"not on the PATH yet"** – close the window, open a new one and paste the line again.
- **Linux: no permission for Spotify's folder** – the installer shows you the exact command to fix this.
- The Mac and Linux installer is new. If it doesn't work for you, follow the [Spicetify guide](https://spicetify.app/docs/getting-started) and then install Mirage from the Marketplace.
</details>

<details>
<summary><b>Remove Mirage</b></summary>

To pick another theme, use **Marketplace → Themes**. To put Spotify back exactly as it was, run this in PowerShell or the Terminal:

```bash
spicetify restore
```
</details>

## ✨ What Mirage can do

### Spotify in the colours of your music

<p align="center"><img src="assets/shots/playlist.png" alt="A playlist page in Mirage: frosted glass panels in the colours of the album cover" width="100%"></p>

<table>
  <tr>
    <td width="50%"><img src="assets/shots/album.png" alt="An album page in Mirage, the header blends into the glass"></td>
    <td width="50%"><img src="assets/shots/visualizer.png" alt="The visualizer, coloured like the current cover"></td>
  </tr>
  <tr>
    <td align="center"><sub>Every album gets its own colours</sub></td>
    <td align="center"><sub>The visualizer in the colours of the cover</sub></td>
  </tr>
</table>

- **Colours from the cover** – each song repaints buttons, bars and highlights, always easy to read.
- **A living background** – the cover drifts behind the glass and breathes with the beat.
- **Cover, CD or record** – show the cover as it is, as a spinning CD or as a record with the album art as its label – or as a plain disc without the album art; in the player bar, and for the big cover in the full-screen stage if you like. It slows to a stop when you pause, and the colours still come from the cover.
- **Six colour schemes** – *Mirage* follows the cover; *Obsidian*, *Sakura*, *Abyss* and *Ember* are calm dark ones, *Pearl* is light. Or build your own.

<p align="center"><img src="assets/schemes.svg" alt="The colour schemes Mirage, Obsidian, Sakura, Abyss and Ember" width="100%"></p>

### A full-screen stage

Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>. Switch between six views with <kbd>1</kbd> to <kbd>6</kbd>.

<table>
  <tr>
    <td width="33%"><img src="assets/shots/mode-cover.jpg" alt="Cover view: the big album cover with controls"></td>
    <td width="33%"><img src="assets/shots/mode-lyrics.jpg" alt="Lyrics view: large lyrics in time with the song"></td>
    <td width="33%"><img src="assets/shots/mode-viz.jpg" alt="Visualizer view: light moving to the music"></td>
  </tr>
  <tr>
    <td align="center"><b>1 · Cover</b></td>
    <td align="center"><b>2 · Lyrics</b></td>
    <td align="center"><b>3 · Visualizer</b></td>
  </tr>
  <tr>
    <td><img src="assets/shots/mode-mix.jpg" alt="Mix view: visualizer ring and lyrics together"></td>
    <td><img src="assets/shots/mode-party.jpg" alt="Party view: stage, lights and a crowd"></td>
    <td><img src="assets/clips/karaoke.webp" alt="Karaoke: the words fill with colour syllable by syllable"></td>
  </tr>
  <tr>
    <td align="center"><b>4 · Mix</b></td>
    <td align="center"><b>5 · Party</b></td>
    <td align="center"><b>Karaoke</b> – fills as it's sung</td>
  </tr>
</table>

**6 · Clock** – a calm clock with the current song, for music in the background.

**Or let Mirage choose** – with the **Auto** chip next to the views (or <kbd>0</kbd>), you get lyrics when they are synced, the visualizer for songs without lyrics, the cover for podcasts and audiobooks, and the clock after a long pause. Pick a view yourself and it stays. When the song changes, cover, colours and title flow into the next one in a single smooth move.

- **Lyrics for almost every song** – Mirage asks Spotify and several free lyrics collections at the same time, so lyrics are there within a few seconds. Spotify keeps priority; "no lyrics" is remembered for a week.
- **The timing most versions agree on** – when several synced versions exist, Mirage takes the timing most of them share and drops outliers. Spotify's own timing is only replaced when at least two other sources agree and differ by more than a second.
- **Lined up with the singing** – Mirage shifts lyrics onto the vocals by itself, but carefully: at most about a second, also with spoken or shouted vocals, and you can undo it per song.
- **Karaoke word by word** – the letters fill exactly as they are sung.
- **Playful style** (optional, *Settings → Lyrics*) – the lyrics play like a lyric video. Every line gets its own entrance, picked from the part of the song, its energy, tempo and mood: words rise, drop or slide in from both sides, a key word grows huge, letters ripple, shouts slam in as capitals, fast rap types itself in, ballads glow up, the first chorus line hits hardest and repeated lines change their move. Words react to what they mean, in 45 languages and never when negated: fire flickers, rain drips, cold shivers, a heart beats, "fly" lifts off, "fall" falls, "boom" bursts into letters. Backing vocals sit small beside the line, duet voices each get their own side. With *Calm*, *No flashes* or reduced motion only size, weight and layout change. Choose *Only where it shines* to keep it for songs with real word-by-word timing; <kbd>V</kbd> switches it on and off.
- **Every genre its own handwriting** – in the playful style, rap is set tight with its rhymes picked out, ballads large and soft, rock slanted, metal heavy, electronic on a grid – eight hands in all. Line endings that rhyme share a colour, a held note keeps a soft glow, "baby baby baby" fades out like an echo, ad-libs float small like a second voice, and in the chorus the hook glows huge and faint behind the text like lettering on an LED wall.
- **Sing-along help** – after an intro or a break, a few beat marks count you in and the next line lights up early; long held words get a thin progress line. On in Party, or everywhere if you like.
- **Translation and Latin letters** under the lyrics, if you want them (for example under Korean, Japanese, Chinese, Russian, Greek or Hindi) – for all songs or only this one. When Spotify has its own translation, Mirage uses that first.
- **Lyrics a bit off?** *Earlier* / *Later* in the lyrics bar or the **More** menu moves them by 0.25 s for this song. **Wrong lyrics?** *Choose version* shows where they come from, how many versions agree and whether Mirage shifted them, and offers other versions, *Not the right lyrics*, *Undo automatic shift* and *Search again*.
- **Thirteen visualizer styles**, from simple bars to a galaxy or a 3D tunnel.

### Your own music files

Local files get the same show as songs from Spotify.

- **Cover, beat and lyrics** – Mirage finds the same song on Spotify, or else on iTunes or Deezer, and borrows its cover, genre, tempo, canvas and lyrics. Messy names like "01 - Artist - Title (Official Video)" are cleaned up.
- **A cover drawn just for it** – found nowhere? Mirage draws one in one of twelve layouts, from type poster to synthwave sun, styled by genre and tempo. The same file always gets the same cover.
- **Genre and tempo from the name** – a folder called "Techno", a tag like "[Deep House]" or "128 BPM" in the file name is enough.
- **Wrong match?** *Wrong cover or song* in the song menu tries the next one. Everything is remembered, so the second play is instant and works offline.
- **Tap the tempo** – when Mirage can only guess the beat, press <kbd>T</kbd> six times in time: it sets the tempo and remembers it for that song.

### A light show that knows the song

<table>
  <tr>
    <td width="50%"><img src="assets/clips/rock.webp" alt="Rock in a stadium: flames on the drop and a headbanging crowd"></td>
    <td width="50%"><img src="assets/clips/techno.webp" alt="Techno in a warehouse: running lights, lasers and strobe"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Rock · stadium</b> – flames on the drop</sub></td>
    <td align="center"><sub><b>Techno · warehouse</b> – lasers and running lights</sub></td>
  </tr>
  <tr>
    <td><img src="assets/clips/house.webp" alt="House in a club with a disco ball and waves of light"></td>
    <td><img src="assets/clips/finale.webp" alt="The final chorus in a stadium with fireworks"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>House · club</b> – disco ball and waves of light</sub></td>
    <td align="center"><sub><b>Pop · stadium</b> – fireworks for the last chorus</sub></td>
  </tr>
</table>
<sub>Recorded from the real theme with made-up demo songs.</sub>

Party mode listens to the whole song **before** it plays. It knows where the chorus starts and where the drop hits, and it plans the light for each part.

- **Follows the mood** – a happy drop, a tender break and a sad bridge each get their own colours and pace. The scenes change during the song, always on the beat.
- **336 music styles** – techno gets laser scanners, house a disco ball, rock hard spots, ballads a sea of phone lights. Mirage knows every genre name Spotify, MusicBrainz, Apple Music and Deezer use – about 13,700 – and puts each on its closest style. The **More** menu shows what it detected, and you can pin a style for an artist or choose one yourself.
- **Reacts to the words** – about 200 kinds of words in 45 languages: nightlife, money, movement, feelings as colour moods, places and times, and shouts the crowd answers. It looks at the context ("no fire", idioms, sad songs, repeated choruses), so it reacts less often but more fittingly. Explicit lyrics are never shown as text, only answered with light and mood; the *Explicit lyrics* setting offers *Light & mood*, *Colour only* or *Ignore* (and is off while Spotify's explicit-content filter is on).
- **17 places** – club, warehouse, festival, stadium, beach, living room, rooftop, cathedral, jazz bar, forest stage, concert hall, cellar, outer space, neon street, pub, ski hut and desert night.
- **A crowd that dances along** – jumps on the beat, hands up in the chorus, lighters in ballads. Switch it off with *Show crowd* in the **More** menu; guest reactions then rise from the bottom edge.
- **Smooth light** – effects fade in instead of starting hard, the light wipe glides over two beats, glows have no bands, and the frame rate follows your screen.
- **Instruments get a moment** – when the song credits name a trumpet, sax, guitar, piano, strings, choir and a few more, that instrument gets its own effect. Mirage also listens to the song's 30-second preview (analysed, never played): kick, 808, hi-hats, guitars, piano, strings, pads and sound effects like risers, impacts, stops or sirens get their own light – only when Mirage is sure.
- **Every genre its own light language** – phonk gets dark red haze and VHS grain, techno hard white hits with long dark gaps, amapiano a warm wave rolling across the room, hyperpop a split-second colour split on the drop, K-pop a sea of phone lights, lo-fi lamp light at half speed.
- **A stage with depth** – beams with a bright core and a haze halo, far crowd rows fading into the mist, LED walls and a glowing horizon in the cover's colours, a painted moon in the desert and a side-lit planet in space.
- **Lyrics that keep time** – lyrics without timing would stand still while the music runs, so Party hides them (*Show unsynced lyrics in Party* brings them back).
- **Five strengths** from *Soft* to *Insane*. The picture stays still – only when a chorus or drop begins does it glide a touch closer, then rest for at least half a minute (*Calm re-framing*, can be switched off).

**3D depth (beta)** – off unless you switch it on, in *Mirage settings → Party mode* or with the *3D depth* tile in the **More** menu. The stage splits into layers – sky, lights, decor, haze and every row of the crowd – and a camera moves through them with the music: a slow drift in the verse, closer on the build-up, a swoop over the crowd on the drop, new angles at big changes. Up front you look over the shoulders of guests holding up their phones, a mirror ball scatters spots across the room, and confetti flies in real depth. The room answers the song: on the drop a shockwave rolls from the stage to the camera and the rows jump one after another, light waves sweep forward with the bars in the chorus, the beams move in on the build-up. And it answers you: the view leans gently towards the pointer, a click makes the guests around it cheer, holding the mouse down brings a follow spot from the rig. Drag the empty background to look around, scroll to move closer, double-click to go back. At rest it looks just like the flat stage.

**Adult mode (18+)** – off unless you switch it on in *Mirage settings → Party mode*, and only after you confirm you are 18 or older. Then the light show also answers sung words about guns, explosions, police, sex, money, drink and more – only with light, haze and camera: a muzzle flash on "shot", red and blue on "police", golden glints on money. No pictures, no gore, no nudity. Swear words are not censored, and words the lyrics already mask (like "f\*\*k") are written out only when Mirage is sure which word is meant. A curated vocabulary in six languages is built in; you can add *Own words*, which stay on your computer and are never part of exported settings. Entries that demean groups are never accepted.

<p align="center"><img src="assets/shots/venues.jpg" alt="Six of the places: club, warehouse, festival, stadium, beach and living room" width="100%"></p>
<p align="center"><img src="assets/shots/instruments.jpg" alt="Instrument effects for brass, sax, electric guitar, piano, strings and choir" width="100%"></p>

<details>
<summary><b>All 336 styles in 17 families</b></summary>

| Family | Styles |
|---|---|
| Electronic (54) | Rave · EDM & Big Room · Electro house · Progressive house · Future & slap house · House · Deep House · Tropical house · Tech House · Bass house · Acid house · Chicago & classic house · French house · Nu-disco · UK Garage · Jersey club · Techno · Minimal & microhouse · Detroit techno · Dub techno · Melodic techno · Hard techno · EBM & industrial dance · Trance · Progressive trance · Uplifting & vocal trance · Psytrance · Drum & Bass · Liquid drum & bass · Neurofunk · Jungle · Breakbeat · Footwork & juke · Electro & Miami bass · Dubstep · Festival trap · Future bass · Moombahton · Hardstyle · Gabber & hardcore · Happy hardcore · Eurodance · Eurobeat · Hands up · Italo disco · Synthwave · Darksynth · Vaporwave · Hyperpop · Chiptune & 8-bit · Electro swing · Breakcore · Deep tech · Uptempo & terrorcore |
| Hip-Hop & R&B (30) | Hip-Hop · Boom bap · Gangsta & hardcore rap · West Coast & G-funk · Southern hip-hop & crunk · Alternative & underground hip-hop · Trap · Pop rap & melodic rap · Cloud rap · Drill · Phonk · UK rap · Grime · German rap · French rap · Italian rap · Spanish rap · Russian rap · Turkish rap · Arabic & Maghreb rap · Brazilian hip-hop & trap · R&B · Alternative R&B · New jack swing · Soul & Funk · Neo-soul · Northern & classic soul · Funk · Hyphy & Bay Area rap · Jerk |
| Rock (31) | Rock · Classic rock · Rock 'n' roll & rockabilly · Hard rock · Glam rock · Blues rock · Southern rock · Psychedelic rock · Stoner & desert rock · Progressive & art rock · Krautrock · Surf rock · Garage rock · Alternative · Grunge · Indie · Britpop & UK indie · Shoegaze & dream pop · Post-punk & darkwave · Post-rock · Folk rock · Soft rock & yacht rock · German rock · Punk · Pop punk · Hardcore punk · Post-hardcore & screamo · Emo · Oi! & street punk · Riot grrrl · Slowcore & sadcore |
| Metal (17) | Metal · Heavy metal & NWOBHM · Thrash metal · Glam & hair metal · Power metal · Symphonic & gothic metal · Progressive metal & djent · Doom & sludge · Death metal · Black metal · Grindcore & powerviolence · Groove & alternative metal · Metalcore · Deathcore · Nu metal & rap metal · Industrial metal & NDH · Folk & viking metal |
| Pop (11) | Pop · Dance pop · Electropop · Synth-pop & new wave · Teen pop & boy bands · Pop rock & power pop · Indie pop & bedroom pop · Art pop & chamber pop · Disco & Funk · Ballad · Musical |
| Asia (34) | K-Pop · K-indie · K-rock · K-hip-hop · K-R&B · Trot · J-pop & anime · J-rock & visual kei · J-hip-hop · Anime & anisong · Vocaloid & utaite · City pop · Shibuya-kei · Enka & kayōkyoku · Japanese traditional · C-pop · Mandopop · Cantopop · Chinese hip-hop · Chinese traditional · T-pop · Luk thung & mor lam · V-pop · OPM & P-pop · Dangdut & Indo pop · Gamelan & Southeast Asian traditional · Bollywood · South Indian film · Punjabi & bhangra · Desi hip-hop · Hindustani classical · Carnatic classical · Qawwali & Sufi · Bhojpuri |
| Latin America (33) | Latin · Latin pop · Reggaeton · Latin trap · Dembow · Bachata · Merengue · Salsa & Tropical · Son & trova (Cuba) · Bolero & balada · Cumbia · Vallenato · Tango · Mariachi & ranchera · Regional Mexican · Banda · Norteño & Tejano · Corridos & sierreño · Rock en español · Andean & folklore · Brazilian · Samba · Pagode · Axé & frevo · Forró & piseiro · Sertanejo · Funk carioca & baile funk · MPB · Bossa nova · Cuarteto · Mambo & boogaloo · Tecnobrega · Champeta |
| Africa & Caribbean (25) | Afrobeats · Afrobeat & Afro-funk · Highlife & hiplife · Amapiano · Gqom · Afro house · Bongo flava & East African · Soukous & Congolese rumba · Kuduro · Kizomba & semba · Desert blues · Reggae · Roots reggae & lovers rock · Dub · Rocksteady · Ska · Dancehall · Soca · Calypso & steelpan · Zouk · Kompa · Shatta · Ragga · Jùjú & fuji · Mbalax |
| Middle East & North Africa (14) | Arabic · Arabic pop · Khaleeji · Tarab & Arabic classical · Raï · Gnawa & chaabi · Dabke · Mahraganat & shaabi · Turkish pop · Arabesk & Turkish folk · Anatolian rock · Persian pop · Persian classical · Mizrahi & Israeli pop |
| Europe (19) | Schlager · Après-ski & Ballermann · Volksmusik & alpine · Polka & brass · Carnival & levenslied · German pop & NDW · Chanson & variété · Canzone & Italian pop · Europop & Eurovision · Disco polo · Russian pop & estrada · Greek laïko & rebetiko · Fado · Flamenco · Balkan · Turbo-folk · chalga & manele · Klezmer · Celtic & Irish · Nordic folk |
| Country & folk (10) | Country & Folk · Classic & outlaw country · Country pop · Country rock & red dirt · Americana & alt-country · Bluegrass & old-time · Cajun & zydeco · Folk · Indie folk & folk pop · Acoustic |
| Jazz & blues (17) | Jazz · New Orleans & Dixieland · Swing & big band · Bebop & hard bop · Cool & West Coast jazz · Modal & spiritual jazz · Free & avant-garde jazz · Vocal jazz & standards · Latin jazz · Gypsy jazz (manouche) · Jazz fusion & jazz-funk · Acid jazz · Nu jazz & UK jazz · Smooth jazz · Blues · Delta & acoustic blues · Electric & Chicago blues |
| Gospel & spiritual (7) | Gospel · Christian pop & CCM · Worship & praise · Christian rock & metal · Christian hip-hop · Bhajan · kirtan & mantra · Nasheed & Islamic |
| Classical & soundtrack (12) | Classical · Baroque & early music · Classical era · Romantic era · Opera & operetta · Choral & sacred · Chamber music · Orchestral & symphonic · Minimalism · Contemporary classical · Film & Epic · Video game music |
| Calm & classical (10) | Chill · Lo-fi · Downtempo & chillout · Trip-hop · Easy listening & lounge · Ambient · New age & healing · Meditation & yoga · Sleep & nature sounds · Neoclassical |
| Experimental (6) | Experimental & avant-garde · IDM & glitch · Industrial & power electronics · Noise & noise rock · Dark ambient & drone · Dungeon synth |
| Kids, holidays & spoken (6) | Christmas · Halloween · Kids' music · Disney & family film · Comedy & novelty · Spoken word & podcast |
</details>

## 🎉 Party with friends

<p align="center"><img src="assets/shots/phone.png" alt="The phone page that guests see: waiting screen and live party" width="70%"></p>

Your guests join with their phone. **No app, no account** – Wi-Fi or mobile data both work.

1. In **Mirage settings → Party mode**, switch on **Light up phones**.
2. Open party mode (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>, then <kbd>5</kbd>) and click the **QR code** button at the top.
3. Guests scan the code with their phone camera, pick a **name and a colour**, and they're in.

**What guests can do on their phone**

- 💡 **Light up along** – the phone flashes in the song's colours; as a *light wave*, phones can take turns.
- 🎤 **Sing along** – the current lyric line, big and clear.
- 🎵 **Wish for songs** – search like in Spotify or paste a Spotify link; others vote. You decide what gets played, or let songs join the queue automatically after enough votes.
- 🔥 **Send reactions** – emoji float up quietly at the edge of the big screen.
- 📸 **Photo wall** (off unless you turn it on) – guests send a photo; it only appears after you approve it.
- 📱 The phone page speaks **14 languages** and can be added to the home screen like an app. Android phones can vibrate on the beat.

**Two extra QR codes, just for you**

- **Remote control for your phone** (in the party settings): playback, volume, light strength, place and games from your sofa.
- **Game host on your phone** (in the games panel): start, skip and end games and correct points. Guests can't do this.

### 26 party games

Click the **games** button in party mode. The big screen shows the questions and scores, everyone answers on their own phone.
Play alone, against each other or in **2 to 4 teams**, or as a **tournament** of 3 to 6 games with a podium at the end.

| | Some favourites |
|:-:|---|
| 🎶 | **Karaoke** – one guest sings, their phone gives points for timing, notes and singing along. The recording never leaves the phone. |
| 🎱 | **Music bingo** – every phone gets its own card of song titles. |
| 🖼️ | **Cover puzzle** – a blurry album cover slowly gets sharp. Who knows it first? |
| ⚔️ | **Song duel** – the room votes which of two songs stays. |
| 📅 | **Older or newer?** – which of two songs came out first? |

<details>
<summary><b>All 26 games</b></summary>

- **Music quiz:** Who's singing? · Name that song · Intro flash · Lyric gaps · Next line · Real or fake? · Beat hit · Older or newer? · Cover puzzle · Song duel
- **Fast fingers:** Music stop · Fastest finger · Tap race · Dance battle · Hot potato
- **Party:** Who would most likely …? · Keep singing · Karaoke · Tournament · Music bingo · Wheel of fortune
- **Drinking games (18+, only if you want; water counts too):** Never have I ever · Sip quiz · Word alarm · Who would … (sip edition) · Sip wheel

Quizzes come in easy, normal or hard, can use a decade filter or one of your playlists, and late guests can still join and keep their points.
**No phones?** Number keys answer, <kbd>Space</kbd> is the buzzer, <kbd>Enter</kbd> starts. After a game you can save the ranking as an image.
</details>

**More for the party:** in the **More** menu (<kbd>O</kbd>) a DJ panel that sorts your queue so the mood flows, Spotify Jam guests dancing in the crowd, confetti on <kbd>C</kbd>, and a recap of the night that you can save as a playlist.

## 💡 Overlay app

<p align="center"><img src="assets/overlay.svg" alt="Overlay styles: Island, Card, Banner and Minimal" width="100%"></p>

A small free extra app. It shows the current song **above every window**, even while you work or play, and connects Mirage to the lights in your room.

| Windows | Mac | Linux |
|:-:|:-:|:-:|
| [**⬇ Mirage-Overlay-Setup.exe**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage-Overlay-Setup.exe) | [**⬇ Mirage-Overlay.dmg**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage-Overlay.dmg) | [**⬇ AppImage**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage-Overlay.AppImage) · [**⬇ .deb**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage-Overlay.deb) |
| Double-click to install. It sits next to the clock. | Drag it into *Applications*. | Make the AppImage executable, or open the .deb. |

- 🪟 **Song pop-ups** in eight styles, on the screen and spot you like.
- 💡 **Lights in your room dance along** – Philips Hue (with a new, experimental fast mode for *Hue Entertainment*), WLED, Govee, Nanoleaf, LIFX, Yeelight, Home Assistant, OpenRGB and Razer Chroma. On first start the app finds your lights for you. You can set a maximum brightness and fine-tune the timing per light. Passwords for your lights are stored encrypted.
- 📺 **Party on the TV** – send the party screen to a Chromecast, Google TV or smart TV.
- 🌈 **Edge light** – the edges of your screen glow on the beat.
- 🛠️ **Repairs Mirage for you** – after a Spotify update, the app's menu (next to the clock, or in the Mac menu bar) offers *Repair theme in Spotify*, and it tells you when a new Mirage version is ready.
- 🎛️ **Stream Deck** – [⬇ Mirage.streamDeckPlugin](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/Mirage.streamDeckPlugin) puts play, skip, like and party mode on buttons. Streamers also get a source for OBS.

> **Windows asks "Windows protected your PC"?** The app is not signed yet ([why](CODE_SIGNING.md)). Click *More info → Run anyway*.
>
> **Mac says it can't be opened?** Right-click the app → *Open* → *Open*.

## ⚙️ Settings in short

Open Spotify's own **Settings** (your picture, top right **→ Settings**) and choose the **Mirage settings** tab at the top. On the full-screen stage, **All settings…** in the **More** menu opens them right above the stage at the matching section. A bar on the left is sorted into *Look* (colours & font, cover & background), *Immersive mode* (lyrics, visualizer & videos), *Party mode* (stage & light, moments & words, guests & phones) and *Mirage* (extras, share, back up & help); *Start* holds the presets, safety & comfort and the frame rate. Options that depend on a switch appear once it is on. The search finds any setting on any page, and **Changed by you** shows only what you have changed from the defaults. Every setting is in exactly one place, and each card can be reset on its own.

- **Look & performance** – *Automatic* (the default for new installs) measures your computer once, in about a second, and picks glass, light dust, motion and the rest itself; it adapts gently while it runs, never mid-song. A line names the level and why, and anything you set yourself wins. Or pick *Full*, *Balanced*, *Light* or *Calm* with one click.
- **Energy saving** – *On battery*, *Always* or *Off*: Mirage draws fewer frames and pixels and saves power.
- **Safety & comfort** – **No flashes** for sensitive eyes: no strobe, no blinding light, no sudden flashes anywhere, also on guest phones and room lights. It turns on by itself when your computer is set to reduce motion. Next to it, the **Calm** switch is a shortcut to the *Calm* preset (no background motion, bursts, tilt or canvas videos); off goes back to your previous preset.
- **Greyed-out switches** – a switch that *No flashes* or *Calm* silences says "Off because of …"; one click jumps to the cause.
- **Lyrics** – the playful style for *Every song* or *Only where it shines*, *Style follows genre*, and *Sing-along help* (*Off*, *Party only* or *Everywhere*).
- **Party mode** – sorted into *Light & effects*, *Moments*, *Crowd & Jam*, *Phones & sharing* and *Screen*, with one switch or choice per idea: *Stage lights*, *Flashes* (*Off*, *Soft*, *Full*), *Stage effects*, *Camera* (*Still*, *Calm*, *Lively*), *Song transitions*, *Drop drama* and more. Also *3D depth* (beta) with its *3D camera* (*Music*, *Calm* or *Manual*), *Show unsynced lyrics in Party* and *Adult mode (18+)*. 3D depth, unsynced lyrics and adult mode are off until you switch them on.
- **More menu** – the **⋯** button in the full-screen stage. At the top, quick switches as tiles (canvas video, crowd, confetti, translation, playful style, 3D depth, clock date – whatever fits the view), then *This song* (the song menu, lyrics version and timing), *Party* (DJ, poll, other screen, detected style), *Playback* in party and clock (volume, queue, devices, sleep timer), *Look & performance* (presets, energy saving, no flashes – <kbd>O</kbd> opens it directly) and *All settings…*.
- **Light and lyrics too early or too late?** Press <kbd>T</kbd> six times on the beat. Mirage measures the delay of your speakers (Bluetooth adds some). For songs whose beat Mirage only guesses, the same taps set the tempo.

<details>
<summary><b>See the party settings</b></summary>
<p align="center"><img src="assets/shots/settings.jpg" alt="Party settings: style, strength, place, light and effects" width="80%"></p>
</details>

## 🔧 Help: something looks wrong after a Spotify update

Spotify updates itself every few weeks. Sometimes Mirage is gone afterwards, or Spotify stays black. **Nothing is broken** – Spicetify just has to be set up again.

1. **Mirage often fixes small problems by itself.** It loads small repairs for new Spotify versions (you can switch this off under *Repair itself after Spotify updates*).
2. **Using the overlay app?** Click its icon (next to the clock, or in the Mac menu bar) → **Repair theme in Spotify**.
3. **Windows, one click:** download and double-click [**⬇ fix-spicetify.cmd**](https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/fix-spicetify.cmd) ([see what's inside](tools/fix-spicetify.cmd)). It closes Spotify, repairs Spicetify, puts Mirage back and opens Spotify again. Your settings stay.
4. **Mac, Linux or by hand:** paste these two lines into the Terminal or PowerShell:

   ```bash
   spicetify upgrade
   spicetify restore backup apply
   ```

Still broken? Right after a big Spotify update, Spicetify sometimes needs a few days to catch up. If Mirage itself looks odd, tell us with the [bug form for Spotify updates](https://github.com/Passimoritz/spicetify-mirage/issues/new/choose).

## 🔒 Privacy in plain words

- **No account, no tracking, no ads.** Mirage has no server of its own.
- **Stays on your computer:** your settings, saved lyrics, what Mirage found for your local files, your own word list for adult mode (never exported), and the passwords for your lights (encrypted).
- **Only song details leave your computer**, never who you are: to find and compare lyrics, Mirage asks free lyrics collections (LRCLIB, NetEase, Kugou, lyrics.ovh) at the same time as Spotify; when Spotify has no tempo or style for a song, it asks Deezer, Apple's iTunes search and MusicBrainz. For your own local files it looks for the same song on Spotify, iTunes and Deezer to add a cover, genre and beat data; the cover image then loads from Spotify's, Apple's or Deezer's image server. Only song details such as title and artist are sent. You can switch these lookups off (for local files: *Complete local files online* under *System*).
- **Translation** (off unless you turn it on) uses Spotify's own translation when there is one; otherwise it sends lyric lines to Google Translate.
- **Phones at the party** (off unless you turn it on): everything is end-to-end encrypted – nobody but your guests can read it, not even the relay service that passes it on. The key is only in the QR code. It works only while party mode runs and expires 10 minutes after.
- **Karaoke:** the singing is scored on the singer's phone. The recording never leaves it.
- **Photo wall:** off unless you turn it on. Location and hidden photo data are removed on the phone, nothing shows without your OK, and nothing is saved – the photos are gone when the party ends.
- **Overlay app:** talks to Mirage only on your own computer, controls lights only in your own home network, and asks GitHub for updates (you can switch that off). More in the [privacy policy](CODE_SIGNING.md#privacy-policy).

## ❓ FAQ

<details>
<summary><b>Is Mirage free?</b></summary>

Yes, completely free and open source.
</details>

<details>
<summary><b>Mirage is gone after Spotify updated.</b></summary>

That's normal. Follow [Help after a Spotify update](#-help-something-looks-wrong-after-a-spotify-update).
</details>

<details>
<summary><b>Party mode picks the wrong music style.</b></summary>

For one artist: open the **More** menu (<kbd>O</kbd>) in party mode – it shows the detected style – and pick *Always use for this artist …*. For everything: choose it in **Mirage settings → Party mode → Style**. The list has a search field.
</details>

<details>
<summary><b>Lyrics out of sync?</b></summary>

Use *Earlier* / *Later* in the lyrics bar or the **More** menu – each click moves the lyrics 0.25 s, only for this song. If Mirage shifted them wrongly, open *Choose version* and click *Undo automatic shift*; *Search again* asks all sources once more. If everything (light and lyrics) is late for every song, press <kbd>T</kbd> six times on the beat to measure your speakers.
</details>

<details>
<summary><b>My laptop gets warm or the fan is loud.</b></summary>

Press <kbd>O</kbd> in the full-screen stage and, under *Look & performance*, choose *Light* or *Calm*, or set energy saving to *Always*.
</details>

<details>
<summary><b>The phone page says "no connection".</b></summary>

The phone needs internet. A VPN or ad blocker on the phone can block the connection. The page waits until party mode is running in Spotify.
</details>

<details>
<summary><b>Does the iPhone work?</b></summary>

Yes. iPhones don't let websites vibrate, so they can play a quiet click on the beat instead.
</details>

## ⌨️ Keyboard shortcuts

| Key | What it does |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> | open or close the full-screen stage |
| <kbd>1</kbd> … <kbd>6</kbd> | cover · lyrics · visualizer · mix · party · clock |
| <kbd>0</kbd> | automatic view on / off |
| <kbd>Space</kbd> | play / pause |
| <kbd>O</kbd> | **More** menu: this song, this view, party, look & performance |
| <kbd>?</kbd> | show all shortcuts |

<details>
<summary><b>All shortcuts in the full-screen stage</b></summary>

| Key | What it does |
|---|---|
| <kbd>N</kbd> · <kbd>P</kbd> | next · previous song |
| <kbd>←</kbd> <kbd>→</kbd> | jump 5 seconds |
| <kbd>↑</kbd> <kbd>↓</kbd> | volume |
| <kbd>L</kbd> · <kbd>S</kbd> · <kbd>R</kbd> · <kbd>Q</kbd> | like · shuffle · repeat · up next |
| <kbd>F</kbd> or <kbd>F11</kbd> | full screen |
| <kbd>M</kbd>, <kbd>Shift</kbd>+<kbd>F10</kbd>, the menu key or right-click | song menu |
| <kbd>A</kbd> | add to playlist |
| <kbd>Home</kbd> · <kbd>End</kbd> | first · last entry in menus and views |
| <kbd>C</kbd> | confetti (party) |
| <kbd>T</kbd> (6×, on the beat) | match light and lyrics to your speakers; sets the tempo when Mirage only guesses it |
| <kbd>V</kbd> | playful lyrics on / off |
| <kbd>E</kbd>, then <kbd>Enter</kbd> | fix the lyric timing: press Enter when the marked line starts, <kbd>⌫</kbd> undoes |
| <kbd>1</kbd> … <kbd>9</kbd> · <kbd>Space</kbd> | in games: answer · buzzer / join |
| <kbd>Esc</kbd> | closes an open menu first, then leaves full screen, then closes the stage |
</details>

## ❤️ Credits & licence

Mirage is built on [Spicetify](https://spicetify.app). Lyrics come from Spotify, [LRCLIB](https://lrclib.net), NetEase, Kugou, lyrics.ovh and the [AMLL](https://github.com/amll-dev/amll-ttml-db) collection; song details from Deezer, Apple's iTunes search and [MusicBrainz](https://musicbrainz.org). Thank you!

Ideas and questions are welcome in [Discussions](https://github.com/Passimoritz/spicetify-mirage/discussions). Want to help build it? See [CONTRIBUTING.md](CONTRIBUTING.md) and the [changelog](CHANGELOG.md).

MIT licence © Passimoritz – free to use, share and change.
