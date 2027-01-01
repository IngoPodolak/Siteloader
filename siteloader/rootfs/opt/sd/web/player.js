"use strict";
// Betrachter für Bilder, Videos und Ton: eigene Bedienleiste, Vollbild und Diashow
(() => {
  const V = document.getElementById("viewer");
  const SRC = { geladen: "von der Seite", importiert: "von der Seite, importiert", andere: "Andere Quelle", gefunden: "im Ordner gefunden" };
  const len = (s) => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? h + ":" + String(m).padStart(2, "0") : m}:${String(s % 60).padStart(2, "0")}`; };
  const keep = { secs: 5, shuffle: false, volume: 1, muted: false, speed: 1 };
  try { Object.assign(keep, JSON.parse(localStorage.getItem("sd-player") || "{}")); } catch { /* ohne gemerkte Werte */ }
  const save = () => { try { localStorage.setItem("sd-player", JSON.stringify(keep)); } catch { /* nur Komfort */ } };
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2], SECS = [3, 5, 8, 10, 15, 30];
  let deck = null, back = null, pos = 0, show = false, big = false, loop = false, timer = 0, hide = 0, wake = null, seeking = false, neu = false;
  const cur = () => deck.items[pos], media = () => $(".v-main > video, .v-main > audio", V);
  const btn = (act, ic, label, cls = "") => `<button class="p-b ${cls}" data-act="${act}" aria-label="${label}" title="${label}">${icon(ic)}</button>`;

  // In RAIDPool OS gibt es einen eigenen Player. Er bekommt das Video samt allen anderen der Auswahl, hier bleiben Bild und Angaben stehen
  const rp = () => { try { return window.parent !== window && typeof parent.rpFilm === "function"; } catch { return false; } };
  const film = () => { const a = cur(), l = deck.items.filter((x) => x.kind === "video"); media()?.pause(); parent.rpFilm(l.map((x) => ({ name: x.name.replace(/\.\w{2,4}$/, ""), url: new URL(`file/${x.id}`, location.href).pathname, merk: `siteloader-${x.id}` })), l.indexOf(a)); };

  // deck: { items, more } – more lädt weitere Einträge nach, falls es welche gibt
  function open(d, i, slide = false) {
    deck = d; back = null; V.hidden = false; document.body.style.overflow = "hidden"; loop = false;
    show = false; neu = !slide; go(i); neu = false; if (slide) start();
  }
  async function start() {
    show = true; full(true); awake(true);
    if (keep.shuffle) await mix(true); else paint();
  }
  function stop() { show = false; clearTimeout(timer); awake(false); if (back) { const id = cur().id; deck = back; back = null; const i = deck.items.findIndex((x) => x.id === id); if (i >= 0) pos = i; else { pos = Math.min(pos, deck.items.length - 1); return go(pos); } } full(false); paint(); }
  // Zufällige Reihenfolge über alle passenden Medien, nicht nur über die schon geladenen
  async function mix(on) {
    if (on && deck.random) { try { const d = await deck.random(); if (d.items.length && show) { back ??= deck; deck = d; return go(0); } } catch (e) { toast(e.message); } } else if (!on && back) { const id = cur().id; deck = back; back = null; pos = Math.max(0, deck.items.findIndex((x) => x.id === id)); }
    paint();
  }
  function shut() {
    clearTimeout(timer); clearTimeout(hide); show = big = false; awake(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    media()?.pause(); V.hidden = true; V.className = ""; V.innerHTML = ""; document.body.style.overflow = "";
  }
  async function awake(on) {                                             // Bildschirm während der Diashow anlassen
    try { if (on) wake = await navigator.wakeLock?.request("screen"); else { await wake?.release(); wake = null; } } catch { wake = null; }
  }
  function full(on) {
    big = on; V.classList.toggle("big", on); stir();
    if (on && !document.fullscreenElement) V.requestFullscreen?.().catch(() => {});       // sonst füllt der Betrachter das App-Fenster
    else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    paint();
  }
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && big && !V.hidden) { if (show) stop(); else full(false); } });

  function go(i) {
    clearTimeout(timer);
    if (i < 0) i = 0;
    if (i >= deck.items.length) { if (!show) return; i = 0; }
    const a = deck.items[pos = i]; if (!a) return;
    if (i > deck.items.length - 20) deck.more?.();
    media()?.pause();
    const ext = a.kind === "video" && !show && rp(), el = ext ? `<img src="thumb/${a.id}" alt="${esc(a.name)}"><button class="v-b v-film" data-act="film" aria-label="Im Player abspielen" title="Im Player abspielen">${icon("play")}</button>` : a.kind === "image" ? `<img src="file/${a.id}" alt="${esc(a.name)}">` : a.kind === "video" ? `<video src="file/${a.id}" poster="thumb/${a.id}" playsinline></video>` : `<audio src="file/${a.id}"></audio><span class="v-au">${icon("note")}<b>${esc(a.name)}</b></span>`;
    V.innerHTML = `<div class="v-main">${el}<button class="v-b l" data-act="prev" aria-label="Zurück">${icon("left")}</button><button class="v-b r" data-act="next" aria-label="Weiter">${icon("right")}</button><button class="v-b x" data-act="x" aria-label="Schließen">${icon("close")}</button><div class="v-bar"></div></div>
      <aside><h2>${esc(a.person || "Käufe")}</h2><dl><dt>Datum</dt><dd>${a.taken_estimated ? "ca. " + new Date(a.taken * 1000).toLocaleDateString("de-DE", { month: "long", year: "numeric" }) + " (geschätzt)" : when(a.taken)}</dd><dt>Datei</dt><dd>${esc(a.name)}</dd>${a.original_name ? `<dt>Ursprünglicher Name</dt><dd>${esc(a.original_name)}</dd>` : ""}<dt>Quelle</dt><dd>${SRC[a.source] || esc(a.source)}</dd><dt>Größe</dt><dd>${bytes(a.size)}${a.width ? ` · ${a.width} × ${a.height}` : ""}${a.duration ? " · " + len(a.duration) : ""}</dd><dt>Ordner</dt><dd>${esc(a.path.slice(0, a.path.lastIndexOf("/")))}</dd></dl>${a.person && a.kind !== "audio" ? `<button class="btn" data-act="portrait">${icon("img")} Als Profilbild</button>` : ""}${a.person ? `<button class="btn" data-act="person">Alle Medien von ${esc(a.person)}</button>` : ""}</aside>`;
    if (ext) { paint(); if (neu) { neu = false; film(); } return; }
    const m = media();
    if (m) {
      Object.assign(m, { volume: keep.volume, muted: keep.muted, loop: loop && !show }); m.defaultPlaybackRate = m.playbackRate = keep.speed;
      m.ontimeupdate = m.ondurationchange = m.onprogress = tick; m.onplay = m.onpause = () => { paint(); stir(); };
      m.onended = () => { if (show) step(1); };
      m.play().catch(() => paint());
      m.onerror = broken;
    } else {
      const img = $(".v-main > img", V);
      img.onload = () => { if (show) { timer = setTimeout(() => step(1), keep.secs * 1000); const n = deck.items[pos + 1]; if (n?.kind === "image") new Image().src = `file/${n.id}`; } };
      img.onerror = broken;
    }
    paint();
  }
  const step = (d) => go(pos + d);
  function broken() {
    $(".v-main > img, .v-main > video, .v-main > audio", V)?.remove(); $(".v-au", V)?.remove();
    $(".v-main", V)?.insertAdjacentHTML("afterbegin", `<span class="v-au">${icon("file")}<b>Diese Datei kann dein Browser nicht anzeigen</b><small>${esc(cur().name)}</small></span>`);
    paint(); if (show) timer = setTimeout(() => step(1), 2500);
  }

  // ---- Bedienleiste
  function paint() {
    const bar = $(".v-bar", V); if (!bar || V.hidden) return;
    const a = cur(), m = media(), vid = m?.tagName === "VIDEO";
    $(".v-b.l", V).disabled = pos === 0; $(".v-b.r", V).disabled = pos >= deck.items.length - 1 && !show;
    bar.innerHTML = `${m ? `<div class="p-seek"><span class="p-now">0:00</span><input type="range" min="0" max="1000" value="0" data-in="seek" aria-label="Stelle im ${vid ? "Video" : "Ton"}"><span class="p-len">${len(a.duration)}</span></div>` : ""}
      <div class="p-row">${m ? btn("play", m.paused ? "play" : "pause", m.paused ? "Abspielen" : "Pause") + btn("back10", "back10", "10 Sekunden zurück") + btn("fwd10", "fwd10", "10 Sekunden vor") + btn("mute", m.muted || !m.volume ? "mute" : "vol", m.muted ? "Ton an" : "Ton aus") + `<input class="p-vol" type="range" min="0" max="100" value="${m.muted ? 0 : Math.round(m.volume * 100)}" data-in="vol" aria-label="Lautstärke">` : ""}
      <span class="grow"></span>${show ? `<select data-in="secs" aria-label="Anzeigedauer der Bilder">${SECS.map((s) => `<option value="${s}" ${s === keep.secs ? "selected" : ""}>${s} s</option>`).join("")}</select>` : ""}${show ? btn("shuffle", "shuffle", "Zufällige Reihenfolge", keep.shuffle ? "on" : "") : ""}${m ? `<select data-in="speed" aria-label="Geschwindigkeit">${SPEEDS.map((s) => `<option value="${s}" ${s === keep.speed ? "selected" : ""}>${String(s).replace(".", ",")}×</option>`).join("")}</select>` : ""}${m && !show ? btn("loop", "loop", "Wiederholen", loop ? "on" : "") : ""}${vid && document.pictureInPictureEnabled ? btn("pip", "pip", "Bild im Bild") : ""}
      ${btn("show", show ? "stop" : "slides", show ? "Diashow beenden" : "Diashow starten", show ? "on" : "")}${btn("full", big ? "small" : "full", big ? "Vollbild beenden" : "Vollbild")}</div>`;
    tick();
  }
  function tick() {
    const m = media(), r = $("[data-in=seek]", V); if (!m || !r) return;
    const d = Number.isFinite(m.duration) ? m.duration : cur().duration || 0;
    $(".p-len", V).textContent = len(d);
    if (!seeking) { r.value = d ? (m.currentTime / d) * 1000 : 0; $(".p-now", V).textContent = len(m.currentTime); }
    const b = m.buffered; r.style.setProperty("--p", r.value / 10 + "%"); r.style.setProperty("--b", (d && b.length ? (b.end(b.length - 1) / d) * 100 : 0) + "%");
  }
  // Leiste ausblenden, solange im Vollbild etwas läuft und niemand etwas berührt
  function stir() {
    V.classList.remove("idle"); clearTimeout(hide);
    hide = setTimeout(() => { if (big && !(media()?.paused) && !V.querySelector("select:focus")) V.classList.add("idle"); }, 3000);
  }
  const jump = (s) => { const m = media(); if (m) { m.currentTime = Math.min(Math.max(0, m.currentTime + s), m.duration || 0); stir(); } };
  const toggle = () => { const m = media(); if (m) { if (m.paused) m.play().catch(() => {}); else m.pause(); } };
  const ACT = {
    film, x: shut, prev: () => step(-1), next: () => step(1), play: toggle, back10: () => jump(-10), fwd10: () => jump(10),
    mute: () => { const m = media(); keep.muted = m.muted = !m.muted; if (!m.muted && !m.volume) keep.volume = m.volume = 0.5; save(); paint(); },
    loop: () => { loop = !loop; media().loop = loop; paint(); },
    pip: () => (document.pictureInPictureElement ? document.exitPictureInPicture() : media().requestPictureInPicture()).catch(() => toast("Bild im Bild geht hier nicht")),
    full: () => full(!big), show: () => { if (show) stop(); else { start(); const i = $(".v-main > img", V); if (i?.complete && !keep.shuffle) i.onload(); } },
    shuffle: () => { keep.shuffle = !keep.shuffle; save(); mix(keep.shuffle); },
    portrait: () => { clearTimeout(timer); window.sdPortrait(cur().person_id, $(".v-main > img, .v-main > video", V)); },
    person: () => { const p = cur().person_id; shut(); window.sdMedia({ person: p }); window.viewMedia($("#tab-media")); },
  };
  let touch = false, tapped = 0;
  V.addEventListener("pointerdown", (e) => { touch = e.pointerType === "touch"; }, true);
  V.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") stir(); });
  V.onclick = (e) => {
    const b = e.target.closest("[data-act]");
    if (b) { ACT[b.dataset.act](); if (!V.hidden) stir(); return; }
    if (e.target.closest(".v-bar, aside")) return stir();
    if (!e.target.closest(".v-main")) return;
    if (touch) { if (V.classList.contains("idle") || !big) stir(); else V.classList.add("idle"); return; }
    if (e.detail === 1 && media()) tapped = setTimeout(toggle, 220);
  };
  V.ondblclick = (e) => {
    if (e.target.closest(".v-bar, aside, button") || !e.target.closest(".v-main")) return;
    clearTimeout(tapped);
    if (touch && media()) { const r = $(".v-main", V).getBoundingClientRect(); jump(e.clientX < r.left + r.width / 2 ? -10 : 10); } else full(!big);
  };
  V.addEventListener("input", (e) => {
    const k = e.target.dataset.in, m = media();
    if (k === "seek" && m?.duration) { seeking = true; const t = (e.target.value / 1000) * m.duration; $(".p-now", V).textContent = len(t); e.target.style.setProperty("--p", e.target.value / 10 + "%"); }
    if (k === "vol") { keep.volume = m.volume = e.target.value / 100; keep.muted = m.muted = !+e.target.value; $("[data-act=mute]", V).innerHTML = icon(m.muted ? "mute" : "vol"); save(); }
    stir();
  });
  V.addEventListener("change", (e) => {
    const k = e.target.dataset.in, m = media();
    if (k === "seek") { seeking = false; if (m?.duration) m.currentTime = (e.target.value / 1000) * m.duration; }
    if (k === "speed") { keep.speed = +e.target.value; m.playbackRate = m.defaultPlaybackRate = keep.speed; save(); }
    if (k === "secs") { keep.secs = +e.target.value; save(); if (!m) { clearTimeout(timer); timer = setTimeout(() => step(1), keep.secs * 1000); } }
    e.target.blur(); stir();
  });
  document.addEventListener("keydown", (e) => {
    if (V.hidden || document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey || e.target.matches("select, input")) return;
    const k = { Escape: () => (show ? stop() : big ? full(false) : shut()), ArrowLeft: ACT.prev, ArrowRight: ACT.next, " ": () => (media() ? toggle() : ACT.show()), j: ACT.back10, l: ACT.fwd10, m: () => media() && ACT.mute(), f: ACT.full, s: ACT.show }[e.key];
    if (k) { e.preventDefault(); k(); if (!V.hidden) stir(); }
  });
  let x0 = null;
  V.addEventListener("touchstart", (e) => { x0 = e.touches.length === 1 && !e.target.closest(".v-bar, aside") ? e.touches[0].clientX : null; }, { passive: true });
  V.addEventListener("touchend", (e) => { if (x0 === null) return; const d = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(d) > 60) step(d < 0 ? 1 : -1); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && show) awake(true); });
  window.sdOpen = open;
})();
