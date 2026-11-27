// Erfundene Songs je Handschrift (lyrichand.js) – keine echten Songtexte; zum Teil die Texte aus playful-songs.js.
// Je Handschrift zwei Songs mit Genre (key/family wie party.info), dazu ein Song mit langem Intro und einem langen
// Zwischenspiel für den Einzähler (singalong.js). Gebaut wie in playful-songs.js: Wortzeiten aus Silben und Tempo;
// beats: gleichmäßiges Raster aus dem Tempo (bpm), auf das die Zeilenanfänge gelegt sind.
const { SONGS } = require("./playful-songs.js");

const HAND_SONGS = {
  // Rap
  rap1: { hand: "rap", key: "trap", family: "urban", bpm: 140, ...SONGS.rap },
  rap2: {
    hand: "rap", key: "deutschrap", family: "urban", bpm: 92, rate: 6.4, lang: "de",
    parts: [
      ["verse", ["Ich komm von unten, hab den Hunger nie verloren", "Jede Nacht am Schreiben, in den Zeilen neu geboren", "Kalte Stadt, kaltes Licht, keine Zeit zu verlieren", "Alle reden viel, doch ich lass Taten regieren", "Uhr tickt, Geld spricht, keiner schenkt dir was hier", "Regen auf Beton und die Sirenen im Revier"]],
      ["chorus", ["Wir gehen hoch, hoch, kommen nie mehr runter", "Flieg über die Dächer, die Stadt liegt drunter", "Krone auf dem Kopf, ich halt den Laden munter", "Wir gehen hoch, hoch, kommen nie mehr runter"]],
      ["verse", ["Keine Zeit für Neid, ich fahr schnell durch die Gassen", "Motor laut, Kopf frei, kann das Feuer nicht lassen", "Sterne an der Decke von dem Wagen für Mama", "Herz aus Gold, doch ich brauch kein Drama"]],
      ["chorus", ["Wir gehen hoch, hoch, kommen nie mehr runter", "Flieg über die Dächer, die Stadt liegt drunter", "Krone auf dem Kopf, ich halt den Laden munter", "Wir gehen hoch, hoch, kommen nie mehr runter"]],
    ],
  },
  // Ballade
  ballad1: { hand: "ballad", key: "ballad", family: "pop", bpm: 68, ...SONGS.ballad },
  ballad2: {
    hand: "ballad", key: "indiefolk", family: "country", bpm: 76, rate: 2.2, hold: true,
    parts: [
      ["verse", ["Paper boats along the river bend", "Carry every word I never send", "Morning fog is resting on the hill", "I can hear your quiet laughter still"]],
      ["chorus", ["Stay with me until the lanterns fade", "All the promises we never made", "Hold my hand and count the falling stars", "Let the silence tell us who we are"]],
      ["verse", ["Dusty records in the attic room", "Summer rain and jasmine in full bloom", "Every road is leading back to you", "Even when the sky forgets its blue"]],
      ["chorus", ["Stay with me until the lanterns fade", "All the promises we never made", "Hold my hand and count the falling stars", "Let the silence tell us who we are"]],
      ["outro", ["Stay with me", "Stay with me"]],
    ],
  },
  // Rock / Punk
  rock1: {
    hand: "rock", key: "punk", family: "rock", bpm: 172, rate: 4.6,
    parts: [
      ["verse", ["Kick the door and turn the amps up loud", "We don't care for fitting in the crowd", "Broken strings and sneakers full of holes", "Three chords and a couple restless souls"]],
      ["pre", ["Count it off, we never slow it down", "Count it off, we're tearing up this town"]],
      ["chorus", ["Hey! We are the noise tonight", "Hey! We are the wild and bright", "Scream it out until the morning light", "Hey! We are the noise tonight"]],
      ["verse", ["Sticker covered van without a plan", "Running on the fumes and one last can", "Every basement show a tiny war", "Bruised and laughing, begging for one more"]],
      ["chorus", ["Hey! We are the noise tonight", "Hey! We are the wild and bright", "Scream it out until the morning light", "Hey! We are the noise tonight"]],
      ["bridge", ["When the feedback fades away", "We will still have things to say"]],
      ["chorus", ["Hey! We are the noise tonight", "Hey! We are the wild and bright", "Scream it out until the morning light", "Hey! We are the noise tonight"]],
    ],
  },
  rock2: {
    hand: "rock", key: "classicrock", family: "rock", bpm: 118, rate: 3.6,
    parts: [
      ["verse", ["Dust is rolling down the open road", "Engine humming, carrying the load", "Neon motel signs are burning red", "Got a thousand songs inside my head"]],
      ["chorus", ["Ride on, ride on through the thunder", "Ride on, never going under", "Wheels of fire, hearts of stone", "Ride on till we make it home"]],
      ["verse", ["Whiskey river and a silver moon", "Jukebox playing our forgotten tune", "Strangers dancing by the firelight", "Nobody is going home tonight"]],
      ["chorus", ["Ride on, ride on through the thunder", "Ride on, never going under", "Wheels of fire, hearts of stone", "Ride on till we make it home"]],
    ],
  },
  // Elektronisch
  grid1: { hand: "grid", key: "house", family: "electronic", bpm: 124, ...SONGS.club },
  grid2: {
    hand: "grid", key: "techno", family: "electronic", bpm: 132, rate: 3.2,
    parts: [
      ["intro", ["Signal found", "Signal found"]],
      ["verse", ["Concrete halls and flashing lights", "Count the hours, lose the nights", "Pulse is rising in the dark", "Every circuit needs a spark"]],
      ["pre", ["Higher, higher, hold the line", "Higher, higher, almost time"]],
      ["drop", ["Machine", "Move your body like a machine", "Laser cutting through the steam", "Machine"]],
      ["verse", ["Static voices in the air", "Strangers moving everywhere", "Metal heartbeat, steady drum", "Feel the future as it comes"]],
      ["pre", ["Higher, higher, hold the line", "Higher, higher, almost time"]],
      ["drop", ["Machine", "Move your body like a machine", "Laser cutting through the steam", "Machine"]],
    ],
  },
  // Metal
  metal1: {
    hand: "metal", key: "heavymetal", family: "metal", bpm: 150, rate: 4.2,
    parts: [
      ["verse", ["Iron towers falling from the sky", "Hear the hammer and the eagle cry", "Storm is breaking over frozen land", "Take the sword into your bleeding hand"]],
      ["pre", ["Rise from the ashes, rise from the grave", "Nothing can stop us, nothing can save"]],
      ["chorus", ["Thunder and steel", "We will never kneel", "Burn the night down", "Thunder and steel"]],
      ["verse", ["Black horizon and a blood red moon", "War drums pounding out a wicked tune", "Dragons waking in the mountain deep", "Ancient kings are rising from their sleep"]],
      ["chorus", ["Thunder and steel", "We will never kneel", "Burn the night down", "Thunder and steel"]],
      ["bridge", ["In the silence after war", "We remember what it's for"]],
      ["chorus", ["Thunder and steel", "We will never kneel", "Burn the night down", "Thunder and steel"]],
    ],
  },
  metal2: {
    hand: "metal", key: "metalcore", family: "metal", bpm: 180, rate: 5.0,
    parts: [
      ["verse", ["Shattered mirrors show a stranger's face", "Every scar another fall from grace", "Choking on the words I never said", "Demons dancing circles in my head"]],
      ["chorus", ["BREAK THE CHAINS", "Nothing left of me remains", "Fire running through my veins", "BREAK THE CHAINS"]],
      ["verse", ["Hollow echoes in an empty hall", "Count the cracks along the crumbling wall", "I will carry what I cannot change", "Through the fury and the pouring rain"]],
      ["chorus", ["BREAK THE CHAINS", "Nothing left of me remains", "Fire running through my veins", "BREAK THE CHAINS"]],
    ],
  },
  // Latin / Afro
  sway1: {
    hand: "sway", key: "reggaeton", family: "latin", bpm: 96, rate: 4.4, lang: "es",
    parts: [
      ["verse", ["La noche empieza y suena el tambor", "Tus ojos brillan con ese calor", "Baila conmigo, no pares, mi amor", "Que la luna nos mira con sabor"]],
      ["pre", ["Sube, sube, que nadie nos ve", "Sube, sube, otra vez"]],
      ["chorus", ["Mueve, mueve la cadera", "Como fuego en primavera", "Dale, dale, toda la noche entera", "Mueve, mueve la cadera"]],
      ["verse", ["La playa canta, la brisa también", "Con una copa todo sale bien", "Dime tu nombre, cuéntame de ti", "Que esta canción la hicieron para mí"]],
      ["chorus", ["Mueve, mueve la cadera", "Como fuego en primavera", "Dale, dale, toda la noche entera", "Mueve, mueve la cadera"]],
    ],
  },
  sway2: {
    hand: "sway", key: "afrobeat", family: "africa", bpm: 104, rate: 3.8,
    parts: [
      ["verse", ["Sun is shining on the market street", "Every corner got a different beat", "Mama dancing with a golden smile", "Stay with me and rest a little while"]],
      ["chorus", ["Sweet sweet melody", "Come and dance with me", "Move your body, set it free", "Sweet sweet melody"]],
      ["verse", ["Drums are talking from across the bay", "All my worries slowly drift away", "Shake your shoulders, let the rhythm in", "Feel the summer underneath your skin"]],
      ["chorus", ["Sweet sweet melody", "Come and dance with me", "Move your body, set it free", "Sweet sweet melody"]],
      ["bridge", ["When the stars are coming out", "We will sing and we will shout"]],
    ],
  },
  // Soul / Jazz / R&B
  swing1: {
    hand: "swing", key: "neosoul", family: "urban", bpm: 82, rate: 2.8, hold: true,
    parts: [
      ["verse", ["Sunday morning, coffee on the stove", "Lazy sunlight where the curtains glow", "You are humming something soft and low", "Baby, I got nowhere else to go"]],
      ["chorus", ["Take it slow, take it easy", "Let the evening breeze be breezy", "Honey, you know how to please me", "Take it slow, take it easy"]],
      ["verse", ["Velvet voices on the radio", "Dancing barefoot on the kitchen floor", "Every little thing you say is gold", "Keep me warm when all the world is cold"]],
      ["chorus", ["Take it slow, take it easy", "Let the evening breeze be breezy", "Honey, you know how to please me", "Take it slow, take it easy"]],
      ["bridge", ["Ooh, when the night comes down", "We paint the town in silver sound"]],
    ],
  },
  swing2: {
    hand: "swing", key: "vocaljazz", family: "jazz", bpm: 120, rate: 3.0,
    parts: [
      ["verse", ["Midnight train to nowhere in the rain", "Saxophone is calling out my name", "Smoky room and glasses on the bar", "Tell me, pretty stranger, who you are"]],
      ["chorus", ["Swing me round the moon tonight", "Kiss me in the candlelight", "Everything is gonna be all right", "Swing me round the moon tonight"]],
      ["verse", ["Piano man is winking at the band", "Trumpet shining in a steady hand", "Is it love or is it just the wine?", "Either way, I think I'm feeling fine"]],
      ["chorus", ["Swing me round the moon tonight", "Kiss me in the candlelight", "Everything is gonna be all right", "Swing me round the moon tonight"]],
    ],
  },
  // Schlager / Party
  anthem1: {
    hand: "anthem", key: "partyschlager", family: "europe", bpm: 138, rate: 3.8, lang: "de",
    parts: [
      ["verse", ["Die Sonne lacht, das Wochenende ruft", "Wir tanzen barfuß in der Sommerluft", "Die ganze Truppe ist schon wieder da", "Und alle singen laut, das ist doch klar"]],
      ["pre", ["Hände hoch und alle zusammen", "Heute brennt die Nacht in Flammen"]],
      ["chorus", ["Hey, hey, wir feiern bis zum Morgen", "Hey, hey, vergiss die ganzen Sorgen", "Einmal noch und dann von vorn", "Hey, hey, wir feiern bis zum Morgen"]],
      ["verse", ["Am Strand die Lichter, Sterne überm Meer", "Ein Glas für jeden, komm, wir wollen mehr", "Die Musik spielt unser Lieblingslied", "Und jeder merkt, dass heute was geschieht"]],
      ["pre", ["Hände hoch und alle zusammen", "Heute brennt die Nacht in Flammen"]],
      ["chorus", ["Hey, hey, wir feiern bis zum Morgen", "Hey, hey, vergiss die ganzen Sorgen", "Einmal noch und dann von vorn", "Hey, hey, wir feiern bis zum Morgen"]],
    ],
  },
  anthem2: { hand: "anthem", key: "schlager", family: "europe", bpm: 126, ...SONGS.deutsch },
  // Pop (der bisherige Stil) und ein Song ohne Genre
  pop1: { hand: "pop", key: "dancepop", family: "pop", bpm: 120, ...SONGS.party },
  // Einzähler: langes Intro (16 s) und ein langes Zwischenspiel vor dem letzten Refrain
  countin: {
    hand: "pop", key: "pop", family: "pop", bpm: 120, rate: 3.6, intro: 16000, gapBefore: { 3: 9000 },
    parts: [
      ["verse", ["Morning light is waking up the town", "Coffee steam and nobody around", "Every window opens to the sun", "Feels like something new has just begun"]],
      ["chorus", ["Here we go, here we go again", "Sing it loud with all your friends", "Here we go, it never ends", "Here we go, here we go again"]],
      ["verse", ["Bicycles are racing down the lane", "Yesterday has washed out with the rain", "Catch my hand and follow where I lead", "All this open sky is all we need"]],
      ["chorus", ["Here we go, here we go again", "Sing it loud with all your friends", "Here we go, it never ends", "Here we go, here we go again"]],
    ],
  },
};

const VOW = /[aeiouyäöüáéíóú]+/gi;
const syl = (w) => Math.max(1, (w.match(VOW) || []).length);

// → { lines, words, kinds, parts (Sekunden), info (wie party.info), hand, beats: [{ t }] (Sekunden), bpm, lang }
// Zeilenanfänge liegen auf dem Schlagraster (der Einzähler zählt dann genau auf die Eins)
function buildHand(name) {
  const S = HAND_SONGS[name];
  const per = 60000 / S.bpm;
  const snap = (t) => Math.round(t / per) * per;
  const lines = [], words = [], kinds = [], parts = [];
  let t = snap(S.intro || 4000);
  S.parts.forEach(([kind, ls], pi) => {
    if (S.gapBefore?.[pi]) t = snap(t + S.gapBefore[pi]);
    parts.push({ t0: t / 1000 - 0.3, kind });
    for (const text of ls) {
      const toks = text.split(/\s+/);
      const ws = [];
      let a = t;
      toks.forEach((tx, k) => {
        let d = Math.round((syl(tx) * 1000) / S.rate);
        if (S.hold && k === toks.length - 1) d = Math.max(d, 1400);
        ws.push({ text: tx, a: Math.round(a), b: Math.round(a + d) });
        a += d + 60;
      });
      lines.push({ t: Math.round(t), text });
      words.push(ws);
      kinds.push(kind);
      t = snap(a + (S.rate > 5 ? 200 : 700) + per / 2);
    }
    t = snap(t + 2000);
  });
  const beats = [];
  for (let b = 0; b <= t + 8000; b += per) beats.push({ t: b / 1000 });
  return { lines, words, kinds, parts, lang: S.lang || "en", hand: S.hand, bpm: S.bpm, beats, info: { key: S.key, family: S.family, conf: 0.8, manual: false, auto: { key: S.key, family: S.family, conf: 0.8 } } };
}

module.exports = { HAND_SONGS, buildHand };
