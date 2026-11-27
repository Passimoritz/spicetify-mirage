// Ganze Spotify-Seiten als Nachbau für die nächtliche Sichtprüfung (tools/ui-harness/watch.js): Kopfleiste mit Suche,
// Bibliothek links, Hauptbereich, rechte Leiste (Now Playing) und Player-Leiste – mit Spotifys Klassennamen und
// Attributen, damit Spotifys echte Stylesheets und Mirage/user.css greifen. Der Aufbau folgt den React-Aufrufen im
// Client (wie tools/theme-perf.js und layout.js). E = Encore-Präfix der Version, dd = Klassen des Suchvorschlag-Kastens
// (beides liest xpui.js aus dem Client, damit ein Update den Nachbau nicht bricht).

// Cover ohne Netz: ein kleines SVG mit Verlauf
const IMG = (n) => {
  const h = (n * 47) % 360;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='hsl(${h},70%,48%)'/><stop offset='1' stop-color='hsl(${(h + 70) % 360},75%,24%)'/></linearGradient></defs><rect width='64' height='64' fill='url(#g)'/><circle cx='44' cy='20' r='10' fill='hsl(${(h + 180) % 360},60%,70%)'/></svg>`)}`;
};

// has(name): gibt es die Klasse in dieser Spotify-Version? Neuere Clients schreiben Textstile als encore-text-… statt
// e-<Version>-text-…: der Nachbau trägt beide, damit er in alten wie neuen Versionen gestaltet wird.
function build(E, dd, has = () => false) {
  const icon = (d = "<circle cx='12' cy='12' r='9'/>") => `<svg data-encore-id="icon" role="img" aria-hidden="true" class="${E}-icon" viewBox="0 0 24 24" style="--encore-icon-height:var(--encore-graphic-size-decorative-base);--encore-icon-width:var(--encore-graphic-size-decorative-base)">${d}</svg>`;
  const tertiary = (label, cls = "", attrs = "") => `<button data-encore-id="buttonTertiary" aria-label="${label}" ${attrs} class="${cls} ${E}-legacy-button ${E}-legacy-button-tertiary ${E}-overflow-wrap-anywhere ${E}-focus-border ${E}-button-tertiary--icon-only-medium ${E}-button-tertiary--icon-only encore-internal-color-text-subdued"><span aria-hidden="true" class="${E}-button__icon-wrapper">${icon()}</span></button>`;
  const playBtn = (size = "large") => `<div class="main-playButton-PlayButton" role="div"><button data-encore-id="buttonPrimary" data-is-icon-only="true" class="${E}-focus-border ${E}-legacy-button-primary ${E}-legacy-button" aria-label="Play" data-testid="play-button"><span class="${E}-overflow-wrap-anywhere ${E}-button-primary__inner encore-bright-accent-set ${E}-button-icon-only--${size}"><span aria-hidden="true" class="${E}-button__icon-wrapper">${icon("<path d='m7.05 3.606 13.49 7.788a.7.7 0 0 1 0 1.212L7.05 20.394A.7.7 0 0 1 6 19.788V4.212a.7.7 0 0 1 1.05-.606'/>")}</span></span></button></div>`;
  const secondary = (text) => `<button data-encore-id="buttonSecondary" class="${E}-text-body-small-bold ${E}-focus-border ${E}-legacy-button-secondary ${E}-legacy-button-secondary--text-base ${E}-legacy-button ${E}-legacy-button--small encore-internal-color-text-base">${text}</button>`;
  const chip = (t, on) => `<button role="checkbox" aria-checked="${!!on}" data-encore-id="chip" class="${E}-chip ${E}-overflow-wrap-anywhere ${E}-chip--small ${E}-variant--${on ? "contrasting" : "tinted"} ${E}-variant--interactive encore-internal-color-text-base ${on ? "encore-inverted-light-set" : ""} ${E}-focus-border"><span data-encore-id="text" class="${E}-text-body-small ${E}-chip__label">${t}</span></button>`;
  const card = (i, title, sub = "Playlist · Mirage") => `<div class="Card"><div data-encore-id="card" role="group" class="${E}-legacy-box ${E}-legacy-box--naked ${E}-legacy-box--interactive ${E}-card main-card-card" draggable="true">
 <div class="${E}-card__on-click"></div><div class="main-card-imageContainer" style="position:relative"><div data-encore-id="cardImage" class="${E}-card-image"><img class="main-image-image" src="${IMG(i)}" alt="" loading="eager" style="width:100%;aspect-ratio:1;border-radius:6px"></div>
 <div class="main-card-PlayButtonContainer">${playBtn("medium")}</div></div>
 <a href="#" class="${E}-text-body-medium-bold main-card-cardTitleLink ${E}-card-title" data-encore-id="cardTitle" title="${title}">${title}</a>
 <div class="${E}-text-body-small encore-internal-color-text-subdued" data-encore-id="cardSubtitle">${sub}</div></div></div>`;
  const shelf = (title, from, n = 6) => `<section class="main-shelf-shelf Shelf" aria-label="${title}"><div class="main-shelf-header"><div class="main-shelf-topRow"><h2 class="${E}-text-title-medium main-shelf-title" data-encore-id="text"><a href="#">${title}</a></h2><a href="#" class="${E}-text-body-small-bold encore-internal-color-text-subdued main-shelf-seeAll" data-encore-id="text">Alle anzeigen</a></div></div>
 <div class="main-gridContainer-gridContainer main-shelf-shelfGrid" data-testid="grid-container" style="--column-count:6;--min-container-width:150px;--grid-gap:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:16px">${Array.from({ length: n }, (_, k) => card(from + k, title + " " + (k + 1))).join("")}</div></section>`;
  const row = (i, { active = false, cols = 5 } = {}) => `<div role="row" aria-rowindex="${i + 2}" aria-selected="false"><div data-testid="tracklist-row" class="main-trackList-trackListRow main-trackList-trackListRowGrid${active ? " main-trackList-active" : ""}" draggable="true" role="presentation" style="height:56px">
 <div class="main-trackList-rowSectionIndex" role="gridcell" aria-colindex="1" tabindex="-1"><div class="main-trackList-rowMarker"><span class="${E}-text-body-medium main-trackList-number" data-encore-id="text">${i + 1}</span><button class="main-trackList-rowImagePlayButton" aria-label="Play" tabindex="-1">${icon()}</button></div></div>
 <div class="main-trackList-rowSectionStart" role="gridcell" aria-colindex="2" tabindex="-1"><img aria-hidden="false" draggable="false" loading="eager" src="${IMG(i)}" alt="" class="main-image-image main-trackList-rowImage" width="40" height="40">
  <div class="main-trackList-rowMainContent"><a draggable="false" class="${E}-text-body-medium main-trackList-rowTitle standalone-ellipsis-one-line" data-encore-id="text" dir="auto" href="#" tabindex="-1"><div class="${E}-text-body-medium" data-encore-id="text">Glass Hour ${i + 1}</div></a>
  <span class="${E}-text-body-small encore-internal-color-text-subdued main-trackList-rowSubTitle standalone-ellipsis-one-line" data-encore-id="text"><a draggable="false" dir="auto" href="#" tabindex="-1">Mirage Ensemble</a>, <a draggable="false" dir="auto" href="#" tabindex="-1">Guest ${i % 7}</a></span></div></div>
 ${cols > 3 ? `<div class="main-trackList-rowSectionVariable" role="gridcell" aria-colindex="3" tabindex="-1"><span data-encore-id="text" class="${E}-text-body-small encore-internal-color-text-subdued"><a draggable="false" class="standalone-ellipsis-one-line" dir="auto" href="#" tabindex="-1">Glass Hours ${i % 13}</a></span></div>` : ""}
 ${cols > 4 ? `<div class="main-trackList-rowSectionVariable" role="gridcell" aria-colindex="4" tabindex="-1"><span data-encore-id="text" class="${E}-text-body-small encore-internal-color-text-subdued main-trackList-rowDateAdded">vor ${(i % 9) + 1} Tagen</span></div>` : ""}
 <div class="main-trackList-rowSectionEnd" role="gridcell" aria-colindex="${cols}" tabindex="-1">${tertiary("Add to playlist", "main-trackList-rowAddToPlaylistButton", 'data-testid="add-button"')}<div class="${E}-text-body-small encore-internal-color-text-subdued main-trackList-rowDuration" data-encore-id="text">3:${String(10 + (i % 50)).padStart(2, "0")}</div>${tertiary("More options", "main-trackList-rowMoreButton")}</div>
</div></div>`;
  const headCell = (i, label, cols) => `<div class="main-trackList-rowSection${i === 1 ? "Index" : i === 2 ? "Start" : i === cols ? "End" : "Variable"}" role="columnheader" aria-colindex="${i}" aria-sort="none" tabindex="-1"><button class="main-trackList-column main-trackList-sortable" tabindex="-1"><span class="${E}-text-body-small standalone-ellipsis-one-line" data-encore-id="text">${label}</span></button></div>`;
  const GRID = {
    5: "[index] var(--tracklist-index-column-width,16px) [first] minmax(120px,var(--col1,6fr)) [var1] minmax(120px,var(--col2,4fr)) [var2] minmax(120px,var(--col3,3fr)) [last] minmax(120px,var(--col4,1fr))",
    4: "[index] var(--tracklist-index-column-width,16px) [first] minmax(120px,var(--col1,4fr)) [var1] minmax(120px,var(--col2,2fr)) [last] minmax(120px,var(--col3,1fr))",
    3: "[index] 16px [first] 4fr [last] minmax(120px,1fr)",
  };
  const trackList = (n, cols = 5, head = true) => {
    const labels = ["#", "Titel", "Album", "Hinzugefügt"].slice(0, cols - 1).concat("Dauer");
    return `<div class="main-trackList-trackListContainer"><div role="grid" aria-rowcount="${n + 1}" aria-colcount="${cols}" class="main-trackList-trackList main-trackList-indexable" tabindex="0" data-testid="track-list" style="--row-height:56px;--grid-template-columns:${GRID[cols]}">
 ${head ? `<div class="main-trackList-trackListHeader" style="top:64px"><div role="row" aria-rowindex="1" class="main-trackList-trackListHeaderRow main-trackList-trackListRowGrid">${labels.map((l, k) => headCell(k + 1, l, cols)).join("")}</div></div>` : ""}
 <div style="height:${n * 56}px;position:relative"><div role="presentation">${Array.from({ length: n }, (_, i) => row(i, { active: i === 2, cols })).join("")}</div></div></div></div>`;
  };
  const entityHeader = (kind, title, meta) => `<div class="main-entityHeader-container main-entityHeader-nonWrapped main-entityHeader-newEntityHeader main-entityHeader-standardHeight" data-testid="entity-header" style="height:var(--optimized-entity-header-height);min-height:var(--optimized-entity-header-min-height);max-height:none">
 <div class="main-entityHeader-background main-entityHeader-gradient" style="background-color:rgb(72,56,104)"></div><div class="main-entityHeader-background main-entityHeader-overlay"></div>
 <div class="main-entityHeader-imageContainer main-entityHeader-imageContainerNew" draggable="true"><img class="main-image-image main-entityHeader-image" src="${IMG(900)}" alt="" style="width:100%;height:100%"></div>
 <div class="main-entityHeader-headerText"><span class="${E}-text-body-small-bold" data-encore-id="text">${kind}</span><span class="${E}-text-title-large main-entityHeader-title" data-encore-id="text"><h1 class="${E}-text-title-large" data-encore-id="text" dir="auto">${title}</h1></span>
 <div class="main-entityHeader-metaData"><span class="${E}-text-body-small-bold" data-encore-id="text"><a href="#">Mirage Ensemble</a></span><span class="main-entityHeader-divider ${E}-text-body-small" data-encore-id="text">${meta}</span></div></div></div>`;
  const actionBar = (extra = "") => `<div class="main-actionBarBackground-background" style="background-color:rgb(72,56,104)"></div><div class="main-actionBar-ActionBar contentSpacing" data-testid="action-bar"><div class="main-actionBar-ActionBarRow main-actionBar-ActionBarRowResponsive" data-testid="action-bar-row">${playBtn()}<div class="main-actionBar-ActionBarRowActions">${extra}${tertiary("Save to Your Library")}${tertiary("Download")}${tertiary("More options")}</div></div></div>`;

  const PAGES = {
    home: {
      mPage: "home",
      title: "",
      body: () => `<section data-testid="home-page"><div class="contentSpacing" style="padding-top:64px"><div style="display:flex;gap:8px;margin-bottom:24px">${chip("Alle", true)}${chip("Musik")}${chip("Podcasts")}</div>${["Zuletzt gehört", "Für dich", "Deine Mixe"].map((t, i) => shelf(t, i * 8)).join("")}</div></section>`,
    },
    playlist: {
      mPage: "playlist",
      title: "Mirage Mix",
      body: () => `<section data-testid="playlist-page" class="playlist-playlist-playlist">${entityHeader("Playlist", "Mirage Mix", "24 Songs, 1 Std. 21 Min.")}<div class="playlist-playlist-playlistContent contentSpacing" style="padding:0">${actionBar()}<div class="contentSpacing">${trackList(24)}</div></div></section>`,
    },
    album: {
      mPage: "album",
      title: "Glass Hours",
      body: () => `<section data-testid="album-page">${entityHeader("Album", "Glass Hours", "2025 · 12 Songs, 41 Min.")}<div class="contentSpacing" style="padding:0">${actionBar()}<div class="contentSpacing">${trackList(12, 3)}</div><div class="contentSpacing">${shelf("Mehr von Mirage Ensemble", 60, 6)}</div></div></section>`,
    },
    artist: {
      mPage: "artist",
      title: "Mirage Ensemble",
      body: () => `<section data-testid="artist-page"><div class="main-entityHeader-container main-entityHeader-withBackgroundImage main-entityHeader-nonWrapped main-entityHeader-newEntityHeader main-entityHeader-fullBleedHeight" data-testid="entity-header" style="height:var(--optimized-entity-header-height);min-height:var(--optimized-entity-header-min-height);max-height:none"><div data-testid="background-image" class="main-entityHeader-background" style="background:linear-gradient(135deg,#638,#226)"></div><div class="main-entityHeader-headerText"><span class="${E}-text-title-large main-entityHeader-title" data-encore-id="text"><h1 class="${E}-text-title-large" data-encore-id="text" dir="auto">Mirage Ensemble</h1></span><span class="${E}-text-body-medium" data-encore-id="text">1.234.567 monatliche Hörer*innen</span></div></div>
 <div class="contentSpacing" style="padding:0">${actionBar(secondary("Folgen"))}<div class="contentSpacing"><h2 data-encore-id="text" class="${E}-text-title-medium">Beliebt</h2>${trackList(5, 3, false)}${shelf("Diskografie", 30, 6)}</div></div></section>`,
    },
    search: {
      mPage: "search",
      title: "",
      dropdown: true,
      body: () => `<div class="contentSpacing" style="padding-top:64px"><div style="display:flex;gap:8px;margin-bottom:24px">${chip("Alle", true)}${chip("Songs")}${chip("Künstler")}${chip("Playlists")}</div><div class="search-searchResult-tracklist">${trackList(4, 3, false)}</div>${shelf("Künstler", 70)}${shelf("Alben", 80)}</div>`,
    },
  };

  // Suchvorschläge wie im Client: Kasten (role=listbox, feste Höhe aus Spotifys Regeln) mit der Liste darin
  const ddRow = (i, t) => `<div role="row" aria-rowindex="${i + 1}"><div role="gridcell" style="display:flex;align-items:center;gap:12px;height:56px;padding:0 12px"><img class="main-image-image" src="${IMG(40 + i)}" alt="" width="40" height="40" style="border-radius:4px"><div><div class="${E}-text-body-medium" data-encore-id="text">${t}</div><div class="${E}-text-body-small encore-internal-color-text-subdued" data-encore-id="text">Song · Mirage Ensemble</div></div></div></div>`;
  const dropdown = () => `<div class="${dd ? `${dd.box} ${dd.open}` : ""}" id="recent-searches-dropdown-traits" role="listbox" data-h-dropdown><div class="${dd ? dd.list : ""}" tabindex="-1"><div role="grid">${["Glass Hours", "Mirage Mix", "Aurora", "Song of Aurora", "Pearl", "Neon Nights", "Daily Mix 1", "Vinyl Days"].map((t, i) => ddRow(i, t)).join("")}</div></div></div>`;

  const libItem = (i) => `<div role="row" aria-rowindex="${i + 1}" aria-selected="false"><div class="main-useDropTarget-base main-yourLibraryX-listItem" role="group" aria-labelledby="li-${i}"><div class="main-yourLibraryX-listItemGroup" role="button" tabindex="-1">
 <div class="main-yourLibraryX-listRowImageWrapper"><img class="main-image-image" src="${IMG(200 + i)}" alt="" width="48" height="48" loading="eager"></div>
 <div class="main-yourLibraryX-listRowDetails"><p class="${E}-text-body-medium main-yourLibraryX-listRowTitle" data-encore-id="text" id="li-${i}"><span>Playlist ${i + 1}</span></p><div class="${E}-text-body-small encore-internal-color-text-subdued main-yourLibraryX-listRowSubtitle" data-encore-id="text">Playlist · Mirage</div></div></div></div></div>`;

  // side = false: schmales Fenster, Spotify blendet die rechte Leiste dort aus
  function shell(id, { side = true } = {}) {
    const p = PAGES[id];
    return `<div id="main"><div class="Root global-nav centered-layout"><div class="Root__top-container${side ? " Root__top-container--right-sidebar-visible" : ""}" style="--left-sidebar-width:${side ? 300 : 240};--panel-gap:8px">
 <div class="Root__globalNav global-nav-bar" style="grid-area:global-nav"><div class="main-globalNav-historyButtonsContainer">${tertiary("Zurück")}${tertiary("Vor")}</div>
  <div class="main-globalNav-searchSection"><div class="main-globalNav-searchContainer" style="width:${side ? 420 : 300}px;position:relative"><form role="search"><div class="main-globalNav-searchInputContainer" style="position:relative;display:flex;align-items:center;height:48px;padding:0 12px;gap:8px">${icon()}<input data-testid="search-input" class="${E}-text-body-medium main-globalNav-searchInputText" placeholder="Was möchtest du hören?" ${p.dropdown ? 'value="glass"' : ""} style="flex:1;height:40px;border:0;background:none;color:var(--spice-text);font-size:16px"></div></form>${p.dropdown ? dropdown() : ""}</div></div>
  <div class="main-globalNav-contentRight"><div class="main-actionButtons"><button data-testid="whats-new-feed-button" aria-label="Neuigkeiten" class="${E}-legacy-button ${E}-legacy-button-tertiary ${E}-button-tertiary--icon-only encore-internal-color-text-subdued">${icon()}</button><button data-testid="user-widget-link" aria-label="Profil" class="${E}-legacy-button ${E}-legacy-button-tertiary encore-internal-color-text-base">P</button></div></div></div>
 <nav class="Root__nav-bar" aria-label="Main" style="grid-area:left-sidebar"><div id="Desktop_LeftSidebar_Id" class="main-yourLibraryX-library" style="height:100%;display:flex;flex-direction:column">
  <header class="main-yourLibraryX-header" style="padding:12px 16px"><div class="main-yourLibraryX-collapseButton"><button class="${E}-legacy-button ${E}-legacy-button-tertiary ${E}-text-body-medium-bold encore-internal-color-text-subdued">Bibliothek</button></div></header>
  <div style="display:flex;gap:8px;padding:0 16px 8px">${chip("Playlists")}${chip("Alben")}</div>
  <div class="main-yourLibraryX-libraryContainer" style="flex:1;min-height:0"><div class="main-yourLibraryX-libraryRootlist" style="height:100%;overflow:auto" data-overlayscrollbars-viewport=""><div role="grid" aria-label="Your Library" class="main-rootlist-wrapper"><div role="presentation">${Array.from({ length: 14 }, (_, i) => libItem(i)).join("")}</div></div></div></div></div></nav>
 <div id="main-view" class="Root__main-view" style="grid-area:main-view"><div class="main-view-container">
  <div class="main-topBar-container" style="--top-bar-opacity:0"><div class="main-topBar-background" style="background-color:rgb(72,56,104);opacity:0"></div><div class="main-topBar-topbarContentWrapper"><div class="main-topBar-topbarContent" style="opacity:0">${playBtn("medium")}<span class="${E}-text-title-medium">${p.title}</span></div></div></div>
  <div class="main-view-container__scroll-node" data-overlayscrollbars-initialize=""><div data-overlayscrollbars-viewport="scrollbarHidden overflowXHidden overflowYScroll" tabindex="-1" style="overflow:hidden scroll;height:100%">
   <div class="main-view-container__scroll-node-child"><main aria-label="Spotify" style="display:block">${p.body()}</main><div class="main-view-container__mh-footer-container" style="height:120px"></div></div></div></div></div></div>
 ${side ? `<div class="Root__right-sidebar" data-m-rsb="" style="grid-area:right-sidebar;width:320px;position:relative;display:flex"><div class="LayoutResizer__resize-bar LayoutResizer__inline-start" style="position:absolute;inset:0 auto 0 0;width:4px"></div>
  <div class="Root__right-sidebar-peek Root__right-sidebar-expanded" style="flex:1;min-width:0"><div class="Root__right-sidebar-overlayWrapper" style="width:100%;height:100%"><div class="Root__right-sidebar-peekContent" style="width:100%;height:100%"><div class="main-nowPlayingView-container" style="width:100%"><aside aria-label="Now playing view" data-testid="now-playing-view" class="main-nowPlayingView-panel">
   <div class="main-nowPlayingView-headerContainer" style="display:flex;align-items:center;justify-content:space-between;padding:16px"><div class="${E}-text-body-medium-bold main-nowPlayingView-headerText" data-encore-id="text"><a href="#">Mirage Mix</a></div>${tertiary("Close", "main-nowPlayingView-headerCloseButton")}</div>
   <div class="main-nowPlayingView-section" style="padding:0 16px 16px"><div class="main-nowPlayingView-coverArtContainer"><img class="main-image-image" data-testid="cover-art-image" src="${IMG(1)}" alt="" style="width:100%;aspect-ratio:1;border-radius:8px"></div>
   <div class="main-nowPlayingView-contextItemInfo" style="padding-top:16px"><div class="${E}-text-title-medium" data-encore-id="text"><a href="#">Song of Aurora</a></div><div class="${E}-text-body-medium encore-internal-color-text-subdued" data-encore-id="text"><a href="#">Aurora</a></div></div></div>
   <div class="main-nowPlayingView-section main-nowPlayingView-aboutArtist" style="padding:16px"><div class="${E}-text-body-medium-bold main-nowPlayingView-sectionHeader" data-encore-id="text">Über den*die Künstler*in</div><div class="${E}-text-body-small encore-internal-color-text-subdued" data-encore-id="text">1.234.567 monatliche Hörer*innen</div>${secondary("Folgen")}</div>
  </aside></div></div></div></div></div>` : ""}
 <div class="Root__now-playing-bar" style="grid-area:now-playing-bar"><footer data-testid="now-playing-bar" aria-label="Now playing bar" style="height:72px;display:flex;align-items:center;gap:16px;padding:0 16px">
  <div data-testid="now-playing-widget" class="main-nowPlayingWidget-nowPlaying" style="display:flex;align-items:center;gap:12px;width:30%;min-width:0"><div class="main-nowPlayingWidget-coverArt"><div data-testid="CoverSlotCollapsed__container" class="main-coverSlotCollapsed-container"><img class="main-image-image cover-art-image" src="${IMG(1)}" alt="" width="56" height="56"></div></div>
   <div class="main-nowPlayingWidget-trackInfo" style="min-width:0"><div class="${E}-text-body-small-bold" data-encore-id="text">Song of Aurora</div><div class="${E}-text-marginal encore-internal-color-text-subdued" data-encore-id="text">Aurora</div></div>${tertiary("Save to Your Library", "", 'data-testid="add-button"')}</div>
  <div class="main-nowPlayingBar-center" style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0"><div data-testid="player-controls" class="player-controls"><div class="player-controls__buttons" style="display:flex;gap:16px;align-items:center">${tertiary("Shuffle", "", 'data-testid="control-button-shuffle"')}${tertiary("Zurück", "", 'data-testid="control-button-skip-back"')}<button data-testid="control-button-playpause" data-encore-id="buttonPrimary" data-is-icon-only="true" class="${E}-focus-border ${E}-legacy-button-primary ${E}-legacy-button" aria-label="Pause"><span class="${E}-overflow-wrap-anywhere ${E}-button-primary__inner encore-inverted-light-set ${E}-button-icon-only--small"><span aria-hidden="true" class="${E}-button__icon-wrapper">${icon()}</span></span></button>${tertiary("Weiter", "", 'data-testid="control-button-skip-forward"')}${tertiary("Wiederholen", "", 'data-testid="control-button-repeat"')}</div></div>
   <div class="playback-bar" style="display:flex;align-items:center;gap:8px;width:100%;max-width:520px"><div data-testid="playback-position" class="${E}-text-body-small encore-internal-color-text-subdued playback-bar__progress-time-elapsed" data-encore-id="text">1:24</div>
    <div data-testid="playback-progressbar" class="playback-progressbar playback-progressbar-isInteractive" style="flex:1;height:12px;position:relative"><div data-testid="progress-bar" class="progress-bar" style="--progress-bar-height:4px;--progress-bar-radius:2px;--progress-bar-transform:42%;--fg-color:var(--spice-text);--bg-color:rgba(var(--spice-rgb-text),.3);--is-active-fg-color:var(--spice-button);height:12px;position:relative"><div data-testid="progress-bar-background" class="x-progressBar-progressBarBg"><div class="x-progressBar-sliderArea"><div class="x-progressBar-fillColor"></div></div></div><div data-testid="progress-bar-handle" class="progress-bar__slider"></div></div></div>
    <div data-testid="playback-duration" class="${E}-text-body-small encore-internal-color-text-subdued main-playbackBarRemainingTime-container" data-encore-id="text">3:20</div></div></div>
  <div style="width:30%;display:flex;justify-content:flex-end"><div data-testid="volume-bar">${tertiary("Stumm", "", 'data-testid="volume-bar-toggle-mute-button"')}</div></div></footer></div>
</div></div></div>`;
  }

  // Einträge aus src/selectors.js (SEL), die auf der jeweiligen Seite mindestens ein Element treffen müssen
  const EXPECT = {
    mainView: Object.keys(PAGES),
    nowPlayingBar: Object.keys(PAGES),
    nowPlayingCover: Object.keys(PAGES),
    likeButton: Object.keys(PAGES),
    grid: ["home", "album", "artist", "search"],
    card: ["home", "album", "artist", "search"],
    rows: ["playlist", "album", "artist", "search"],
  };
  const both = (html) => html.replace(new RegExp(E + "-text-((?:body|title|marginal|headline)[a-z-]*)", "g"), (m, n) => (has("encore-text-" + n) ? m + " encore-text-" + n : m));
  return { PAGES, shell: (id, o) => both(shell(id, o)), EXPECT };
}

module.exports = { build };
