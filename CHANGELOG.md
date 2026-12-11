# Changelog

All notable changes to Mirage are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Release notes on GitHub are generated from the matching section of this file when a `v*` tag is pushed.

## [Unreleased]

<!-- Filled in by the theme author: add Added / Changed / Fixed / Removed entries here before tagging the next release. -->

## [1.36.4] – 2026-12-12

Each entry says what it was like before and what it is like now.

### Added

| | Before | Now |
|---|---|---|
| **Frame rate limit** | Immersive mode on the *Full* preset drew as many frames as the screen could show – on a 240 or 360 Hz screen that was 240–360 frames a second. | A new choice, **Frame rate limit** (Settings → Start → Frame rate): 30, 60, 90 or 120 fps, 120 by default. It caps Mirage's own motion – immersive mode, party and the beat game – on every preset. Lower saves power, above all on fast screens. |
| **Overlay: graphics acceleration** | The overlay app always used the graphics card. Its GPU process grew over the day (measured 48 → 176 MB) and never gave the memory back. | A new choice in the overlay settings (More → Graphics acceleration): *Automatic*, *On* or *Off*. *Automatic* switches it off on Windows – measured there: about 95 MB less memory and less processor time while an announcement is shown. Only sending Spotify to a TV benefits from it being on. Applies after restarting the overlay. |

### Changed

| | Before | Now |
|---|---|---|
| **Quieter decorations** | The light seam on the player bar, the glow and light streak on the immersive button and the floating cover in the right sidebar moved all the time. Each of these endless animations made Chromium redraw the whole window at the screen's refresh rate – on a 280 Hz screen up to a full processor core, even with nothing else going on. | The seam stays still; the button's glow and streak and the floating cover only move while the mouse is on them. Measured on a 280 Hz screen: clearly less processor load while Spotify sits idle on the home page. |
| **Real glass while saving energy** | *Real glass* (on in the *Full* preset) kept blurring behind every panel even with energy saving on or on battery. | Energy saving now switches the glass off too, on every preset. Measured: about 70 MB less graphics memory and noticeably less processor time. |

### Fixed

| | Before | Now |
|---|---|---|
| **Preset buttons of equal height** | In German in a small settings window, one preset name wrapped and its row of buttons was taller than the other (64 / 75 px). | All preset buttons have the same height. |

### Removed

| | Before | Now |
|---|---|---|
| **Unused code** | A few helpers (a tempo search variant, two light profiles, a voice colour helper, a language check, a shuffle check and others) were still in the code, but nothing called them. | Removed. No change in behaviour. |

## [1.36.3] – 2026-12-10

Each entry says what it was like before and what it is like now.

### Added

| | Before | Now |
|---|---|---|
| **A disc without the album art** | As a CD or record, the cover always carried the album art – as the record's label or as the CD's printed ring. | A new switch, "Album art on the disc" (Settings → Cover & background), turns it off: the record gets a plain label in the colours of the song, the CD stays bare silver – in the player bar and, if switched on, in immersive mode. The colours still come from the cover. |
| **Mirage in Spotify's own settings** | Mirage's settings only opened as a window from the profile menu (or from the stage). | Spotify's **Settings** page has two tabs at the top: *Spotify* (the page as always) and *Mirage settings* – all of Mirage's settings, right there in the page, using the full width. The separate *Mirage settings* entry in the profile menu is gone, so there is one place for all settings; only the full-screen stage still opens them as a window, so you don't have to leave it. |
| **Spotify's settings in Mirage's look** | Spotify's own settings were a narrow column in Spotify's style. | The *Spotify* tab looks like the *Mirage settings* tab: the same width, a list of sections on the left, and the same cards, switches, lists and buttons. |
| **Icons for every entry in the profile menu** | Spicetify's entries (Experimental features, Home config, Share as image) had icons, Spotify's own (Account, Profile, Recents, Support, Private session, Settings, Log out) had an empty gap. | Every entry has a matching icon in the same place and style. |

### Changed

| | Before | Now |
|---|---|---|
| **Settings, rebuilt** | Thirteen fold-out groups in one long list – you had to open, scroll and close your way through them, and the Party group alone was a wall of switches with subheadings. | A bar on the left, sorted into *Look*, *Immersive mode*, *Party mode* and *Mirage*, leads to ten short pages: start, colours & font, cover & background, lyrics, visualizer & videos, stage & light, moments & words, guests & phones, extras, and share, back up & help. No more boxes inside boxes and no indentation: plain lists, short choices sit on the right like a switch, and options that depend on a switch only appear once it is on. The search still finds every setting on every page; the new filter **Changed by you** shows only what differs from the defaults, with a count. On the stage the window is wider and keeps its size when you switch pages; on a narrow window the bar sits on top. Every setting keeps its value, and each card can still be reset on its own. |

## [1.36.2] – 2026-12-09

Each entry says what it was like before and what it is like now.

### Changed

| | Before | Now |
|---|---|---|
| **Less work when nobody is looking** | The small decorations on Spotify's pages (the glimmering seam of the player bar, the floating cover on the right, the shine on the immersive button, the spinning disc) only rested when Spotify was in the background or after 90 seconds without mouse or keyboard. Until then, even one of them made the graphics card put the whole window together 60 times a second. | They rest after 20 seconds without input, so the graphics card does about half as much while you just listen. The first mouse movement wakes them, and they carry on where they stopped. |
| **Scrolling long lists** | For every row Spotify added while scrolling, Mirage measured the row and everything in it to look for coloured areas to tone down. | List rows are skipped straight away – they never are such areas. |

### Fixed

| | Before | Now |
|---|---|---|
| **CD and record in the player bar** | With "Cover as" set to CD or Vinyl, the small cover in the player bar only got round corners and a tiny hole on a square dark tile – it still looked like the album art, not like a disc. | The small cover is a little disc of its own, like the big one in immersive mode: a black record with grooves, the cover as the round label and a spindle, or a silver CD with a rainbow sheen and the cover as the printed ring. It turns while music plays (a light spot on the record shows the motion) and rests like before when Spotify is in the background. |

## [1.36.1] – 2026-12-09

Each entry says what it was like before and what it is like now.

### Fixed

| | Before | Now |
|---|---|---|
| **Taps on guests' phones** | The phone remote and the wish list rebuilt their buttons on every update from the PC; a tap that landed at that moment was lost. | The buttons stay put and only their numbers change, so every tap counts. |
| **Refused wishes** | A guest with too many open wishes got the reason only once; on a patchy connection it could get lost and the wish just vanished. | The answer is sent twice, so the guest learns why. |
| **Long parties on slower PCs** | The background readability check only worked when the PC had a moment to spare; on a PC that was busy all party long it worked through almost nothing, and its queue – and the memory it held – kept growing. | It works through a small part even when the PC is busy, so the queue stays short. |

## [1.36.0] – 2026-12-09

Each entry says what it was like before and what it is like now.

### Added

| | Before | Now |
|---|---|---|
| **Cover as a CD or record** ([#6](https://github.com/Passimoritz/spicetify-mirage/issues/6)) | "Vinyl cover" was an on/off switch that only turned the small cover in the player bar into a spinning record; the big cover in immersive mode was always the album art. | "Cover as" (Settings → Animations) offers Cover · CD · Vinyl, and "Also in immersive mode" makes the big cover the disc too: a glossy CD with a rainbow sheen that turns with it and a clear hub, or a black record with grooves, track gaps and a soft light band. The album art becomes only the round label, the colours still come from the real cover. The disc turns while music plays (a record at 33⅓ rpm, the CD slower), runs down gently on pause and stands still in Calm or with reduced motion; the song-change turn now happens on the label. The canvas video gives way to the disc in the cover and keeps playing behind the lyrics. The old switch carries over (on → Vinyl, off → Cover); immersive mode stays the plain cover until you switch it on. |
| **3D depth: play with the room (beta)** | The 3D stage only moved by itself: the camera drifted with the song, but the room itself did not react to the music, and the mouse could only drag, scroll and double-click. | The room answers the song in depth: a drop sends a shockwave from the stage through the rows – each row jumps and is lit in turn, the foreground flares, the camera gets a small push when it arrives; a chorus after a build-up sends a smaller one; in choruses and drops a soft light wave rolls from the stage to the front on the bar; on build-ups the light shafts close in and brighten; in breaks the camera breathes. With the mouse: the view leans slightly towards the pointer, a click makes the guests around it cheer in a ring, pressing and holding aims a warm follow spot from the rig that follows the pointer (the guests in it raise their hands). Drag, scroll and double-click work as before; only on the empty background, never selecting text. Calm and reduced motion keep the room still (follow spot and clicks stay); "No flashes" dims the waves and drops the bar sweeps. |

### Changed

| | Before | Now |
|---|---|---|
| **Fewer, clearer settings** | Party mode alone had 36 switches in one long list – moving heads, stage light and melody lasers, colour flashes, strobe and flash storm, DJ and beat-synced transitions, camera kicks and re-framing each on their own; the visualizer had four bare switches for glow, rings, mirror and rotation. 71 switches in all. | Related switches are merged: Party now has 19 switches in clear sections (Light & effects, Moments, Crowd & Jam, Phones & sharing, Screen & controls) – "Stage lights", "Stage effects", "Song transitions", "Drop drama" and "Spotify Jam" are one switch each, "Flashes" (Off · Soft · Full) and "Camera" (Still · Calm · Lively) are choices, "Hands up" sits under "Crowd", recognising instruments by sound is part of "Recognise instruments". The visualizer effects are one row of small toggle buttons. "Party recap" and "Party on another screen" are always offered in "More"; "Edge light" moved to Overlay. 53 switches in all. Every setting keeps its value; a merged switch whose parts you had set differently says "Partly on" until you click it. |
| **Smoother scrolling** | While a long list or playlist scrolled, Mirage measured the sticky header on every scroll event, and moving the pointer over a card recalculated the styles of everything inside it. | The header is measured at most every 120 ms while scrolling (and once more when it stops), and the pointer position on a card stays on the card – about a quarter less work for Mirage while scrolling. |

## [1.35.0] – 2026-11-30

Each entry says what it was like before and what it is like now.

### Added

| | Before | Now |
|---|---|---|
| **Automatic look and performance** | You picked a preset (Full, Balanced, Light, Calm) and tuned a dozen switches yourself; Mirage checked the frame rate once at startup. | Mirage measures your PC once (about a second, while idle) and picks glass, light dust, motion and the rest itself, then adapts gently while it runs – never mid-song. A line in Settings names the level and the reason; every switch it controls carries an "Auto" tag. Default for new installs; existing users are asked once and nothing changes unless they switch. Anything you set yourself wins. |
| **Automatic view in immersive mode** | The view you chose stayed, whatever was playing – a lyrics view with no lyrics, a visualizer for a podcast. | Lyrics when they are time-synced, the visualizer for songs without lyrics, the cover for podcasts and audiobooks, the clock after a two-minute pause. Pick a view yourself (tab or keys 1–6) and it stays; the new Auto chip or key 0 hands it back. Party is never entered or left automatically. |
| **Local files** | No cover (or a tiny embedded one), no beat analysis, no genre, no canvas; file names shown as they were ("01 - Artist - Title (Official Video).mp3"); colours fell back to the scheme. | Mirage finds the same song on Spotify and uses its cover, real beat analysis, canvas and lyrics; otherwise cover, genre and tempo come from iTunes or Deezer. Nothing found? Mirage draws a cover – the same file always gets the same one. Names are cleaned up. Wrong match? "Wrong cover or song" in the song menu tries the next one. Everything is remembered on the device, so the second play is instant and works offline. Only title and artist are sent; switch "Complete local files online" in Settings → System. |
| **Lyric style follows the genre** | Playful lyrics used one style for every song, shaped only by the song's structure. | Eight typographic hands: rap tight in mono with rhymes picked out, ballads large and soft in serif, rock slanted with brush-script key words, electronic on a mono grid, metal heavy and widely tracked, Latin and Afro bouncy and round, soul and jazz loose in serif, party anthems with big sing-along choruses. Unknown genres keep the familiar style. The chosen hand is shown under "Choose version". |
| **Sing-along help** | After an intro or a long break the first line simply appeared; you had to guess the entry. | Three or four beat marks count you in, the next line lights up early so you can read ahead, and long held words get a thin progress line in the normal style. On in the Party view by default (Off / Party only / Everywhere). |
| **Song changes** | The cover faded, colours jumped when the new cover had loaded, the title swapped its text. | One designed transition of about a second: the cover turns to the next one (direction follows next/previous), colours flow from the old palette to the new, title and artist cross with a short slide, and the visualizer ring settles and grows back with the new song – in Party on the first downbeat. Quick skips never queue up; the same album cover stays still. |
| **Party stage** | Flat: beams as plain cones, the crowd as one dark band, nothing behind the stage. | Depth: beams with a soft edge, a bright core and a haze halo, pools of light behind the crowd, far crowd rows fading into the haze, LED walls and a horizon glow in the cover's colours. |
| **Calm re-framing in Party** | Camera moves had been removed entirely (1.15) because constant motion annoyed. | One slow glide a touch closer (at most 2.8 %) when a chorus or drop begins and back afterwards, then at least half a minute of rest. Never on the beat, never in the Calm preset; cover, lyrics and controls stay put. One switch turns it off. |
| **Empty right sidebar is recorded** | When Spotify's right sidebar (friends, Now Playing) opened empty, nothing was known about why. | Mirage notices, saves a compact technical snapshot and tries one gentle fix. The last three snapshots are part of "Copy diagnostics" – no names or texts from the sidebar are stored. |
| **Nightly check against new Spotify versions** | The nightly watch only compared class names. | It also renders the key pages and the settings dialog against the newest Spotify clients and checks panels, glass plates, cut-off controls, text contrast and the search dropdown, with screenshots attached to the run. |
| **Covers for local files** | – | Twelve different layouts – type poster, Bauhaus grid, synthwave sun, halftone, mountains, record, colour blobs, ray burst, laser fan, striped tape, echo type and rings. The genre and tempo from the folder or file name steer the style and its rhythm, long titles wrap instead of shrinking, and the same file always gets the same cover. |
| **Genre and tempo of unknown songs** | A local file that was found nowhere online played as "Pop" at "120? BPM". | Mirage reads the genre from the folder ("MusicTechno…"), the file name or a tag like "[Deep House]", and the tempo from "128 BPM" or the DJ form "8A 128"; if only the genre is known, its typical tempo replaces 120. Without a song match, the genres of a clearly identified artist of the same name on Spotify count. |
| **Tap tempo** | Tapping T on the beat only shifted the beat; with a wrongly guessed tempo the lights drifted off again after a few bars. | For songs with an estimated beat, six steady taps set the tempo itself, and Mirage remembers it for that song. |
| **Party without lyrics, playful style** ([#4](https://github.com/Passimoritz/spicetify-mirage/issues/4)) | With no lyrics, the title, progress bar and buttons stayed as small as next to a text, under a lot of empty space. | With the playful style on, the title block becomes the main thing: a big title (up to two lines), larger artist and buttons, pulsing with the cover. |
| **Unsynced lyrics in Party** | Lyrics without timing stood still in Party while the music ran. | They are hidden in Party by default (the lyrics view still shows them); "Show unsynced lyrics in Party" brings them back. |
| **Adult mode (18+)** | Weapons, violence and crude words in lyrics only got a little coloured light in Party. | An opt-in adult mode (Settings → Party, off by default, only after an "I'm 18+" confirmation) lets the light show itself react to sung words about guns, explosions, police, sex, money, drink, smoke, death and more – timed on the word and drawn only with light, haze and camera: a muzzle-flash burst from the edge with thin tracers through the haze and a short camera kick on "shot", a light ring with embers on "boom", red and blue taking over the lights on "police", a deep red wash on sexual words, golden glints on money. No pictures, no gore, no nudity. English, German, Spanish, French, Portuguese and Italian with slang; other languages via the English translation. Respects "No flashes", the shared flash budget, calm and reduced motion. |
| **Playful lyrics in adult mode** | – | With adult mode on, the sung word itself reacts subtly: a small recoil and a thin light streak for gun words, heat shimmer for sexual words, a gold glow for money, a short hot flare for swear words. |
| **3D depth in Party (beta)** | The Party stage was a flat picture: the same view for every song, nothing to move. | Optional (off by default; Settings → Party or the "3D depth" tile in "More", marked Beta): the stage is split into depth layers – sky, rig and lights, decor, haze, each row of the crowd – and a camera moves through them with the music: a slow drift in the verse, moving in on the build-up, a swoop over the crowd on the drop, a new angle at big changes. Drag the empty background to look around, scroll to move closer, double-click to return. At rest it looks exactly like the normal stage; calm and reduced motion keep only manual looking. |
| **Moon and planet in Party** | The desert moon was a glowing blob that pulsed on the beat; the space planet was a dark disc with a ring. | A painted moon with seas, craters and a soft halo that widens in the haze, steady on the beat; the planet is a banded, side-lit sphere with a thin atmosphere in the song colour. |
| **Held notes breathe** | A long note only stretched if the word itself was sung long; nothing showed the singer holding on. | A word followed by a long pause widens almost imperceptibly and keeps a soft glow in the accent colour until the next word starts. Off at Subtle, in Calm, Lite and with reduced motion. |
| **Rhymes you can see** | Line endings were styled independently; a rap verse's rhyme scheme was invisible. | Line endings that rhyme within a verse or chorus share one colour from the cover (up to three per block; English, German, Spanish and French sound rules; "yeah" and repeats don't count). Off at Subtle. |
| **Echo words** | "Baby baby baby" or "no no no" grew with each repeat like a build-up. | Immediate repeats of such words fade out like an echo: each one smaller, fainter and slightly higher. Content words ("boom boom boom") still build up. |
| **Ad-libs as a second voice** | Shouts at the end of a line ("…, skrrt", "yeah") stood at full size like the lyric itself. | They float smaller, softer, slightly raised and blurred like a second voice, the same way backing vocals in parentheses do. |
| **Hook on the LED wall** | Choruses looked like any other part behind the text. | During the chorus the song's hook appears huge and very faint behind the lyrics (and behind the stage in Party) like lettering on an LED wall, drifting slowly. Off in Calm, Lite, at Subtle and for unsynced lyrics. |
| **Genre light languages in Party** | Every genre used the same lighting vocabulary. | Phonk gets dark red haze, red off-beat stabs and VHS grain; techno hard white hits on the kick only, with long dark gaps and a closing tunnel on build-ups; amapiano and Afrobeats a warm wave of light rolling across the room with the bass; hyperpop a split-second RGB split on the drop; K-pop turns the crowd's phones into a light sea in the song's colours; lo-fi gets lamp light, film grain and everything at half speed without strobes. All of it follows Party effects, "No flashes", Calm and Lite, and uses the shared flash budget. |
| **Neon cue lines** | The "neon" stage cue drew two hard full-width bars right under the top bar. | Two thin, angled beams with a soft halo that fade towards their ends, well below the top bar. |
| **Crescent moon word image** | Words like "moon" or "midnight" showed a full moon with a dark disc on top, visible as a second circle. | A painted crescent with seas, craters and a soft shadow edge. |
| **Adult mode vocabulary** | – | A large curated vocabulary in six languages with slang, scoped by language; the built-in context rules take precedence and everyday words are filtered out. |
| **Own words for Adult mode** | – | "Own words" under the Adult mode switch: paste or load a list (word or phrase = category) and see a result per line. The list stays on this computer and is never part of shared or exported settings. |
| **Adult mode safety** | – | Entries that demean groups are never accepted, neither in the shipped list nor in your own. |
| **Adult mode reads the whole song** | – | Words with two meanings (smoke, fire, ride, ice, shot …) only react when the lines around them and the song as a whole point that way; new light reactions for fire, cars, ice, heart and lean; an explicit song or one full of such words gets a darker after-hours mood in Party. |
| **Swear words in adult mode** | Lyrics that arrived already masked ("f\*\*k", "s\*\*\*") were not recognised. | With adult mode on, swear words are not censored: they are shown as sung, with a short hot flare. Masked words are recognised and written out only when Mirage is certain which word is meant (same length, confirmed elsewhere in the song); fully masked words and slurs are never written out. |
| **3D depth: camera and room** | – | The music camera picks from a library of shots – side angles, a low hero shot, high wide, over the shoulder, orbit, a fly-through on the drop, a whip pan, a slight tilt on heavy drops – by song part, energy and genre, never the same twice in a row; Settings → Party → Camera offers Music, Calm or Manual. Painted, backlit guests in the foreground seen from behind, with bent arms and hands holding up phones or rock horns; a real mirror ball with facets, glints and light spots on the walls and the crowd; confetti that sits in the room – near pieces large and soft, far ones small and sharp, with foil glints. Narrow windows get smaller near rows and guests; double-clicking the background no longer selects text. |

### Changed

| | Before | Now |
|---|---|---|
| **Spotify's own interface is lighter** | Restyling the home page cost 75 ms with Mirage (39 ms without); showing or hiding the right sidebar restyled the whole window (60 ms of style work). | 57 ms on the home page – Mirage's own share roughly halved (36 → 18 ms) – and 11 ms for the sidebar, as good as without Mirage (10 ms). Measured in Chromium 158 on a test page built from Spotify's real stylesheets. |
| **"Adapt automatically"** | A single frame-rate check shortly after startup. | Watches real frame pacing all the time: steps down when frames keep dropping and, with Automatic, back up after a long calm stretch. |
| **Playful lyrics** | On for every song or off. | Optional "only where it shines": songs with real word-by-word timing in a supported language. |
| **Lyric translations** | Translations always came from Google, word for word. | When Spotify has its own translation of a song, Mirage uses it first; Google is only asked when there is none. |
| **Ice crystals word image** | Frost branches from the corners were thin white lines, like a wireframe. | Each branch is a soft glow with a fine bright core. |
| **Selection colour** | The accent colour was applied to every element of the page. | Only where text can actually be selected (text fields, podcast transcripts, immersive mode). |
| **Party beams, wave field, instrument detection** | Built gradients and lists anew every frame. | Drawn from cached sprites; nothing is allocated per frame. |
| **Under the hood** | 34 copies of the same small number helper. | One shared helper; embedded text files keep LF line endings everywhere, so the built theme is identical on every machine. |
| **Overlay app: stored keys** | Hue, Nanoleaf and Home Assistant keys used Electron's old key store calls (a warning at every start; removed in the next Electron). | The new asynchronous key store; existing settings keep working. |
| **Overlay app: releases** | Installers were built and published without ever being started. | Every release's app is started and checked (song announcement, settings window, clean quit) before it is published, and the app is start-tested on every push. |

### Fixed

| | Before | Now |
|---|---|---|
| **Lyrics overlapping or cut off** | Waiting words stood for seconds in their entrance pose (shifted, turned, mirrored) and lay on their neighbours; the rows of a wrapped line touched; slanted words (rock, swing) lost the overhanging part of their last letter and its glow; a tall active line could stick half a row into the fade at the edge. | A waiting word stands in its final place, only paler, and moves in when it is sung; rows keep a gap; every word has room for its slant, accents and glow; an active line that would not fit is set a little smaller so it is always shown whole. A test measures letters, words, rows and painted area in every phase of a line (about 50,000 line states, 0 findings). |
| **Words broken in the middle** | Long words in playful lyrics could break in the middle of the word ("(Iridescen" / "t)"), mostly in narrow windows and with large text. | A word always stays whole: if it is wider than its line, it is set just small enough to fit. Chinese, Japanese, Korean and Thai still wrap between characters as before. |
| **Doubled word in playful lyrics** | A word whose letters animate one by one could show a second, offset copy of itself behind the letters while it was sung. | Each word appears once. |
| **Crash when resizing the window** | Resizing Spotify while immersive mode was open (above all the party view) could crash the page after a few size changes. | Resizing is safe; a test resizes the open party and cover views 64 times. |
| **Overlay app notices on macOS** | Update and theme notices silently failed in the unsigned build. | They also appear inside the app: a dot on the tray icon, a tray menu entry and a status line in settings. |
| **Overlay app on Linux** | With window buttons on the left, they collided with the settings and setup headers. | The header keeps clear of the buttons on either side. |
| **Local files and long items** | A local file triggered pointless audio-feature requests; podcasts, audiobooks and hour-long files got a guessed beat grid. | No such requests; no guessed grid for anything but songs, and never beyond 20 minutes. |
| **Neon street venue** | The neon signs flickered even with "No flashes". | They hold still. |
| **Closing immersive mode** | If one clean-up step failed, the frame loop kept running. | The clean-up always finishes. |

## [1.34.0] – 2026-11-27

### Added

- Playful lyrics: new stagings – fan (words spread like a hand of cards), level meter (words rise like bars), zipper and letter-spacing entrances, a split-flap count for counting lines ("one, two, three, four"), and lists whose parts come in from alternating sides.
- Playful lyrics follow the song's arc: choruses grow from the first to the last (the last one is the biggest), a line repeated back to back grows each time or fades out at the end, ballads keep to calm stagings, a long held note swings like a vibrato, the last word of a question lifts, and backing vocals in brackets come in quietly from the side.

### Security

- A shared scheme code or settings backup can no longer inject CSS: only six-digit hex colours reach the stylesheet, and imported settings keep the type of each known setting (a broken backup could make the settings window unusable until the storage was cleared).
- The remote repair file's CSS filter also rejects escaped names, `image-set()`, `src()`, `@font-face` and `@namespace`.
- Overlay app: the diagnostics report can no longer be written outside its folder (path in the report name), oversized or malformed WebSocket messages no longer crash the app, and windows can only send the known playback commands.
- Overlay app, Hue streaming: once the connection is open, unencrypted packets are ignored, and a packet can no longer make the app reserve memory for a made-up message length.
- Cast to TV picks the Spotify window by its exact title instead of "contains the song title" (a song called "Home" or "Mail" could capture another window).
- Phone page: at most three white flashes per second whatever arrives, colours are validated, and one message with a far-future time can no longer lock out the real party state.

- Chinese romanisation (pinyin) no longer loads a library from a CDN at runtime: it ships with the theme and runs in its own thread, started with the first Chinese lyric.
- Party flashes share one budget: colour flash, stage flashes, stage pictures (thunder, shots, bolt) and lyric bolts together never exceed three per second.
- Overlay app: moved to a supported Electron release; preview, custom CSS and update checks are only accepted from the settings windows, cast data only from the capture window.

- Party: the host now signs everything it sends to the phones (a key pair per party, public key in the QR code). A guest can no longer pretend to be the host – no forged "party over", games, polls or light commands. Parties started by older versions keep working unsigned.

### Fixed

- Lyrics: lines no longer run into each other. Tilted lines and bracketed lines now tilt by their length (a long one barely tilts), line heights fit the taller display fonts, and waiting words no longer sit on the row above. One display font per song part instead of two alternating line by line.
- Right sidebar: showing or hiding it (friends, song details, queue) made the window hang noticeably longer with Mirage than without. Rules that the browser had to try on every element of the page are rewritten (about two thirds less time in Mirage's selectors per style pass).
- Immersive mode: in Visualizer and Mix the ring no longer runs into the tab bar at loud moments or touches the label above the title; in Party the tabs and buttons stay readable over beams and streamers; menus at the top right are as tall as their content instead of a window-high, mostly empty panel; the key help is fully opaque over bright covers.
- Party games "Music stop" and "Fastest finger": a tap made at the right moment no longer counts as too early or slow just because the phone learned of the switch a moment later, and an impossibly short reaction time reported by a phone no longer wins.
- Search suggestions: in windows 1200 px high or taller the lower entries hung over the page without their background plate.
- Settings: switches, sliders and colour pickers in Mirage's windows kept losing their own look on hover and focus (a switched-on switch looked off; the immersive volume slider lost its fill).
- Settings: keyboard focus stays on the control after flipping a switch, and groups you collapsed stay collapsed.
- The note after a Spotify update vanished at once with "reduce motion" switched on in the system.
- Light scheme (Pearl): Spotify's lyrics page was white text on light glass; hover surfaces and the progress bar track were invisible.
- Timing lyrics by hand (key E): a song change no longer saves the old song's times under the new song.
- "Search again" is now offered when a song has no lyrics, and "no lyrics" is only remembered for a week when Spotify's own request actually answered. A failed translation request is retried instead of being remembered for the session.
- Party flashes: a remembered flash of one stage picture could be reused by a later one and ignore "No flashes"; the white beam burst on a drop now goes through the flash limit.
- Sleep timer: seeking back during the fade-out restores the volume instead of playing the rest of the song quietly.
- Mini player: colours follow the song while Spotify is minimised.
- The ambient background no longer flickers black while the window is resized.
- Party: ranking, wish limits and the poll of the last party no longer carry over into the next one; a burst of wishes from one phone no longer slips past the 45-second limit; fractional poll votes are rejected; at most 80 players per game.
- Phone page: fields no longer make iOS zoom in, the closed wish sheet is out of the tab order, close buttons have names, and the answer tiles have readable contrast (same colours on the big screen).
- Overlay app: a response that stalls after its headers no longer leaves Hue, Home Assistant and the light test hanging; OpenRGB quitting mid-party no longer crashes the app; edge lights follow a changed display; the setup wizard's hidden steps are out of the tab order; lamps are restored when a newer copy takes over.
- Stream Deck plugin: reconnect attempts no longer double every five seconds while the Overlay app is not running.
- Immersive mode: controls stay visible while a button has keyboard focus in party mode, the key help covers the cards beneath it, and a failed start of Mirage now shows a notification instead of nothing.

### Changed

- Support for Windows contrast themes (`forced-colors`) and "reduce transparency" in Mirage's own controls.
- "Reduce motion" in the system now also calms the ambient background, the beat pulse and the like burst when it is switched on after the first start.
- Deleting one of your own colour schemes asks first, and its × has a proper click area.
- Overlay settings: every switch, slider and field has a name for screen readers, clicking a row's text flips its switch, and a status such as "12 lights found" survives resizing the window.
- Cards over the visualizer (game, poll, hints) no longer blur what is behind them, and pages no longer blur in on navigation – both cost frames for little effect. Unused stage styles removed.
- `npm run check` also covers the built files of the phone page; `npm run watch` rebuilds the embedded party thread.
- `check:selectors`, `check:spotify` and `check:i18n --since` now fail when the folder or revision they were given does not exist.

## [1.33.0] – 2026-11-25

### Added

- Party: canvas videos now play in party mode too – inside the round cover, with the party ring around it (film button at the top or the canvas tile in More).
- Switching canvas on in Mirage also switches it on in Spotify when it was off there (unless it is locked for the account).
- New optional setting "Focus canvas on the subject" (under Canvas videos, off by default): Mirage looks for the striking part of the video – a person, a face, an object – and centres the round cover on it, with a slight zoom for compact subjects. The analysis runs once per video on your PC; nothing is sent.

### Changed

- More menu (three dots) cleaned up: quick switches as tiles at the top (canvas, crowd, confetti, translation, playful style, clock date), queue/devices/timer as one row, lyrics options (version, timing) and Look & performance on their own pages. In party mode it went from 25 entries that had to scroll to 12 that fit; key O still opens Look & performance directly.
- Party mode is much smoother: while immersive mode covers the screen, Spotify underneath is no longer drawn, and the stage and ring canvases use 35 % fewer pixels in party (soft light – no visible difference). Measured in party at 2560 × 1440: compositing layers 760 → 30, main thread about 740 → 400 ms/s, GPU about 650 → 300–580 ms/s, frames over 20 ms 169 → 0 per 8 s.

### Fixed

- Canvas videos never played: Spotify's built-in browser cannot decode the H.264 file Spotify links to. Mirage now loads the AV1/VP9 version from Spotify's video manifest instead (as Spotify itself does).
- The playful-style row in the More menu had no icon.
- Party: lyrics no longer look blurred or cut off at the top and bottom. The lyrics area was only about 190 px high, so a sung line over two rows ran into the fade-out edges; it now reaches up into the free space under the ring, the edges are narrower, and the sung line is kept fully inside the sharp part even when it grows and wraps.

## [1.32.0] – 2026-11-24

### Added

- Immersive mode: press V (or use the new row in the More menu under "This view") to switch the playful lyrics style on and off instantly, without reloading the lyrics.

### Changed

- Party: the visualizer style from the settings now shapes the ring around the cover – galaxy, tunnel, particles, wave, scope and the others swell with the party energy in the party colours, while the stage, crowd, light show and drop effects stay. "Line" becomes "Wave" as in Mix, bottom bars and mountains sit lower over the crowd, and the wave field and cover styles react to drops.
- Settings: redesigned dialog – every setting is one row card, sub-settings sit indented under their switch and stay locked while it is off, long hints fold after two lines, colour schemes moved into Colours, a wider dialog on large screens and readable switches and focus rings in light schemes.
- Mirage is lighter while idle: the per-second full-page layout is gone (main thread about 100 → 60 ms/s on a playlist page, no more long tasks), and endless decorations (vinyl cover, orb glow, seams) pause while Spotify is in the background or untouched for 90 seconds. Every immersive view does less work, the lyrics view about half.
- Playful lyrics are much lighter on the CPU (lyrics view style work down from about 3.6× to about 1.6× of normal): line colours switch instantly, bounces stop after a few beats, and word effects play once (three times in Wild).

### Fixed

- Playful lyrics no longer fall behind the singing in fast passages: landings, accents, line changes and scrolling fit the time to the next word, echo words are no longer half transparent when sung, and words of the next line no longer land twice. The two short stutters at song changes are gone.
- Party: the glow, rings, mirror and spin switches of the visualizer now apply in party mode as well.
- Settings: the search bar no longer draws a square box beside it; it stays fixed above the list and lines up with the groups.
- Playful hints name the "Calm" preset instead of the old "Calm mode" in all languages.

## [1.31.0] – 2026-11-23

### Added

- Party: the stage reacts to around 570 sung concepts in 45 languages with 84 looks – confetti cannons, fireworks, laser grids and tunnels, a disco ball, money rain, northern lights, thunderstorms, skylines, lighters and phones in the crowd, glitch, spirals and many more. Each song gets its own variants, and the same look never repeats within 30 seconds.
- Party: weapons and fights in lyrics (shots, machine guns, axes, knives …) answer with stylised light only – muzzle flashes through the flash limiter, tracers, slashes – never as text, and follow the "Explicit lyrics" setting. Idioms like "killing it" or "shot of tequila" are recognised.
- Party: the light rig plays like a concert lighting desk. Each song part gets its own moving-head and colour program; builds draw the heads together under a rising light ramp, the drop has one clear lead visual and breakdowns go calm. Drop looks and programs don't repeat within three songs of a set.
- Party: DJ handovers point the heads at the centre and burst them apart on the next song's first beat with a light sweep. The crowd raises its hands in choruses and holds up lighters and phones in slow songs.
- Playful lyrics: a song arc – the pre-chorus builds up, the first and final chorus hit as big moments, call-and-response lines answer from the other side, recurring hook words get a signature motif and change font on the bar, fast rap ticks on each syllable, and each line exits with a move matching its entrance.
- Playful lyrics: hundreds of word effects by category (vehicles, animals, food, tech, sport …); weapon and fight words get their own effects (recoil, rattle, slash, shatter) that follow the explicit setting.
- Playful lyrics: the ♪ in instrumental breaks is locked to the beat and flows through the cover colours.

### Changed

- Mirage starts faster: theme.js is about a quarter smaller (4.1 MB → 3.1 MB despite three times as many words); the word lists and genre table are packed inside the theme and only unpacked when needed.
- Lyrics: Spotify's synced lyrics no longer trigger every other source. The cross-check runs once per song in the background and is remembered for a week, and LRCLIB gets one request instead of two (typically 2 requests per song instead of 7).
- Smarter word reactions: bigger looks in the chorus and drop, genre-aware choices, crowd-free fallbacks, and slang read in context ("geil", "krass", "sick", "lit" as praise).
- Party style names are translated into all languages.
- Playful lyrics: display fonts take about the same space as the normal lyric font, and in party mode playful lyrics are as large as the normal ones.

### Fixed

- Playful lyrics: no more stutter at song changes, words no longer overlap during entrances and exits, and none are cut off with the real display fonts.
- Playful lyrics: Calm, No flashes, reduced motion and the playful intensity take effect immediately mid-song, and words land on the onset on 120/144 Hz screens too.
- Playful lyrics: names in the middle of a line ("Ash", "Rose", "Hope") no longer trigger word effects.
- Party mode: less style recalculation and half as many glow rebuilds.

## [1.30.0] – 2026-11-22

### Added

- Party: a volume slider with mute button right under the playback controls; it hides together with the controls when you stop moving the mouse.
- Lyrics, playful style: 65 line entrances and 88 word-meaning effects, picked from a per-song "deck" so every song looks different; display fonts, meaning colours (always at least 4.5:1 contrast), a ♪ that wiggles on the beat during instrumental breaks, and a new "Playful intensity" setting (Subtle / Playful / Wild). In party mode the block under the lyrics (info line, title, artist, progress bar, controls) is a bit smaller in this style, so the lyrics get more room and can be larger.

### Fixed

- Lyrics, playful style: words land exactly on the sung beat instead of a little late, and tilted, dropped or huge words are no longer cut off at the edge of the lyrics area.
- Lyrics: short backing vocals under a line, like "(hey)", no longer break their closing bracket onto a line of its own (karaoke words measured slightly too narrow since 1.29.0).

## [1.29.0] – 2026-11-22

### Added

- "Playful style" for lyrics (Settings → Lyrics, off by default): kinetic typography that plays along with the song. Each line picks one of 14 entrances – rise, drop, split, a blown-up key word, letter wave, caps stomp, rap typewriter, ballad glow, beat punch, drop collision, tilted bridge, chorus slam and more – from section, energy, tempo, mood and repetition, so repeated choruses look different each time. Words react to their meaning in 45 languages (fire flickers, rain drips, cold shivers, hearts beat, "fall" falls, "boom" bursts, money glints), never when negated; insults and curses are never enlarged. Backing vocals sit small and tilted beside the line, duet voices get their own side. Works in Lyrics, Mix and Party; it only animates position, size and opacity, and with "Calm", "No flashes" or reduced motion it stays still.
- Party mode reacts to about 200 kinds of words in 45 languages: nightlife, money and luxury, movement, feelings as colour moods, places and times, and shouts the crowd answers.
- Explicit lyrics (sex, insults, curses, drugs) are recognised and only ever answered with light and mood, never shown as text. The new "Explicit lyrics" setting offers light & mood, colour only, or ignore, and is off while Spotify's explicit-content filter is on.
- Party genre detection knows every genre name Spotify, MusicBrainz, Apple Music and Deezer use – about 13,700 names, including localised Apple and German Deezer names. Each lands on its closest style, at worst its family.
- 18 new party styles: Breakcore, Deep tech, Uptempo, Hyphy, Jerk, Oi! & street punk, Riot grrrl, Slowcore, Bhojpuri, Cuarteto, Mambo & boogaloo, Tecnobrega, Champeta, Shatta, Ragga, Jùjú & fuji, Mbalax and Dungeon synth.
- Party: the "More" menu shows the detected style ("Detected: Emo (Rock)") and lets you pin a style for an artist; it wins over the automatic detection.
- Party: "Show crowd" in the "More" menu. Without the crowd, guest reactions rise from the bottom edge.
- "Choose version" shows where the lyrics come from, how many versions agree and whether Mirage shifted them automatically, with "Undo automatic shift" and "Search again".
- Lyrics a bit earlier or later per song (±0.25 s) from the lyrics bar and the "More" menu.
- "All settings…" in the "More" menu opens the Mirage settings right above immersive mode, at the matching section.

### Changed

- The immersive "More" menu has fixed groups in every view: This song, This view, Party, Look & performance, All settings. Sub-pages remember where you came from, so Back goes one step back.
- Every action has one place: no more duplicate full-screen, share or add-to-playlist buttons; "Not the right lyrics" lives in "Choose version".
- Party and clock views: queue, volume, devices and sleep timer (with the time left) are in "More" → This view. In party mode a small lyrics bar appears when you move the mouse.
- Settings have clear groups – Look & performance, Safety & comfort, Lyrics, Visualizer & videos, Party, System – and every setting is in exactly one place. The quick menu and the dialog use the same names.
- Switches that "No flashes" or the Calm preset silence are greyed out with "Off because of …"; one click jumps to the cause.
- Calm is now only a preset, with a shortcut switch under Safety & comfort. Old "Calm mode" settings carry over.
- Energy saving has the same three choices (On battery / Always / Off) in the quick menu and in the settings.
- Canvas videos are one switch for all views (not in party and clock).
- Translation says that it applies to all songs and offers "Only this song".
- Turning on the live link for games is announced with Undo, and Mirage asks after the game whether to keep it on.
- Keyboard help lists every shortcut, and Esc closes an open menu before leaving full screen.
- Lyrics are searched in all sources at once (Spotify keeps priority for 1.5 s); an answer is ready within 6 s instead of up to 21 s, and "no lyrics" is remembered for a week.
- When several synced versions exist, Mirage takes the timing most of them agree on and drops outliers. Spotify's own lyrics are only overruled when at least two other sources agree and differ by more than a second.
- Automatic alignment to the vocals is more careful: ±1 s range, it recognises spoken and shouted vocals, ignores shifts by whole beats, and can be turned off per song.
- Word reactions in party mode follow the context: negations ("no fire", "kein Geld"), idioms, sad songs and repeated choruses are taken into account, so the stage reacts less often but more fittingly.
- Cover colours glide on song change on the play buttons and the progress bar instead of snapping.
- Consistent names ("Share as image", "Light up phones", "Party on another screen") and up-to-date hints in all languages.

### Fixed

- Search: the suggestions under the search field (recent searches, results) were covered by the page behind them and looked see-through. The top bar now sits above the page.
- Party without lyrics: "Loading lyrics…" was cut in half and could slide under the title when the controls hid. It now sits fully in its own row under the controls and moves along with the title.
- Library: hovering the collapsed library button showed both icons on top of each other.
- Party: no more stutter or freezing between the lyrics search and "no lyrics". Songs without Spotify analysis get their beat as soon as a tempo is known, light plans are computed in idle time, and better beat data blends in over 1.5 s.
- Lyrics: "Loading…" fades out before the layout switches, the layout changes at most once per song, and a late "instrumental" result no longer replaces lyrics that are already shown.
- Party: the section light wipe glides over two beats with a soft edge and a short trail instead of jumping across the screen; the whoosh has a tapered tail and alternates direction.
- Party: glows no longer show rings or colour bands – finer glow images with dithering, a new glow under the progress bar in its three colours, and the flash colour fades instead of switching.
- Party: a more even frame rate – the cap divides the measured refresh rate (144 Hz → 72 fps), the stage thread paces itself, and quiet passages only drop to 30 fps when no effect is running.
- Party: effects never start hard, the crash follows the downbeat, the stutter the beat grid, 808 rings run their course, wrap-arounds no longer pop, quality changes crossfade, and moving heads pan instead of jumping. At the drop one picture leads instead of five at once.
- "No flashes" now also calms scratch, siren, stutter, airhorn and drop looks; a test checks there are at most three strong brightness swings per second.
- Reset and backup now include the album panel, clock date and recent playlists.

## [1.28.0] – 2026-11-20

### Added

- A song menu in immersive mode, so you never have to leave it to do something with the current song. Open it with the three dots under the title, a right-click anywhere (also in party mode and the clock view), "Song menu" in the "More" menu, or the M key. It lets you like the song, add it to a playlist or a new playlist named after the song, add it to the queue, exclude it from your taste profile, start a song radio, go to each artist or the album, copy the song link and share it as a picture. Going to an artist or album closes immersive mode smoothly and opens the page.
- The A key opens "Add to playlist" directly in immersive mode.
- Podcasts and audiobooks in immersive mode: buttons to skip 15 seconds back and forward instead of shuffle and repeat, and the playback speed in the song menu.

### Changed

- The queue in immersive mode can now be edited: click a song to play it, remove songs with the minus button, clear the songs you added, and see what played recently below.

### Fixed

- Party mode now shows low notes. Before, only short kick drum hits reached the light, so held bass lines, long 808s, an organ's pedal notes or an upright bass without drums barely showed. Now the floor light and the glow above the crowd stay lit while the bass plays, a new low note gives a small push, the crowd moves a bit more in bass-heavy parts, and the 808 glow fades out with the 808 itself. Songs with little or no bass, like solo violin, a cappella or quiet piano, stay calm. With "No flashes" the pushes are much softer.
- Party mode finds the matching part of the song for the audio preview much more often, and places it more accurately. This makes sound effects and instruments from the preview line up better with the music.
- Spotify no longer gets slower the longer it stays open. Every time you opened the Mirage settings, the closed settings window stayed in memory for good; after a long evening that added up to tens of thousands of hidden elements and noticeably slower clicks and scrolling. Memory now stays flat, no matter how long Spotify runs.
- Mirage no longer lowers your performance preset by mistake after starting Spotify and then minimizing it or switching away. The short speed check counted the time in the background as slow frames and switched to a lighter preset for the next two weeks.
- Starting Spotify with Mirage is smoother: the first cover colours are worked out without a short freeze of almost a tenth of a second, and Mirage starts up in smaller steps so Spotify stays responsive while it loads.
- Coming back to Spotify after a long time in the background no longer makes Mirage catch up on every single page change it missed in one go.

## [1.27.0] – 2026-11-19

### Added

- Song changes in party mode feel like a DJ mix. Over the last bars of a song, the light already drifts into the next song's colours, stage lights and tempo, the crowd calms down and holds its breath, and the first beat of the new song lands with a hit. Skipping a song crossfades quickly without a flash. If the queue changes at the last moment, the light follows the new next song.
- Guests can react from their phones with heart, fire, applause and wow. The reactions rise as small lights from the crowd on the party screen, to the left and right of the lyrics and the song title. Many taps at once make one bigger wave instead of a flood, each phone counts at most once every 0.7 seconds, and with "No flashes" the crowd lights glow softly instead of flickering. You can turn reactions off in the party settings.
- Two new visualizer styles. "Wave field" is a calm, flowing field of light lines in your cover's colours: the music lifts it and every beat sends a wave out from the cover. "Cover particles" lets the cover break apart into glowing pieces on drops and big moments and slowly puts it back together. Both are lighter on "Light" and do nothing on "Calm".
- Album journey: when you play an album, the cover view shows its track list next to the cover. You see what you've heard, what's playing with its progress, what's still coming, how long the album still runs and, when Spotify has them, the credits of the current song. Click a track to play it. Turn it on or off with the album button at the top right.
- Clock view for listening in the background: a large clock with the date, the current song in small, and a soft light in the cover's colours. It barely moves, uses almost no power and shifts by a few pixels every minute so nothing burns into the screen. Open it with the clock symbol in the view switcher or the 6 key; click the time to show or hide the date.
- Duets in the lyrics: each singer gets their own colour taken from the cover, and lines sung together show both. Mirage recognises singers from word-by-word lyrics (AMLL) and from names written in the lyrics ("Name:", "[Verse 2: Name]", "[Name & Name]"). Karaoke fills each word in the singer's colour. Turn it off with "Colour each voice" in the settings.
- The mini player (picture-in-picture window) now has the Mirage look: cover colours, glass, the round play button and the coloured progress line. Its colours follow the song while it is open.
- New Spotify pages in the Mirage look: the new song page, concert pages, venues and your saved concerts, the taste profile, the bell feed, the new Browse page, video feed tiles and the "on tour" cards in This Is playlists.
- After a Spotify update, Mirage checks the new version once at startup and says so in a small note: "Spotify 1.3.10 detected – Mirage runs as usual". If something it relies on is missing, the note says exactly what, with buttons to open the help and copy the diagnostics. It shows once per version, never on a fresh install, and closes by itself.
- Search in the settings got smarter: it finds names and hints in your language and in English, highlights the matches, shows only the sections with results and keeps the window from jumping. Ctrl + F or / jumps into the search, Esc clears it, Enter jumps to the first result.
- After the first-start intro, three short pointers show where the immersive button, party mode and the settings are. They show only once and can be skipped.
- The overlay app's party lights now also work with Nanoleaf (panels, Shapes, Canvas, Lines), LIFX bulbs and strips, and Yeelight bulbs. Everything stays in your home network, without any account or cloud. Find them in the setup assistant or the settings, pair Nanoleaf with its power button, and switch on "LAN Control" for Yeelight in its app. Nanoleaf panels and LIFX strips show a colour gradient, and all three respect "No flashes", the maximum brightness and the timing per light. When the party ends, they go back to how they were.

### Changed

- The immersive view now scales with big screens: on a 4K screen or TV without Windows scaling, the top bar, menus, title, buttons, lyrics, album list and clock grow with the screen instead of looking tiny.
- In smaller windows the immersive view stays tidy: the top bar tightens, and below about 960 px the view switcher moves to its own row. Cover, lyrics and mix keep two columns down to small windows, with slightly smaller buttons that wrap instead of running off the edge.
- When the next song's title is longer or shorter, the title block glides to its new place instead of jumping by a line.
- Mirage uses much less CPU in the background. With the window minimised or hidden, the immersive view no longer draws anything, even if Spotify keeps asking for frames. The cover view redraws only a few times per second while nothing moves, and the playing row in track lists no longer keeps the processor busy. Nothing looks different.
- Instrument and sound-effect recognition in party mode was tested on 201 real song previews and is now more reliable. It finds trap 808s, acoustic guitar, distorted guitar, hi-hats and kicks far more often, and no longer mistakes choirs for strings, bluegrass banjo for hi-hats, or country and jazz grooves for sidechain pumping.
- The light pictures for instruments and effects now follow how sure Mirage is: soft when it is only just sure, full when it is certain.
- Pads, bells, organ and scratch pictures no longer come from the song preview, because the test showed they could not be told apart reliably.
- Backing vocals in brackets are now smaller and quieter, and when they come at the end of a line they sit just below it. Labels like "(Chorus)" or "(x2)" are no longer treated as backing vocals.
- During an AI DJ announcement the party kicker shows "DJ", and short DJ comments no longer switch the stage to calm and back. Songs the DJ plays get the full show.
- All newer texts (party games, drinking games, photo wall, guest rules, look & performance, lyrics sources, genres and more) are now translated into all 14 languages instead of falling back to English.
- The Mirage Overlay app is now available in Ukrainian too, and all new texts of this version are translated into all 14 languages.
- Checked against Spotify 1.3.10: volume and mute keep working with Spotify's new volume handling, and old style rules for parts Spotify no longer has were tidied up.
- The nightly compatibility check now also tests the newest Windows version of Spotify, not just the Linux one.
- The buttons at the bottom of the guest phone page are a little tighter on narrow phones, so longer words fit.
- Party games no longer use emojis. Game icons, medals, results (timing, notes, singing along), the guest phone page, the game host list and the phone remote now use line icons in the Mirage style that take on the song colours. Medals are gold, silver and bronze with a hint of the cover colour, also on the shareable result image. Screen readers still hear "Place 1" and so on.

### Fixed

- Party games: the game's icon in the header of the big screen card was invisible; the colour dots next to names in the rankings on guest phones were stretched into ovals.
- Immersive view: in windows narrower than about 1220 px, the view switcher (including the clock tab) overlapped the buttons in the top right.
- Immersive view: below 900 px the lyrics view had no room for the lyrics, and the play button in the mix view got squashed.
- Immersive view: the tab highlight no longer grows out of the corner the first time you open the view.
- Album journey: the track list's scrollbar now matches the glass panel instead of showing the grey default bar with arrows.
- AI DJ announcements in the current Spotify version are now recognised, so the stage calms down while the DJ talks.
- Previews that fade in from silence no longer confuse the instrument recognition.
- Light schemes: placeholder text in search and input fields was white and could not be read.
- Light schemes: the listen counts in your Wrapped Top Songs playlist are now dark enough to read.

## [1.26.0] – 2026-11-18

### Added

- Lyrics now drive the stage. Words like fire, rain, love, stars, gold, ocean, thunder, colours, "hands up" or a sung countdown trigger pyro, light rain, star fields, gold glitter, colour washes, crowd jumps and more, in many languages. Each effect has a cooldown and fits the song's energy.
- New musical moments in party mode: a bigger last chorus, key changes, stops and comebacks, guitar solos, a cappella parts, call and response, the first beat and the outro. Drops get a different look each time.
- Party mode reacts to many more instruments and to sound effects. From the song's 30-second preview (analysed, never played) and Spotify's audio analysis, Mirage recognises kick, 808 bass, hi-hats, cymbals, distorted and acoustic guitar, piano, strings, pads and bells, plus effects like risers, noise sweeps, impacts, sub drops, stops, tape stops, reverse cymbals, sidechain pumping, sirens, scratches and air horns. Each gets its own soft light picture on the stage, only when Mirage is sure, at most a few at once, and calmer with "No flashes", Light and Calm.
- Party mode always shows a tempo. Without Spotify's beat data, Mirage works it out from the song's 30-second preview, which is only analysed and never played. Estimates are marked with "≈".

### Changed

- Genre detection uses Apple Music, Deezer, Spotify and hints in the title and artist name together, and falls back to a neutral style when unsure instead of guessing wrongly.
- The menus at the top right of the immersive view have a new, consistent look with icons instead of emojis. They spring open from their button, close when you click outside or press Esc, and only one is open at a time. The buttons are readable in the light Pearl scheme too.
- Podcasts, audiobooks, ads and DJ announcements get a calm light in party mode instead of a beat show, and their titles are not looked up online.

### Fixed

- Seeking, scrubbing and song changes in party mode no longer make lights, beams or colours jump. They glide to the new position instead, and light colours no longer flicker with the melody.
- Lyrics no longer pop or jump when a better version (synced, word by word) arrives, and they no longer go blank on song changes.
- Switching between immersive views no longer freezes the visualizer for a moment.
- Opening and closing the immersive view fades smoothly, even when toggled quickly, and no longer leaves background loops running.
- The track list's column header no longer lets the action bar or rows show through when it sticks at the top of album and playlist pages.

## [1.25.0] – 2026-11-16

### Changed

- Party mode reads songs more like a person would. Drops land on the real chorus far more often, there are about five times fewer false drops, and the beat grid sits better on the downbeat. This was tested against about 5,000 real song previews across genres.
- The crowd now follows the song's parts. It gets calmer in verses and breaks and jumps on the chorus and the drop.
- Genre names from Apple Music are recognised in more languages, and tempos from Deezer no longer show up at double or half speed.
- New, clearer performance menu: the sliders are easier to read and cost the same performance.
- The visualizer styles look sharper and softer at once: colours from the cover, gradient bars, smooth curves and glowing particles. Their glow follows the song's parts and drops.
- Party sparks, light rain and moving-head beams are drawn as soft light.
- The immersive background blur is prepared once per song, which saves graphics work on every frame.

### Fixed

- Song changes in party mode stay smooth. The crowd used to repaint its people for every in-between colour of the light crossfade, which halved the frame rate for about two seconds after each change. It now uses the song's calm base colours and spreads the repaint over a few frames. The power-saving 30 fps for quiet passages no longer kicks in during the first seconds of a song, and only after 3 seconds of real quiet.
- Song changes no longer briefly show "Loading" for lyrics that are already there. The background image is prepared in the background and ahead of time for the next song, and party mode looks up the next song's genre in advance.
- The visualizer ring now stays on the cover in every frame. This holds while the cover glides to a new place, pulses or shakes, and when you switch views or open a side panel. Before, the ring could sit next to the cover for up to half a second.
- The cover's shake on strong beats is now a smooth wobble instead of random jumps.
- The cover tilts towards the mouse with a smooth spring. Pulse and sway glide between frames even at 30 fps (Light, energy saver).
- The spinning vinyl and the ambient background no longer stutter, and changing songs during a fade no longer makes the background jump.

## [1.24.1] – 2026-11-15

### Changed

- New README in English and German, written for everyone: install in a few steps, a picture tour, party with friends, the overlay app, help and privacy in plain words.
- New demo page: try the theme live (covers, colour schemes, immersive views, a party with a drop), see how guests join, and preview the overlay app's styles and how it connects to OBS and your lights.

### Fixed

- Karaoke: if the singer's phone misses the details of the part to sing, it gets them again, so the score always works.

## [1.24.0] – 2026-11-15

### Added

- **Repairs without a new release:** Mirage loads a small file from its repository (`remote/fixes.json`) and applies matching fixes after a Spotify update: new selectors and plain CSS, never code. It can be switched off in the settings.
- **One broken part no longer stops the rest:** if a part of Mirage fails to start, everything else keeps running, a note names the part, and it is listed in the diagnostics.
- The phone page reloads itself once when the theme speaks a newer message format, and says so clearly if that does not help.
- **Overlay app repairs and updates the theme:** after a Spotify update it notices that Mirage is gone (Windows) and puts it back with one click, and the tray menu offers a new theme version when there is one. Both only on a click, because Spotify restarts once.
- **Nightly Spotify check:** a workflow unpacks the newest Spotify client every night and opens an issue when a rule of the theme stops matching. `npm run check:selectors` does the same for the installed Spotify.
- **Karaoke game:** one guest sings a 30–45 s part of the current song with synced lyrics; their phone listens and scores timing, notes and singing along (0–100, with a breakdown). Scoring runs entirely on the phone: the recording never leaves it, only four numbers are sent, and the microphone is released when the part ends. In loud rooms the phone measures the room first and weights timing more.
- **Photo wall** (off by default): guests send a photo from their phone; it appears only after you approve it in the side panel, then floats in as a small polaroid at the screen edge. Photos are re-encoded on the phone (orientation fixed, location and all metadata removed, max 640 px), sent end-to-end encrypted in checked chunks and kept only in memory until the party ends; one per guest every 30 s, five per guest per party.
- **318 party styles in 17 families** (was 69): electronic and hip-hop sub-styles, every major rock and metal subgenre, K-pop to OPM, Latin America, Africa & Caribbean, Middle East, Europe, country and folk, jazz and blues, gospel, classical eras, calm, experimental, kids, holidays and spoken word. Detection picks the most specific match (“latin trap”, “corridos tumbados”, “melodic death metal”) and combines regional words sensibly (Apple's dance genre “Hardcore” means gabber, Spotify's “hardcore” means punk); the style list in settings is grouped by family and has a search field.
- **The show follows the mood** of every song and every part of it (tempo, loudness, major/minor, brightness, rhythm, held notes, optionally the lyrics): a euphoric drop, a tender break and a sad bridge each get their own colours, pace, haze, beam width and particles.
- **Scenes within a song:** the light show changes between looks that suit both the style and the current mood, always on a downbeat at a phrase boundary, never the same scene twice in a row; each song has its own sequence, the same every time it plays. Scenes can borrow from related styles when the feeling fits.
- **Lyrics:** recognised more reliably (feat. and film suffixes, “&”/“and”, several artists, other scripts and transliterated names, language versions, instrumentals); new sources Kugou (time-synced) and, for karaoke, the AMLL word-by-word collection; all sources are asked at once, the first result appears immediately and is upgraded in place without the view jumping.
- **Lyrics on time:** lyrics from other sources are shifted or stretched to the vocals when the audio analysis is confident; manual timing (E) and tap calibration still have the final say. If Spotify only has plain lyrics, a time-synced version of the same text is used.
- **Party mode plans every song section by section** (intro, verse, pre-chorus, chorus, drop, break, bridge, outro): each part has its own brightness, motion speed, colour grade and allowed effects, and every change lands on a downbeat. Builds tighten toward the drop, the last beat before it goes dark, and a light wipe and colour swap mark the start of a chorus, drop or bridge. The visualizer views follow the same structure.
- **Style signatures:** house pumps with the kick, techno runs long hypnotic scanners, trap hits hard on the 808 with half-time sweeps, drum & bass runs double-time, rock fires a light wall on the chorus downbeat, ballads breathe over two bars with a follow spot on held notes, latin lights up on syncopated accents, EDM gets the full build/drop drama.
- **New party crowd:** real silhouettes with shoulders, necks and 17 hair and headwear styles, varied builds and clothing, rim light in the song colours from the stage, rows that fade into the haze, arms with elbows, staggered reactions to the beat and a crouch before the drop. The concert hall sits in velvet seats and the living room has a few friends dancing along. It is cheaper to draw than before.
- **Quick “Look & performance” menu in immersive mode** (the ⋯ button, or key O): switch Full / Balanced / Light / Calm, Energy saver and No flashes without opening the settings.
- `npm run ui:shots` renders Spotify's real stylesheets with Mirage in a hidden window, for visual checks without Spotify.
- **Five new games:** *Older or newer?* (two clips, guess which came out first), *Cover puzzle* (the cover goes from blocky to sharp while the music stays off), *Song duel* (the room votes, the winner takes on the next song), *Tournament* (3 to 6 games in a row with placement points and a podium) and *Music bingo* (every phone gets its own card; the PC checks every claimed row).
- **Teams:** quizzes and races can be played in 2 to 4 even teams, with team scores next to the individual ones.
- **Remote control for your phone:** playback, volume, intensity, location and games behind a separate signed QR code in the party settings.
- **Song wishes:** paste a Spotify song link instead of searching; new rules for wishes per guest, a block list, no explicit songs and auto-queue at N votes.
- **Light wave:** phones can light up in turn or in colour groups instead of all at once.
- Phones that cannot vibrate (iPhone) can switch on a quiet click on the beat; guest reactions rise quietly at the screen edges and can be switched off.
- The phone page speaks all 14 Mirage languages and can be added to the home screen as a full-screen app.
- New opt-in setting *Also recognise instruments from the sound*: guesses piano and distorted guitar when the credits name no instrument (can be wrong).
- **Overlay app:** *Fast Hue (Entertainment)* streams 50 colour frames per second to a Hue entertainment area over the app's own encrypted connection, falling back to normal Hue control on any error (off by default; not yet tried with a real bridge). The first-start setup can find, pair and test lights.
- **Guests have a name and a colour:** picked once on the phone; the lobby, scores and song wishes show whose they are. The lobby on the big screen shows who is in and how many players are still needed.
- **Join late, keep your points:** guests can jump into a running game, and keep their points after a reload or a lost connection. The phone page shows clearly when it is offline and reconnects by itself.
- **Game host on the phone:** a separate host QR code (behind a button in the games panel) lets one phone start, skip and end games and correct points. Host commands are signed, guests cannot send them.
- Quiz difficulty (easy, normal, hard), an optional decade filter, and a playlist as the source of quiz songs instead of the queue.
- Play without phones: number keys answer, Space is the buzzer, Enter starts.
- After a game, save the ranking as an image.
- **No flashes:** a switch for photosensitive eyes removes strobe, blinders, drop flashes and the lyric burst. It is on automatically when the system asks for reduced motion. All flashes now share a hard limit of three per second.
- **Lyrics are kept on your device** (up to 500 songs) and song analyses for the last 300 songs, so both are there at once and offline. The next song is prepared about 20 seconds before the current one ends.
- **Not the right lyrics:** a button marks the result as wrong for that song and tries the next best one. Live versions and remixes no longer get the timed lyrics of a different recording.
- Romanization also covers Russian, Ukrainian, Bulgarian, Serbian, Greek and Hindi lyrics.
- DJ panel: **Apply order** sorts the upcoming songs by key, tempo and energy curve, with undo.
- Six more instrument moments: drum solo, bass, synthesizer, accordion, flute and harp (only when the credits confirm them).
- Settings: each section can be reset on its own, and Esc clears the search.
- **Keyboard and screen readers:** immersive mode and settings are usable without a mouse, every control has a name and state, and song changes are announced.
- Installer: `install.ps1` installs Spicetify if missing and works as a one-line install; new `install.sh` for macOS and Linux (not yet tried on a real machine).
- Overlay app: Hue and Home Assistant credentials are stored encrypted, room lights get a maximum brightness, single lights can be left out, WLED and OpenRGB return to their previous state, and each light system gets its own timing with a blink test.
- `npm run check:contrast` checks every accent colour pair against 2,617 synthetic covers; `npm run test:phones` tests the phone page with phone emulation in Chrome.

### Changed

- Play, pause, skip and seek go through one small layer of Mirage's own with a direct fallback to Spotify, instead of relying on single Spicetify helpers.

### Fixed

- **End on the host phone** closes the final screen of a game or tournament at once; the button no longer gets rebuilt under the finger when the next state arrives.
- The cover-colour wash under page headers (artist, playlist, album, podcast, concert pages) and at the top of Home fades out smoothly instead of ending in a hard line through track lists and card rows.
- Header info lines no longer show doubled dots (“2022 • • 14 songs”).
- The current lyric line no longer flickers back on pause or right after a song change; LRC `[offset:]` tags are honoured.
- Party mode sometimes took key and mode from the wrong section.
- **Play buttons** on headers, cards and the player bar are one crisp, round accent button again: no square behind the icon, no pulsing halo, no spinning ring. Selected filter chips are readable, selected tracks keep their highlight on hover, the playing row no longer turns olive on warm covers, and outlined “Follow” buttons are styled again on Spotify 1.3.
- **Immersive mode gives memory back:** closing it or leaving the party view stops the stage's background thread and frees its images, the large canvases and Canvas videos; a window hidden for 30 s frees them too. Beat analysis stays in memory for the last 8 songs (older ones come from disk), and game sounds release the audio device after a minute of silence.
- Drops in party mode often landed one beat early.
- Share cards and the game result card shrink long titles before cutting them, so a game name is not cut to “Ich hab noch …” when Mirage's font is missing.
- The host buttons on the phone no longer jump away when a guest joins, so a tap on Start is never lost.
- The nightly Spotify check now unpacks the client correctly, and the selector check no longer counts Spicetify's own files as Spotify.
- **Party mode with big crowds** (stadium, festival, concert hall) redrew every person in every frame; the stage is about eight times faster and runs at 60 fps again, with an identical picture. Startup also does about 17 % less work.
- **Pearl (light scheme):** immersive mode keeps its bright accents, buttons and chips get white text, page titles are no longer invisible. Text selection, background vocals and Jam avatars are readable on every cover; the contrast check passes with no known weakness.
- Invisible text on the artist-pick badge and invisible ticks in Spotify's checkboxes.
- Library rows, context menus, the page header and the small cover are found by role or test id first, so they survive Spotify renames better.
- *No flashes* now also reaches guest phones, the overlay's edge light, the OBS party source and room lights; the overlay never flashes more than three times per second.
- Overlay app: importing settings with a different Hue bridge or Home Assistant address deletes the stored key instead of sending it to the new address, and only the settings window may change these addresses.
- Overlay app: windows are created when needed and closed when idle, and background checks pause while Spotify is not running.
- On deep blue and violet covers the second accent colour could be too dark for lyrics, the title gradient and the play icon.
- The readability guard could pick the less readable text colour on mid-bright backgrounds.
- Mirage now stands still when nothing plays: timers and animations rest while Spotify is paused or hidden, and several surfaces no longer blur what is behind them.
- Saving the night as a playlist asks first and never creates a second playlist for the same party.
- Changing a light setting during a party could make Hue and Home Assistant restore party colours.
- The overlay's settings window no longer receives the Hue key in plain text.

### Tests

- `npm run test:phones` now also runs the phone page in WebKit, the engine behind Safari on the iPhone (Playwright), here and on every push.
- The games test no longer depends on the language of the test machine, and the mute button test repeats a click that missed.

## [1.23.1] – 2026-11-12

### Removed

- The pause screen is gone completely, including its setting.

### Fixed

- **Muting never worked in current Spotify versions:** Spicetify's mute clicks a button that no longer exists, so the start of a song stayed audible in guessing games, Keep singing never went silent, and the mute button in immersive mode did nothing. Mirage now sets the volume itself and restores it afterwards.
- A jump right after a song change could get lost and the song played from its start. It is now repeated until the song is in place.
- Guessing games no longer stop when the queue is small or holds only one artist.
- Tap race and Beat hit could show a score that was too low on the big screen when a message got lost. Phones now repeat their score.
- **Empty pink box in the player bar:** Spotify's new key badge next to the BPM (and a few other labels on coloured backgrounds) had invisible text.
- Lyric games reuse lines correctly across songs, and a phone can answer again when a media key changed the song during a round.
- **Spotify 1.3.9:** filter chips, the playing row in track lists, Spotify's own lyrics view and the sections on Spotify's settings page had lost their Mirage look after the update.

### Tests

- `npm run test:games` plays all 20 games end to end, silently: the real theme and phone page over a real MQTT relay, three guests joining by scanned QR code, with real mouse clicks. It also runs in CI.
- `npm run check:spotify` compares the test's Spotify stand-in with the installed Spotify and Spicetify.

## [1.23.0] – 2026-11-06

### Added

- **20 party games:** new are Intro flash, Real or fake?, Tap race and Keep singing (the music goes silent in the middle of a song and comes back: are you still in time?).
- **Drinking games (18+):** Never have I ever, Sip quiz, Word alarm, Who would … (sip edition) and Sip wheel, plus an optional setting for sips in every quiz. Nobody has to drink, water counts too.
- **Sound effects** for the games on the big screen, with a volume setting, and quiet feedback on the phones with a 🔊 switch.
- **Play again button** for the guessing games, so a clip can be heard a second time.
- **QR scanner on the phone page:** guests who opened the page without a link can scan the code with the camera or paste the link.
- **Lyric state icon** next to the title in all immersive modes, with the details on hover. It replaces the "No lyrics for this song" and "Instrumental" messages.

### Changed

- **Songs in guessing games play only as far as needed:** a clip of adjustable length, then the music stops until the answer is revealed. The reveal plays the song again.
- **Players have 2 minutes to join** instead of 30 seconds, adjustable from 30 seconds to 3 minutes.
- **Beat hit** has a display on the big screen (a ring and four lights on the real beats, BPM, race bars) and now scores the intervals between your taps. It can also be played alone.
- **Game visuals:** names light up once someone has answered, an equalizer shows when music plays, the time turns red at the end, and the reveal shows the cover.
- **Better game rounds:** Real or fake? jumps to the real line on the reveal, Fastest finger signals on the next beat, the Hot potato fuse speeds up, Word alarm runs over several songs, Who would most likely shows the crowd's hands going up, and song titles leave out additions like "Remastered" or "feat.".
- Only one menu is open at a time in immersive mode: a new one closes the previous one.

### Fixed

- **Song start was audible in guessing games**, which could give away the artist. The song stays muted until it has reached the right spot. Intro flash starts at the beginning on purpose.
- **Questions could be about the wrong song** with shuffle or autoplay. The game now changes the song first and asks about the one really playing.
- **Songs could be controlled during a game:** next, back, play, seek, shuffle, shortcuts, Stream Deck and the overlay are locked in games with music. Media keys cannot be blocked, so the game corrects itself: a pause resumes, and a skip restarts the same round with the new song.
- **Black stripe at the top of the phone page**, caused by an empty note bar.
- Beat hit on the phones could miss every tap when the song had no beat data.
- The pause screen no longer appears on top of a running game.

### Removed

- Cover puzzle.
- QR code on the pause screen.

## [1.22.0] – 2026-11-05

### Added

- **Six more party games, eleven in total:** Name that song, Next line, Beat hit (tap along, the tightest timing wins), Fastest finger, Hot potato (a bomb travels from phone to phone) and Who would most likely …? (guests vote for each other).
- **Game settings** in the games panel: rounds, time per question, time to join, battle and beat length, break between rounds, bonus for fast answers, large or compact game card, which wheel fields are used, and your own wheel fields.
- **Lobby for every phone game:** QR code and the names of everyone who joined on the big screen, with a Start now button. Skip round is in the games panel.

### Changed

- **New game design on the big screen and the phones:** the same coloured answer tiles A to D on both, a time bar, round dots, a podium at the end, right-or-wrong feedback with the points you won, and a real colourful wheel of fortune.
- **Fewer buttons in party mode:** the top row is now games, QR code, wishes, More and full screen. DJ, poll, recap, confetti, other screen, film, add to playlist, devices, timer, share and shortcuts moved into the new More menu.
- A round ends right away once everyone has answered (Who's singing?, Name that song, Who would most likely).

### Fixed

- **Phone taps got lost:** poll buttons were rebuilt with every message (8 times a second), and every tap tried to enter full screen again. Answers, joins and taps are now sent more than once and are sent late if the phone was offline for a moment.
- **Hidden songs were revealed on reload or join:** a phone first showed the last message kept by the relay, which could be older than the hidden round. Kept messages now only count if nothing live arrives. Wish lists, next-song info and word effects no longer give away the answer either.
- A phone whose clock was more than a minute off could not join at all.
- **Cut-off content on the phone page:** game cards could not be scrolled up to their first lines, long lyrics ran into the buttons, the button rows could be wider than small screens, and landscape mode overlapped.
- Your answer and your elimination are remembered if you reload the phone page during a round.

## [1.21.0] – 2026-11-05

### Added

- **Five party games** – start them with the new game button in party mode. Guests play on their phones through the live link, the big screen shows the game and the scores:
  - **Who's singing?** The next song starts hidden (title, cover and lyrics are covered) – who names the artist first? Five rounds, fast answers score more.
  - **Lyric gaps** An upcoming line appears with a missing word; it's solved the moment it's sung. Needs a song with time-synced lyrics.
  - **Music stop** The music stops suddenly: tap too early or too slowly and you're out, until one is left.
  - **Dance battle** Two teams shake their phones for 30 seconds (tapping counts too, if a phone has no motion sensor).
  - **Wheel of fortune** Spins on the big screen and sets something off – confetti, hands up, next song, a new venue, a guest's wish … No phones needed.

## [1.20.0] – 2026-11-05

### Added

- **Four new visualizer styles:** Galaxy (spiral arms of light around the cover), Mountains (three ridges made of the spectrum), Oscilloscope (a ring of light swinging in overtones) and Shattered cover (the cover breaks into tiles on the beat and pieces itself back together).
- **DJ panel in party mode:** shows tempo and key (Camelot) of the current song and which songs in your queue fit best next – by key, tempo and energy – with one click to play them next.
- **Keep the energy** (off by default): if the next song would break the mood, a better fitting one from the queue moves up, and it's skipped at its old place so nothing plays twice.

### Removed

- The drop countdown and the announcements from 1.19.0 – they added more noise than fun.

### Fixed

- Phone lights, lighters and camera flashes from the back rows shone through the people in front; they're now hidden behind them.

## [1.19.0] – 2026-11-05

### Added

- **Party moments:** a big **drop countdown** on the last four beats before a drop · **hands up** – in the chorus the whole crowd throws both hands in the air · a **camera flash storm** at the first big chorus and the last big drop · **floor fog** drifting behind the crowd, coloured by the lights · a **drone light show** in open-air venues on the first big drop (heart, star, circle or wave) · a **confetti cannon** on key <kbd>C</kbd>, a button at the top or the Stream Deck. Each one can be switched off in the party settings.
- **A more varied crowd:** long hair, afros, ponytails, beanies, hats, short hair and three body builds.
- **Key colours:** major keys light a little warmer, minor keys a little cooler, with a hint of each section’s key. **Tempo changes** are followed – half time, double time or a different tempo in a breakdown changes how the crowd dances.
- **Pause scene:** when the music pauses in party mode, a calm scene with the song and the QR code for phones.
- **Announcements:** type a message (or pick “Food is ready!”, “Last song!” …) – it shows big on the party screen and on every phone.
- **Guest vote:** the guests vote on the next three songs on their phones for 45 seconds; the winner plays next.
- **Reactions:** guests send 🔥 ❤️ 🙌 😂 🎉 👏 from their phones – they float up over the party screen.
- **Party recap:** save the night as a Spotify playlist with one click, plus a guest ranking (whose wishes were played, who voted most).
- **Phones:** the live page now speaks all 14 languages, tells you when your wish is next (also as a notification if you allow it), and reconnects by itself – right away when you unlock the phone again.
- **Library:** “Remove duplicate songs” in the playlist menu (exact duplicates and songs that are probably the same) and, if you switch it on, tempo and key (Camelot) in track lists.
- **Overlay app:** two new styles – **Mini bar** and **Cover bubble** –, a short **setup wizard** on the first start, and **export/import of settings** (without the Hue key and the Home Assistant token).
- **Report a problem:** a button in the settings opens a pre-filled GitHub issue with the diagnostics; the diagnostics now include the last errors.

### Changed

- **Update watch:** after a Spotify update Mirage checks the new version after three minutes instead of twenty and says whether everything fits.

## [1.18.0] – 2026-11-05

### Added

- **Word pictures in party mode** – sung words get a fitting picture: a warm glow and sparks for “fire”, rain for “rain”, little hearts, falling stars, snow, money, petals, a crown, birds, butterflies, fireworks, balloons and about 40 more. Around 65 ideas in 45 languages and almost 20,000 word forms, from English, German and Spanish to Japanese, Korean, Chinese, Hindi (also romanized), Arabic, Turkish, Russian and Swahili. The song’s language is recognised from its lyrics; for other languages the English translation helps. The sung word glows briefly in the picture’s colour. Deliberately subtle: at most one picture per line, pauses in between, never more than two at once – and the crowd always stays clear. On by default, switch off under Party → Word pictures. Phones on the live link show the same pictures.
- **Party on the TV – rendered on your PC.** “On another screen” now lists TVs in your network: Chromecast, Google TV and Android TV as well as DLNA smart TVs (Samsung, LG, Sony, Philips …). The overlay app records the party in full screen with your PC’s graphics and streams the finished picture to the TV (1080p, 30 fps) – the TV only shows video, it doesn’t compute anything. Only the picture by default; “Send the sound along” puts the PC sound into the stream so picture and sound stay in time on the TV. Windows’ own wireless display (Miracast, Win + K) is one click away too – then the TV is a second screen.

### Changed

- **No more jumping without lyrics:** when a song has no lyrics, title, artist and controls now glide under the cover – once, when it’s clear there’s no text, instead of jumping back and forth twice on every song change.
- The “On another screen” button is always there in party mode (it used to hide when Windows couldn’t list screens).

### Fixed

- Korean lyrics with particles (별이, 별을 …) were missed by the word recogniser.

## [1.17.0] – 2026-11-05

### Added

- **21 more party styles** – melodic techno, hard techno, future bass, electro swing, breakbeat, boom bap, dancehall, cloud rap, hard rock, post-rock, ska, emo, J-pop & anime, musical, Christmas, Celtic & Irish, Balkan, amapiano, lo-fi, neoclassical and acoustic, each with its own light language, crowd moves and venue.
- **Five new venues:** outer space (starfield, a glowing planet, shooting stars on big hits), a neon street with flickering signs and a wet floor, a pub with swinging bulbs, a ski hut with snowy peaks and falling snow, and a desert night with dunes, moon and a fire glow.
- **Govee lamps and strips** in the overlay app – found in your network with one click (switch on “LAN control” in the Govee app); their colour follows the beat, and afterwards they return to how they were.
- **Home Assistant** in the overlay app – every light Home Assistant knows (Zigbee, Matter, MQTT, Wi-Fi bulbs …) plays along. Enter the address and a long-lived access token; Mirage saves the lights' state as a scene before the party and restores it afterwards. You can limit it to chosen lights.

### Changed

- **Smoother song changes:** the colours glide into the new cover over about a second and a half instead of jumping, a change of venue cross-fades instead of cutting, the crowd catches the new beat gently instead of twitching into a new pose, and the light between two songs only dims a little and for at most 2.5 s – no more dark hole on seamless transitions.
- **The canvas button is always there** in cover, lyrics, visualizer, mix and party view. Without a canvas it is faded and says why when clicked – the song has none, or canvas is switched off in your Spotify account.

### Fixed

- Canvas videos never appeared: Spotify renamed a field of its canvas query, so every request failed.
- The Home Assistant token and the Hue key are no longer sent to the overlay window or OBS sources.

## [1.16.0] – 2026-11-05

### Added

- **Canvas videos in immersive mode, per view.** When a song has a canvas, a film button appears at the top – it switches the canvas on for just this view and is off at first. Cover, visualizer, mix and party play it inside the cover (round in mix and party), the lyrics view also lays it softly behind the text.
- **Song wishes belong to party mode now:** a wish button with a counter in the top bar, the list in the side panel with covers, who wished for it and the votes, and a short notice gliding in when a new wish arrives – also when the controls are hidden.

### Changed

- **Party mode stays calm:** camera rides, camera cuts and 3D depth are gone – the constant zooming and shifting was more distracting than fun. The camera kicks on accented beats are off for everyone; they can be switched back on in the party settings.
- **Phone page redesigned:** the current cover in the song card, a toolbar with symbols, and a wish sheet with handle, close button and a search field with a magnifier. The keyboard no longer covers the sheet – it stays above it on every phone.
- **Richer vibration on the phones.** Websites can only switch the vibration motor on and off – browsers give them no strength setting (only apps get that, and iPhones don't let websites vibrate at all). Mirage now makes strength the way a dimmed LED does: in 16 ms slices the motor is on for only part of the time. Each part of the song feels different: a firm buzz on the downbeat that grows with the energy, light taps on the backbeat in loud parts, ticks that get denser and stronger during a build-up, a swell into a long, full vibration on the drop, and nothing in quiet parts. The vibration button now steps through off, gentle, normal and strong, with a sample buzz each time.

### Fixed

- Buttons in the immersive top bar that should be hidden (party recap, second screen, live link outside party mode) were always shown; when the bar gets full, the view tabs now move left instead of sliding under the buttons.
- Long song titles in the wish lists pushed the rows wider than the screen.

## [1.15.4] – 2026-11-05

### Fixed

- **Song search on the phones now works like Spotify's own.** It uses Spotify's quick search (the one behind Ctrl+K), which is always loaded and forgives typos, finds parts of a title and artists on their own – “blindng lihgts” finds *Blinding Lights*, “levitat” finds *Levitating*, “weeknd” finds The Weeknd's songs. Before, the search used a part of Spotify that is only there after you open Spotify's search page, and the web API fallback was throttled by Spotify (error 429) – so it found nothing. Tested end to end with a real Spotify: answers in under a second.
- **The live link keeps running when Spotify is minimised or behind other windows.** The browser stops drawing then, and after 2.5 s the phones lost their light and the song wishes stopped answering. A tiny background clock now keeps it going while party mode is open.
- Old results disappear as soon as a new search starts.

## [1.15.3] – 2026-11-05

### Fixed

- **Song wishes find songs fast and reliably.** The search now uses the same path as Spotify's own search (instead of the web API, which Spotify often throttles), each phone gets the answer to its *last* input instead of dropped requests while typing, every search is answered – also when nothing is found – and the phone asks again once if the relay loses a message, then says clearly what is wrong. Repeated searches show up instantly.
- **Phones vibrate on the song's beat.** The phone used to count the beat from when a message *arrived* – the relay delay (50–500 ms, changing all the time) made it late and shaky. It now works out the clock difference to the PC and counts from when the message was *sent*: measured to within a few milliseconds. On top of the drop, it now gives a short buzz on every downbeat (and every beat in loud parts), and asks for a tap first if Android hasn't allowed vibration yet.
- **Smooth transitions in party mode.** When the PC struggled for a moment, the quality control switched the camera and 3D depth off at once – stage, crowd, title and lyrics jumped back to the centre and later jumped again. They now glide. Camera cuts are a quick, smooth swing instead of a hard jump, and the crowd keeps its places when the picture size changes instead of being shuffled anew.

## [1.15.2] – 2026-11-05

### Fixed

- **The Spotify window can be moved again in party and mix mode.** Lines that had already been sung scrolled invisibly up under the title bar and cancelled the drag strip there (Electron counts window regions in page order and ignores clipping). The drag strip now comes last, and the gaps between the buttons in the top bar can be grabbed too.
- **The overlay app now starts with Windows every time.** The startup entry had no quotation marks around a path with a space in it, so Windows found the app only some of the time. The app now writes the entry itself, quoted, and keeps a small start log (`start-log.txt` in its folder) for troubleshooting.

## [1.15.1] – 2026-11-05

### Added

- **Install the overlay app with Scoop:** `scoop install https://raw.githubusercontent.com/Passimoritz/spicetify-mirage/main/packaging/scoop/mirage-overlay.json`. Manifests for winget and Homebrew are prepared in `packaging/`.
- New preview pictures for the Spicetify Marketplace and for link previews.

### Fixed

- Close camera cuts in party mode pushed the crowd out of the picture at the bottom – the shots are now anchored at the bottom edge.

## [1.15.0] – 2026-11-05

### Added

- **Real light in the room.** In party mode the overlay app makes your lights play along: **Philips Hue** (find the bridge, press its button, pick a room – the lamps change colour on the beat in turn and go back to how they were afterwards), **WLED** LED strips (real-time over the network, 30 frames a second), **OpenRGB** (keyboard, mouse, RAM, fans) and **Razer Chroma**. Everything stays in your own network; brightness is adjustable.
- **Stream Deck plugin:** keys for play/pause, next, previous, like, immersive mode and party mode – double-click *Mirage.streamDeckPlugin* to install. It talks to the overlay app on this computer only.
- **Party light as an OBS source** (`http://127.0.0.1:47322/party`, `?bg=0` for a transparent background) – for streams.
- **Recently played** in the overlay app: the last 50 songs in the settings and the tray menu; a click opens the song in Spotify.
- **Romanization** under Korean, Japanese and Chinese lyrics (off by default): Korean is worked out by Mirage itself, Japanese comes from NetEase, Chinese loads a pinyin dictionary from jsdelivr once.
- **Fix lyric timing by hand:** press <kbd>E</kbd> in the lyrics, then Enter the moment the marked line starts – the lines after it move along, <kbd>Backspace</kbd> undoes, it's saved per song and can be reset.
- **Duets and backing vocals:** lines with a singer's name (“Name:” or “[Name]”) get a colour per voice, backing vocals in brackets are smaller and in the second colour.
- **Search in the settings**, settings **backup as a file**, and a **four-step intro** on first start (can be shown again any time).

### Changed

- The theme sends the party light to the overlay app whenever it asks for it (edge light, OBS party source, room lights), not only with the edge light switched on.

## [1.14.0] – 2026-11-05

### Added

- **Song wishes from the real Spotify catalogue.** Guests search Spotify right on the phone page – Mirage answers with the matching songs and their covers, only to that phone. They tap the right one; everyone sees the list and votes with 👍. In party mode you see the top wishes and add them to the queue with one click – nothing gets in on its own. One wish per phone every 45 seconds, at most 8 open; all of it end-to-end encrypted like the rest of the live link.
- **Lyrics on the phones.** The current line big in the middle, the next one below – for singing along. Can be switched off on the phone.
- **Phones vibrate on the drop** (Android; iPhones don't allow it in the browser). Can be switched off on the phone.
- **Six new venues:** rooftop with a skyline, cathedral with stained-glass windows and candles, jazz bar with pendant lights and smoke, forest stage with fairy lights and fireflies, concert hall with balconies and a seated audience, and a vaulted cellar. Twelve in total, and the automatic choice uses them for jazz, blues, soul, gospel, classical, film, psytrance, country, synthwave, R&B, drill, phonk and punk.
- **Sea of lights** in ballads, gospel, soul, R&B, blues and country: in the chorus more and more people raise phones and lighters and sway them together.
- **Confetti cannons and streamers** at the start of the final chorus and on its drop (not in the cathedral, concert hall or jazz bar).
- **Camera cuts:** hard cuts on the downbeat between wide, close and crowd shots – every 8 bars, every 4 at the peak; the drop cuts back to wide. Only the stage moves, cover and lyrics stay put. Own switch in the party settings.
- **3D tunnel** visualizer: rings shaped by the spectrum fly out of the cover towards you.
- **Warning after Spotify updates:** if Spotify rebuilt a part of its layout that Mirage styles, Mirage says so once, instead of silently looking half broken.

### Changed

- **Translations proofread** in all 13 other languages: over 200 fixes – consistent terms and form of address, missing parts of the shortcut tip restored, literal translations replaced.
- **Settings are friendlier to screen readers:** switches are announced as switches, button rows and lists name what they are for, sliders read out their value with the unit.
- Instrument credits: no answer from MusicBrainz is asked again after a day at the earliest, not on every play, and Mirage pauses for a minute when MusicBrainz says it is busy.

### Fixed

- Fireworks, confetti, CO2 jets and camera cuts no longer depend on seeing exactly the first beat of a bar – a skipped frame could make them miss.
- When a live link expires, Mirage now also clears the last message stored on the relay.

### Removed

- The old home-network live server inside the overlay app (unused since 1.13) and a stray test file.

## [1.13.1] – 2026-11-03

### Changed

- **A new look for the phone page.** Guests now see a glass card with the song, artist and tempo, a glowing orb that shows whether the party is live, soft colour clouds, rings on every beat and a flash on the drop. Old messages left on the relay are ignored, so a phone never shows a past party.
- **New README** in English and German, with short clips of party mode, every immersive view, the venues, the instrument effects and the phone page.

### Fixed

- Notes in the Mirage settings sit on their own line again instead of squeezing next to the switch.

## [1.13.0] – 2026-11-03

### Changed

- **The live link works on any network – and only for whoever has the QR code.** The phone page now lives at passimoritz.github.io (real HTTPS, so Chrome no longer runs into "ERR_TOO_MANY_RETRIES"), and the theme sends the light state directly – no overlay app, no home network, no firewall setting. Messages go end-to-end encrypted (AES-GCM) through a public relay (HiveMQ, with a fallback); a random channel and key exist only in the QR link after the "#", which browsers never send to any server, and every message is authenticated, so nobody can read or inject anything. The page runs on Wi-Fi or mobile data, keeps the screen on, works out the beat itself between messages, shows "waiting for party mode" and "party is over", and the code expires 10 minutes after party mode ends.

## [1.12.3] – 2026-11-03

### Removed

- The beach balls over the crowd, and with them the *Fun moments* switch.

## [1.12.2] – 2026-11-03

### Removed

- The person lifted onto someone's shoulders and the crowd-surfer – both hovered above the crowd and looked out of place. The crowd now stays on the ground; beach balls stay.

## [1.12.1] – 2026-11-03

### Fixed

- **Live link: the phone page opens in Chrome.** Chrome first tries every http address over https; the phone server answered that attempt with an error and Chrome got stuck on "ERR_TOO_MANY_RETRIES". The server now recognises the encrypted attempt by its first byte and closes it at once, so Chrome falls back to http and the page opens.

## [1.12.0] – 2026-11-03

### Added

- **Instruments from the credits.** When the song's credits (Spotify, otherwise MusicBrainz via the ISRC number) confirm a trumpet or other brass, sax, electric guitar, piano, strings or choir, that instrument gets its own effect wherever it stands out in the sound: golden fanfare rays and sparks, rising smoke, lightning and crackle along the truss, 24 keys of light that follow the notes being played, flowing silk ribbons, a halo from above. Without a credit there is no instrument effect at all; at most two instruments at a time.
- **A light rig:** moving heads on a truss above the stage move in genre patterns (waves for house, chases for techno, fans for EDM, all on the cover for hip-hop and rock), blinders fire on big snare hits in the chorus, a laser sheet spans the crowd on the drop, and calm songs get soft bokeh.
- **Fun moments:** beach balls bounce over the crowd at festivals, stadiums and the beach, and at the peak a crowd-surfer is carried across.
- **Tap to sync (T):** tap six times on the beat and Mirage measures the offset between picture and sound – globally, or per song when the beat is estimated. Also adjustable in the settings (Sync, ±400 ms).

### Changed

- **No more lag.** Party, visualizer and karaoke run on a steady song clock that smooths out Spotify's jumpy position and leads by the time a frame needs to reach the screen. The cover pulse rises instantly instead of springing up, and the crowd reacts faster to energy changes.
- **Karaoke on the syllable.** Estimated words are split into syllables, and each syllable is placed on a sung onset of the analysis by an optimal alignment over the whole line; letters fill syllable by syllable (also with Spotify's syllable timings). Lyrics from LRCLIB or NetEase that are shifted against the song are aligned automatically.

## [1.11.1] – 2026-11-03

### Changed

- **Jam guests are part of the party now:** smaller profile pictures stand among the crowd at the bottom (left and right of the title), glow in their Jam colour, float gently and bounce with the kick.
- **No lyrics, no gap:** without lyrics, title and artist in party mode sit directly under the cover instead of at the very bottom above the crowd.

### Fixed

- The personal Jam colours were overwritten when the guests were placed, so everyone looked the same; each guest now keeps their colour.

## [1.11.0] – 2026-11-03

### Added

- **28 more party styles – 48 in total.** EDM & Big Room, Deep House, Tech House, Psytrance, Dubstep, UK Garage, Eurodance, Synthwave, Hyperpop, Trap, Drill, Phonk, R&B, Soul & Funk, Indie, Alternative, Blues, Schlager, Ballad, Gospel, Reggaeton, Salsa & Tropical, Brazilian, Flamenco, Bollywood, Arabic, Ambient and Film & Epic. Each has its own light language, crowd moves, venue and stage effects, and is recognised from Spotify's artist genres and Apple's genre names.
- **The live link shows its QR code right in the settings**, under the switch – with a clear status while the overlay app answers, or why it doesn't.

### Changed

- **Tidier settings:** party mode has its own group with sections for style, light & effects, moments, crowd & Jam and extras. The style is chosen from a list sorted by music family instead of a wall of 48 buttons.
- **Smoother party mode:** the cover pulse springs instead of jumping from frame to frame, the drop's camera punch is a soft spring, and the background drifts on sub-pixels instead of whole-pixel steps.
- **Prettier crowd:** a band of glowing haze behind the heads lights up with kick and drop, so the silhouettes stand out against the stage light.
- "Bass" is now called "Hip-Hop".

### Fixed

- A live-link card left open no longer stays behind after leaving immersive mode (the next click would close it instead of opening it).

## [1.10.0] – 2026-11-03

### Added

- **Stage effects where they make sense:** CO2 jets on the drop and at the peak of electronic music, pyro flames for rock, metal, punk and hardstyle, fireworks in the final chorus at the stadium and the festival. Switchable as *Stage effects*.
- **Strobe on hard drops** for techno, hardstyle, rave, drum & bass and bass – only from *Extreme* on, only with flashes enabled, and never more than one flash per beat.
- **Two new venues:** a warehouse (concrete pillars, bare lamps swinging on the kick) for techno and drum & bass, and a beach (sunset over the sea, palms swaying in time) for latin, reggae and afro.
- **The overlay app takes over from older copies of itself.** If an old Mirage Overlay (for example from an old download folder) still holds the connection to Spotify, a newer version asks it to quit; a copy too old to understand that is pointed out with a notification.

### Changed

- **Better performance in every preset.** *Balanced* draws immersive mode at up to 60 fps (half the work on 120/144 Hz screens) with slightly fewer pixels; *Light* and energy saving at 30 fps with about 40 % fewer pixels and less party detail; *Full* stays at the full refresh rate.
- **Live link:** the phone button is always shown when the live link is on. If the overlay app doesn't answer, the card says why (not running, or an old version) instead of staying empty, and it explains the firewall setting for public networks.

### Fixed

- **The crowd no longer stutters.** The background thread no longer builds up a backlog of frames (it gets the next frame only when the last one is drawn, and one-off signals like the drop are kept until then). Whether someone jumps is decided at the start of each jump, so no one snaps in or out of a jump mid-air; the wave rolls through as a smooth swell; lifting someone onto shoulders glides; back rows fade instead of popping when the quality control steps down.

### Removed

- The 10-second clip button and its setting.

## [1.9.1] – 2026-11-02

### Fixed

- **No more floating crowd.** Bodies now reach far below the bottom edge, so people who jump, sit on someone's shoulders or move with the stage camera no longer hover in the air as cut-off torsos.
- **The crowd fades out on pause** and comes back when the music plays again – dancing to silence looked wrong.

## [1.9.0] – 2026-11-02

### Added

- **Light director.** Party mode now stages the drop: the light holds back as it approaches, goes dark on the last beat before it, and then everything hits at once. The final chorus gets extra light and more lasers.
- **Melody lasers.** Two thin, mirrored lasers from the cover follow the pitch of the melody, with a short glowing trail.
- **Slow motion before the drop.** Sparks, rings, light particles and the crowd freeze for half a second right before the drop.
- **DJ transitions.** On a song change the old colours hold until the first beat and then blend into the new ones over four beats.
- **Venues.** Club, festival, stadium or living room – each with its own decor, haze and crowd size, picked by genre or fixed in the settings.
- **A crowd that dances in time.** The crowd is locked to the beat phase: jumps land on the beat, heads nod or bang, hands clap on 2 and 4, people sway or skank depending on the genre. Every now and then a wave runs through the crowd, someone is lifted onto shoulders, and the drop sets off camera flashes.
- **Live link for phones.** With the overlay app running, phones on the same Wi-Fi scan a QR code and flash along with the party as extra lights. The page only receives light colours and the song title and is protected by a random key in its address. Off by default.
- **10-second clip.** A button in immersive mode records the visualizer with venue, cover, title and the current lyric line as a silent WebM video.
- **Mix mode reacts to instruments.** The pulse and rings follow the real kick drum, not just the beat grid.
- **Energy saving.** On battery (or always) everything runs at 30 fps with lighter detail; quiet intros and breaks in party mode run at 30 fps as well.
- Settings for all of the above, in all 14 languages.

### Changed

- **Stage and crowd are drawn in a background thread** (OffscreenCanvas), so lyrics and controls stay smooth; where that isn't possible, they are drawn in the main window as before.
- The techno scanner and the drum & bass tunnel no longer form a grid: hard lines and square frames are replaced by soft light bands and soft light rings.
- The READMEs are rewritten from scratch: shorter, with install first, a dedicated party section, performance, privacy and an FAQ.

## [1.8.0] – 2026-11-02

### Added

- **Beat data for songs Spotify has no analysis for.** Many (especially newer) songs come without Spotify's beat analysis, so the visualizer and party mode had no beat. Mirage now builds an estimate in the same format: the tempo from Spotify's audio features or Deezer, and otherwise – and for the exact position of the beat – from the synced lyrics. Word times give a fine grid, line starts are matched to their power-of-two family (one line = 8 beats is the usual case). The chorus counts as louder, instrumental gaps as quieter, and kick, snare and hi-hats sit on the grid. The party label shows "≈ 125 BPM" for an estimate; if Spotify's real analysis arrives later, it takes over.
- **Nine more party genres:** disco & funk (disco ball in gold), K-pop (pink, fast sweeps), reggae & dancehall (one drop on 2 and 4, light from the floor), classical & film music (large, slow golden light, no flashes), punk (fast backbeat, hard spots), hardstyle (every kick hits – tunnel, red), afrobeats, jazz & blues (warm club light), country & folk (warm spots, clapping on 2 and 4).
- **F11** toggles full screen in immersive mode.

### Changed

- **Party reacts more and the background moves with it.** The real kick drives beams, spotlights, the bar wreath and rings, scaled by the song's energy so quiet parts stay calm. The background breathes with kick, energy, chorus and drop, and energetic four-on-the-floor songs get a colour wash on the kick.

### Fixed

- The crowd no longer disappears after a few seconds: the automatic quality control reacts much more gently and only ever drops the back rows, never the whole crowd.
- No more missing corner or tilted crowd at the bottom: the light canvas is no longer tilted for 3D depth (stage light and crowd shift in the stage camera instead), and the crowd is laid out wider than the screen.

## [1.7.1] – 2026-11-02

### Added

- **Full screen button in immersive mode**, always in the top bar (also in party mode). Like Spotify's own full screen, the immersive view itself goes full screen, without Spotify's title bar.
- **Automatic quality in party mode:** below about 48 frames per second, Mirage turns expensive details down by itself (back row of the crowd, half the beams, then crowd, camera and depth) and back up once it runs smoothly again.

### Changed

- **Crowd, redone.** Three rows with depth, arms with elbows, different heads (curls, buns, caps), backlit edges and haze above the heads. Everything the crowd does now follows one slow mood that comes only from the song – energy curve, build-up, drop and break – so nobody goes wild in a quiet part and nobody stands still in the drop. Calm: swaying, phone lights and lighters. Medium: nodding on the beat, clapping on the snare. High: hands up, fist pumps on the kick, waving in the chorus. Peak: real jumps with gravity, each person slightly offset. Bodies are pre-drawn images and the arms of a row are one stroke, which keeps it cheap.

### Fixed

- The top controls in immersive mode no longer slide partly out of view, and no strips of Spotify's title bar show through at the top: camera rides now move only the stage (background, spotlights, crowd) instead of the whole immersive window – cover, lyrics and controls stay put. This also makes mix mode much faster.

## [1.7.0] – 2026-11-02

### Added

- **The light follows the instruments.** From the timbre of every segment in Spotify's analysis, Mirage now finds the kick (hard, dark attack), snare and clap (hard, noisy), hi-hats and cymbals (very bright) and the melody (one clear pitch). The kick drives the cover pulse and the floor light, the snare the spots and – for rock and metal – the flashes, the hi-hats the sparkle of disco ball, scanners and fine sparks, and the melody's pitch tints the accent light (circle of fifths, so related keys stay close).
- **Party extensions, each with its own switch:**
  - *Beat-synced transitions:* between songs the light dims and comes back on the first beat of the next one.
  - *Hype lines:* choruses (repeated lines) and crowd calls ("hands up", "jump", "vamos" …) glow stronger and their words pop in one by one.
  - *3D depth:* lyrics, title and light sit on different layers and follow the mouse; without the mouse the scene floats.
  - *Camera rides:* the whole scene slowly zooms and drifts with the energy, with a jolt on the drop.
  - *Lyrics burst:* on the drop the current line flares up and bursts into light particles.
  - *Crowd:* silhouettes in front of the stage raise their hands with the energy and jump on the kick and the drop.
  - *Jam colours:* every Jam guest gets a colour ring; whoever added the current song is highlighted as the DJ when Spotify notes it.
  - *Second screen:* a button puts party mode full screen on another monitor or TV (where the system allows it).
  - *Party recap:* after three songs, a button creates a shareable picture with songs, minutes, drops, genre mix, BPM range and the loudest drop.
  - *Edge light:* the Mirage Overlay app (1.7.0) makes the screen edges glow to the beat while party mode runs, hidden during full-screen games.

## [1.6.1] – 2026-11-02

### Fixed

- **Karaoke word by word follows the singing.** Without Spotify syllable times, the words used to be spread evenly over the whole time until the next line – after a pause or a held note they ran far ahead. Now:
  - NetEase word-exact lyrics (YRC) and Enhanced LRC from LRCLIB are used with their real word times.
  - When Spotify only has line times, Mirage takes NetEase's word-exact version of the same song – only if the text matches.
  - Otherwise the words are estimated at singing pace instead of being stretched over the pause, and when the line becomes active their starts snap to the note onsets in Spotify's analysis.

## [1.6.0] – 2026-11-02

### Added

- **Six new party genres, each with its own light language.** Techno: light scanners sweep across the picture in tempo and flare on the beat, cool colours. House: a disco ball throws light points that turn slowly and flash on the beat, warm colours. Trance: aurora ribbons wave over the top half and rise during build-ups. Drum & bass: kick and snare at half tempo, a light tunnel shoots out of the cover on every hit. Metal: the snare on 2 and 4 tears everything open, red-hot spots from above, heavy shake and sparks. Latin: dembow accent, warm sweeps, the cover dances along.
- **Finer genre detection.** Exact styles (techno, house, trance, drum & bass, metal, reggaeton/latin …) are recognised in Apple's and Spotify's genres before the broad families. Plain "dance/electronic" is split by tempo and key: 160 BPM and up is drum & bass, minor at 118–150 BPM is techno, 132–150 BPM trance, 118–131 BPM house.
- **More variety across a song.** Every new section (verse, chorus, bridge …) shifts the colour order of wreath, beams and sparks and turns the rotation the other way.
- Colour moods per genre: cool for techno and drum & bass, warm for house and latin, hot for metal.

### Changed

- The party style picker in the settings wraps onto several rows.

## [1.5.2] – 2026-11-02

### Fixed

- **Party genre detection.** Spotify's artist genres often come back empty or rate-limited, and then only the tempo was left – so most songs ended up as "Pop". Mirage now also asks Apple's iTunes search for the song's own genre (first in your country's store, then the US) and weighs all hints: the song's Apple genre, the artist's Spotify genres and the sound itself. Alternative and indie bands get Rock, hip-hop gets Bass, dance and electronic get Rave, slow or quiet "electronic" counts as Chill, R&B springs like Pop. Only title and artist are sent; new switch "Look up genre online".
- The visualizer wave plays the song again when Spotify's beat analysis fails the first time: Mirage retries after 3, 8 and 20 seconds instead of running the whole song without beat data. The wave is also smoothed over five neighbours, so the closed curve no longer jitters.
- In party mode, the "No lyrics" notice now fades out with the controls when the mouse rests.

## [1.5.1] – 2026-11-02

### Changed

- **Party mode follows the song.** Mirage now maps every track in advance from Spotify's analysis: an energy curve on a quarter-second grid (centred, so it rises exactly where the song gets louder), drops placed on their beat, build-ups seen up to four seconds ahead, quiet breaks, major or minor per section and how bright the sound is. Build-ups speed the beams up and make them shimmer at double tempo, breaks dim everything down, the drop hits all at once (flash, camera kick, three rings, a burst of sparks), minor sections turn the colours deeper and cooler.
- **Each genre has its own light language and accent pattern.** Rave: four on the floor, the one strongest, crossing spotlights from the bottom corners. Bass: heavy 1 and 3 with a long tail, light welling up from the floor. Rock: the snare on 2 and 4 hits, warm hard spots from above, shake instead of sway. Pop: every beat springs, colour sweeps that wander through the palette. Chill: only the one, long breathing, wide soft light shafts, hardly any beams. The beat envelope is now computed from the exact beat time, not from the moment it was noticed.
- Stage light (formerly "light beams") starts at *Normal*. The cover pulse, the bar wreath, rings and sparks all scale with the song's energy; sparks follow the brightness of the sound.

### Fixed

- Lyrics in immersive mode are no longer cut off at the left or right edge. The active line grows into reserved space that is derived from its scale, and the lyrics area has bleed room on both sides for the glow – in Lyrics, Mix and Party, at any window size and lyrics size.

### Removed

- Confetti.

## [1.5.0] – 2026-11-02

### Added

- **Party mode, much harder.** Five levels: Light, Normal, Max, Extreme and Insane. From *Extreme* on, mirrored light beams fan out of the cover, flare on the beat and jump on every bar, and camera kicks briefly punch the whole picture in. *Insane* doubles the beams and flashes on every beat (still under three flashes per second; off with reduced motion). New switches for light beams and camera kicks.
- **Auto-hide in party mode.** After a few seconds without mouse or keyboard, the top bar, the controls and the lyrics bar fade out, and cover, lyrics and title glide down to the centre. Moving the mouse brings everything back. Can be turned off in the settings.
- **Add to playlist in immersive mode.** A new button next to the heart opens your own and collaborative playlists (folders included), with search and the most recently used first. It notices when a song is already in the playlist.
- **Smart Shuffle tag.** A sparkle chip above the title shows when Smart Shuffle added the song.
- **More lyrics sources.** After Spotify and LRCLIB, Mirage now also asks NetEase (synced) and lyrics.ovh (plain text). Each source gives up after 7 seconds instead of keeping the lyrics on "Loading", and a synced hit wins over plain text.

### Changed

- The next song's cover, colours and background are prepared in advance, so they appear right away when the song changes instead of loading in afterwards. The small and large cover in immersive mode now load in parallel.
- The progress bar is only redrawn when its value changes.
- Shortcuts no longer fire while typing in any text field in immersive mode.

## [1.4.5] – 2026-11-01

### Changed

- The Immersive button now sits directly left of the bell (What's New) at the top right. It is a glass orb in the cover colours with a sheen that sweeps across it every few seconds and a softly breathing glow. The glow is off in calm mode.

### Fixed

- The Immersive button no longer disappears at random. Mirage now places its own button and puts it back whenever Spotify rebuilds the top bar. Only when there is no bell does it fall back to the Spicetify top bar button.

## [1.4.4] – 2026-10-31

### Fixed

- The visualizer recovers by itself when Chromium drops its drawing surface. This can happen under heavy GPU load, for example with a game in the foreground. The canvas used to stay empty without any error until Spotify was reloaded. If the surface does not come back within a second, Mirage now starts over with a fresh canvas.

## [1.4.3] – 2026-10-31

### Fixed

- Search suggestions, the small playlist header that appears while scrolling and the pinned column header ("# Title Album …") are readable again. Mirage's own colour-surface cleanup had been turning them transparent, and the pinned column header uses new Spotify class names that Spicetify does not know. It is now recognised by its structure. The search dropdown is fully opaque and stays above the page content.

## [1.4.2] – 2026-10-30

### Fixed

- The visualizer no longer goes blank or freezes on some songs: incomplete Spotify analysis data (missing loudness, pitches or beat confidence) used to spread NaN values and stop Party mode from drawing at all. Bad values are now replaced, and a failed frame resets the visualizer instead of breaking it until reload.
- No more errors while Spotify is minimized (the canvas was 0 px wide).

## [1.4.1] – 2026-10-30

### Changed

- Party mode has its own visualizer: a fine ring of bars in a colour gradient around the cover, a glowing line over the tips instead of the filled wave, and sparks that fly off the cover on the beat (more in drops). Colours are boosted to be vivid; grey covers get Mirage tones. Bass songs add low bars along the bottom edge.

### Fixed

- Mix mode: the progress bar and times are centred under the title on wide windows.
- Overlay app: "Start with Windows" is re-registered at every start, so the entry follows the app after an update, a reinstall or a switch from a development copy.

## [1.4.0] – 2026-10-30

### Added

- Immersive mode "Mix" (key 4): cover, lyrics and visualizer at once. A round cover sits in the visualizer ring with the synced lyrics beside it, and all controls stay. Lyrics and visualizer settings apply here too.
- Immersive mode "Party" (key 5): bigger and on the beat. Each song gets a profile from the artist's genres, or from tempo and loudness when Spotify knows no genre: Rave, Bass, Rock, Pop or Chill. The profile sets the visualizer style, how strongly the cover pulses or shakes, how often rings appear, and soft colour washes per bar. Loud drops push everything further, and very fast songs run in half time. The current lyric line is shown large in the middle, and the kicker shows e.g. "Party · Rave · 128 BPM".
- Party mode shows who is in your Spotify Jam: everyone's profile picture (you too, with an accent ring; the host with a small dot) floats softly at the edges and updates as people join or leave. Can be switched off ("Show Jam guests").
- Settings → Immersive: party style (automatic or fixed), intensity (soft, normal, max) and colour flashes on or off. The flashes are coloured washes, not white strobes, never more than a few per second, and they stay off with the system's "reduce motion" setting.
- Share image "Now playing": with the scannable Spotify Code in a glass capsule under the title. Point the Spotify camera at it to open the song directly.

### Changed

- Keys 1–5 switch the immersive views; the shortcut help and README list the new modes.

## [1.3.1] – 2026-10-30

### Added

- Immersive lyrics: a "Translation" switch next to "Choose version" shows or hides the translation with one click.
- All 14 languages are now complete in the theme and the overlay app. Before, French, Spanish, Italian, Portuguese, Dutch, Polish, Turkish, Russian, Ukrainian, Japanese, Korean and Chinese fell back to English for most newer texts.

### Changed

- The immersive button in the top bar is easier to find: an accent-coloured orb with a soft glow.

### Fixed

- Immersive mode: the Spotify window can be dragged again (also onto another screen) from the strip along the top; double-click maximises it.
- Volume display in the overlay app: Mirage now also reads the volume from Spotify's playback API or the volume slider when `getVolume()` returns nothing, which happens in some Spotify versions.
- The active lyric line no longer gets cut off on the right when it grows.
- Search suggestions under the search field and the small playlist header that appears when scrolling are no longer see-through.
- Smoother immersive mode: the visualizer draws at a capped resolution on large screens, the background crossfades without recomputing its blur, the progress bar and cover pulse no longer trigger layout every frame, and lyrics fade in instead of sliding across on a song change.

## [1.3.0] – 2026-10-30

### Added

- Immersive mode: karaoke word by word. In the current line each word fills up while it is sung. With Spotify's syllable timing it is exact; otherwise Mirage estimates it from the line timing. Switch: "Karaoke word by word".
- Immersive mode: "Choose version" button in the lyrics view. It lists all LRCLIB matches for the song (time-synced first, closest length first), and the choice is remembered per song. "Automatic" goes back to Spotify first. This also works when Spotify has only unsynced lyrics.
- Font choice in the settings (Colours): Outfit, Jakarta, Manrope, Sora, Lexend, Nunito or the system font, for all of Spotify.
- Sleep timer fades out: the volume goes down slowly over the last minutes (last 20 s for "end of song") and comes back after pausing.
- "Your month in colours": a share card for the last 30 days with songs, minutes, active days, cover colours, listening time per day, top artists and top songs.
- Mirage Overlay: volume bar at the bottom of the screen when you change the volume in Spotify.
- Mirage Overlay: quiet while a game, video or presentation runs fullscreen. Windows uses the system's own fullscreen signal; Linux (X11) checks the active window. Not available on macOS.
- Mirage Overlay: your own style. "Open CSS file" creates `custom.css` in the settings folder; it overrides the built-in look and changes show right away.
- Mirage Overlay: streaming mode for OBS. `http://127.0.0.1:47322/` as a browser source shows the same overlay with a transparent background. Only reachable from your own computer.
- Mirage Overlay: updates itself. It checks GitHub at start and every 6 hours and asks before restarting. Windows installs silently, the AppImage replaces itself; on macOS and .deb it opens the download page.

## [1.2.3] – 2026-10-29

### Added

- Lyrics from the web: if Spotify has no lyrics for a song, Mirage looks them up on [LRCLIB](https://lrclib.net), a free lyrics database. Time-synced lyrics are preferred, plain text is the fallback, and local files get lyrics too. Only the title, artist, album and length are sent. It is on by default and can be turned off with "Search lyrics online" in the immersive settings. The overlay's lyrics style benefits as well.
- Immersive mode: a proper view when there are no lyrics, in the colours of the cover, with buttons to show the visualizer or search the web. Instrumental tracks get their own calm variant.

### Fixed

- Immersive mode: the translation could show up twice under a line when the view and the song changed at the same moment.

## [1.2.2] – 2026-10-29

### Fixed

- Mirage Overlay: the shadow was cut off at the window edge depending on the position (worst at the bottom positions, up to 78 px). The overlay window now keeps a shadow margin on every side that grows with the size, while the card stays exactly where it was. Checked for all 6 styles × 9 positions × 2 sizes.

## [1.2.1] – 2026-10-29

### Removed

- The Mirage App (dashboard page in Spotify's sidebar) and its Marketplace listing – the theme settings and the Overlay cover everything it showed.

## [1.2.0] – 2026-10-29

### Added

- **Mirage Overlay installers** for every system, built automatically for each release: `Mirage-Overlay-Setup.exe` (Windows, one click), `Mirage-Overlay.dmg` (macOS, universal), `Mirage-Overlay.AppImage` and `.deb` (Linux) – no git or Node.js needed any more.
- Mirage settings → Overlay: shows whether the overlay is connected and downloads the right installer for your system.
- App icon for the overlay.

### Fixed

- Linux AppImage: "start with the computer" now points at the AppImage file instead of its temporary mount.

## [1.1.1] – 2026-10-29

### Fixed

- Mirage App did not open: a helper named `t` clashed with the parameters Spicetify wraps custom-app code in (`e, t, n`), so the page failed to load and the top-bar button led nowhere.

## [1.1.0] – 2026-10-29

### Added

- **Mirage App** – a custom app (page in Spotify's sidebar), listed in Marketplace → Apps: colour schemes in one click, "your week in colours" with share button, quick actions (immersive mode, settings, share now playing), Mirage Overlay status with install guide, the repair after Spotify updates and a diagnostics button for bug reports.
- `window.Mirage` – a small interface the theme offers to the app (schemes, week, overlay status, actions).
- The Windows installer now sets up the app too (`-NoApp` to skip it).

## [1.0.0] – 2026-10-29

First public release.

### Added

- **Colours from the cover** – accent, buttons, progress bar, titles and selection take on the palette of the current album art, tuned so text stays readable on dark glass.
- **Living background** – the album art drifts behind the UI as a slow, blurred haze with aurora bands, floating light dust and film grain.
- **Beat pulse** – with Spotify's beat data the background, light dust and visualizer pulse in time; without it Mirage falls back to calm ambient motion.
- **3D cards** – cards tilt towards the pointer, with a light cone and glowing edge that follow the mouse.
- **Page animations** – pages blur in, grids cascade, track rows glide in one after another; the playing row glows in a flowing colour stream.
- **Vinyl & details** – the player cover turns into a spinning record, the play button gets a rotating halo, liking a song sets off a heart burst.
- **Immersive mode** (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>) with three morphing views:
  - **Cover** – huge tilting cover, gradient title, progress and full controls.
  - **Lyrics** – Spotify's synced lyrics with the current line lit and centred; click a line to jump there.
  - **Visualizer** – radial spectrum around the round cover with beat rings, configurable style, bar count, height, softness, glow, rings, mirroring and rotation.
  - Shuffle, previous, play/pause, next, repeat (incl. repeat one), like, volume + mute, full screen and keyboard shortcuts.
- **Mirage Overlay** – Electron companion app (Windows) that shows song changes above every window: Island, Card, Banner and Minimal styles, screen and anchor choice, quiet hours, playback controls on hover, tray icon and autostart. Talks to the theme locally via `127.0.0.1:47321`.
- **5 colour schemes** – `Mirage` (follows the cover live) plus the fixed palettes `Obsidian`, `Sakura`, `Abyss` and `Ember`, switchable live.
- **14 languages** – English, German, French, Spanish, Italian, Portuguese, Dutch, Polish, Turkish, Russian, Ukrainian, Japanese, Korean and Chinese, with English as fallback; controls are found by language-independent markers.
- **Mirage settings** in the profile menu – toggles for every effect, real glass, calm mode, blur and brightness.
- **Diagnostics channel** – with the overlay running, the theme can write a layout report (sizes, classes, colours – no content) to help fix styling bugs after Spotify updates.
- **Accessibility** – respects *reduce motion*, visible focus rings, readable contrast on every palette.
- Windows installer script (`install.ps1`, optional `-Overlay` and `-Scheme`) and Spicetify Marketplace manifest.
- **Performance presets** – Full, Balanced, Light and Calm in one click; Mirage measures the frame rate at start and steps down one level on slow PCs; effects pause while Spotify is minimised or covered; calm mode follows the system *reduce motion* setting.
- **Much lighter on CPU and GPU** – the whole ambient background (cover light, aurora, pulse, light dust, vignette) is drawn into one quarter-resolution canvas instead of seven full-window blended layers; it runs at 20 fps (Full 30, Light 12) and only while music plays; the beat pulse reads Spotify's beat data per frame instead of running its own loop; looping decorations pause when nothing plays or the window is covered; colour and contrast watchers only check new elements. Measured on Windows with Spotify visible and playing: 16.8 % → 2.7 % CPU and 28 % → 0.8 % GPU; idle with music paused: 12.5 % → 0.1 % CPU.
- **Readability guard** – native drop-down lists, autofill and placeholders follow the theme (`color-scheme`), and a contrast watchdog fixes text that falls below 3 : 1 in menus, dialogs and settings – also on future Spotify pages.
- **Contrast-checked colours** – accent colours are lifted until they reach 4.5 : 1 on the background; almost colourless covers fall back to the scheme.
- **Pearl** – a light colour scheme, plus a **scheme builder** (four colours → full scheme) with share codes.
- **Per-album and per-playlist colours** – remember an album's colours, freeze the current colours, or give a playlist its own scheme.
- **Immersive mode** – Smart Shuffle, up next (Q), Spotify Connect devices, sleep timer, title/artist links, lyrics size and spacing, optional lyrics translation, Canvas videos where available, three new visualizer styles (particles, line, bottom bars), shortcut overview (?), share button.
- **Share cards** – "Now playing" and "Your week in colours" as 1080 × 1350 images (copied and saved).
- **Overlay** – macOS and Linux support, new *Lyrics* and *Visualizer* styles fed live by the theme.
- **Settings** – presets on top, grouped sections, ⚡ marks costly effects, export/import, reset, copy diagnostics for bug reports, first-start hint.
- **Robust against Spotify updates** – all Spotify selectors in one place, health check with safe mode, `tools/fix-spicetify.cmd` to repair Spicetify after a Spotify update.
- **Web demo** on GitHub Pages and source split into modules under `src/` (bundled with esbuild), CI with ESLint and Stylelint.

[Unreleased]: https://github.com/Passimoritz/spicetify-mirage/compare/v1.2.2...HEAD
[1.2.2]: https://github.com/Passimoritz/spicetify-mirage/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/Passimoritz/spicetify-mirage/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/Passimoritz/spicetify-mirage/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/Passimoritz/spicetify-mirage/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/Passimoritz/spicetify-mirage/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Passimoritz/spicetify-mirage/releases/tag/v1.0.0
