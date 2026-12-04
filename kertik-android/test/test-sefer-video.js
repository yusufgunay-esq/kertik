/* Sefer video sahnesi testleri: durum makinesi, çapraz geçiş, pil, hata, vakit.
   jsdom'da koşar, tarayıcı gerektirmez. Video öğeleri sahte: play/pause/duration
   taklit edilir, "canplay" yerine readyState 4 verilir; olayları (ended, timeupdate)
   test elle tetikler. Doğrulanan şey piksel değil, HANGİ klibin ne zaman seçildiği.

   Koşturmak için:  node test-sefer-video.js
*/
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");

const HTML = path.join(__dirname, "../app/src/main/assets/index.html");
const KAYNAK = fs.readFileSync(HTML, "utf8");
let pass = 0, fail = 0;
function ok(ad, kosul, ek) {
  if (kosul) { pass++; console.log("  ✓ " + ad); }
  else { fail++; console.log("  ✗ " + ad, ek === undefined ? "" : ek); }
}
const bekle = ms => new Promise(r => setTimeout(r, ms || 15));

const MANIFEST = {
  surum: 2,
  klipler: {
    liman:  { dongu: true,  gun: "liman_gun.mp4",  aksam: "liman_aksam.mp4" },
    kalkis: { dongu: false, gun: "kalkis_gun.mp4", aksam: "kalkis_aksam.mp4" },
    olta:   { dongu: false, gun: "olta_gun.mp4",   aksam: "olta_aksam.mp4" },
    bekle:  { dongu: true,  gun: "bekle_gun.mp4",  aksam: "bekle_aksam.mp4" },
    av:     { dongu: false, gun: "av_gun.mp4",     aksam: "av_aksam.mp4" },
    mola:   { dongu: true,  gun: "mola_gun.mp4",   aksam: "mola_aksam.mp4" },
    donus:  { dongu: false, gun: "donus_gun.mp4",  aksam: "donus_aksam.mp4" }
  }
};

function sahteCtx() {
  const c = { canvas: null, globalAlpha: 1, globalCompositeOperation: "source-over", strokeStyle: "", fillStyle: "", lineWidth: 1, lineCap: "", lineJoin: "" };
  const yut = ["beginPath", "moveTo", "lineTo", "stroke", "fill", "fillRect", "clearRect", "setTransform", "drawImage", "putImageData",
    "closePath", "arc", "ellipse", "save", "restore", "translate", "rotate", "scale", "setLineDash", "quadraticCurveTo", "bezierCurveTo",
    "arcTo", "clip", "rect", "roundRect", "fillText", "strokeText", "strokeRect", "resetTransform", "getLineDash"];
  for (const k of yut) c[k] = () => {};
  c.measureText = t => ({ width: String(t).length * 6 });
  c.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const grad = { addColorStop() {} };
  c.createRadialGradient = () => grad;
  c.createLinearGradient = () => grad;
  return c;
}

/* saat: günün kaçıncı saatine çapalı (yerel). ofs.v her zaman kaydırılabilir. */
async function kur(secenek) {
  /* tarih sabit: vakit mevsime göre kayar (haziranda 18:00 gündüzdür), test hangi gün koşarsa koşsun aynı */
  const o = Object.assign({ saat: 12, dakika: 0, tarih: [2026, 11, 4], kayit: null, manifest: "tamam", m: null, azalt: false, ofset: 0 }, secenek || {});
  const d0 = new Date(o.tarih[0], o.tarih[1], o.tarih[2], o.saat, o.dakika, 0, 0);
  const ofs = { v: d0.getTime() - Date.now() + o.ofset };
  const gunluk = { oynat: [], durdur: [], uyari: [] };
  const dom = new JSDOM(KAYNAK, {
    runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/",
    beforeParse(w) {
      const GD = w.Date;
      class SahteDate extends GD {
        constructor(...a) { if (a.length) super(...a); else super(GD.now() + ofs.v); }
        static now() { return GD.now() + ofs.v; }
      }
      w.Date = SahteDate;
      if (!w.structuredClone) w.structuredClone = x => JSON.parse(JSON.stringify(x));
      w.HTMLCanvasElement.prototype.getContext = function () { const c = sahteCtx(); c.canvas = this; return c; };
      w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
      /* video öğesi: gerçek kod çözme yok */
      const P = w.HTMLMediaElement.prototype;
      const tanim = (ad, tutucu) => Object.defineProperty(P, ad, Object.assign({ configurable: true }, tutucu));
      tanim("readyState", { get() { return 4; } });
      tanim("paused", { get() { return this._p !== false; } });
      tanim("duration", { get() { return this._d == null ? 8 : this._d; } });
      tanim("currentTime", { get() { return this._t || 0; }, set(v) { this._t = v; } });
      P.play = function () { this._p = false; gunluk.oynat.push({ id: this.id, src: this.getAttribute("src") }); return Promise.resolve(); };
      P.pause = function () { this._p = true; gunluk.durdur.push({ id: this.id }); };
      P.load = function () {};
      w.matchMedia = q => ({ matches: o.azalt && /reduced-motion/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.console.warn = (...a) => { gunluk.uyari.push(a.join(" ")); };
      if (o.manifest === "tamam") {
        const mf = o.m || MANIFEST;
        w.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(JSON.stringify(mf))) });
      } else if (o.manifest === "hata") {
        w.fetch = () => Promise.reject(new Error("ag yok"));
      } else if (o.manifest === "404") {
        w.fetch = () => Promise.resolve({ ok: false, json: () => Promise.reject(new Error("404")) });
      }
      if (o.kayit) w.localStorage.setItem("kertik.v1", JSON.stringify(o.kayit));
    }
  });
  const w = dom.window;
  await bekle(120);
  return { w, d: w.document, ofs, gunluk, dom };
}

const durum = u => u.w.eval("SEFER.durum()");
const klip = u => durum(u).klip;
const tikla = (u, id) => u.d.getElementById(id).dispatchEvent(new u.w.MouseEvent("click", { bubbles: true }));
/* şu an görünen (çapraz geçişin ön yüzündeki) video */
const onVideo = u => u.d.querySelector(".sefer-v.ust");
const onDosya = u => { const v = onVideo(u); return v ? v.getAttribute("src") : null; };
const bitir = async u => { const v = onVideo(u); v.dispatchEvent(new u.w.Event("ended")); await bekle(); };
const bitise_yakin = async u => { const v = onVideo(u); v._d = 8; v._t = 7.7; v.dispatchEvent(new u.w.Event("timeupdate")); await bekle(); };
const ileri = async (u, dk) => { u.ofs.v += dk * 60000; u.w.eval("SEFER.tazele()"); await bekle(); };
const gizle = (u, g) => {
  Object.defineProperty(u.d, "hidden", { configurable: true, get: () => g });
  u.d.dispatchEvent(new u.w.Event("visibilitychange"));
};

(async () => {
  console.log("\n1) Kaynak: eski 2B sahne söküldü");
  {
    ok("TEKNE_SPRITE_VERI kaynakta yok", !/TEKNE_SPRITE_VERI/.test(KAYNAK));
    ok('getElementById("masa") kaynakta yok', !/getElementById\("masa"\)|el\("masa"\)/.test(KAYNAK));
    ok("MASA adı kaynakta yok", !/MASA\b/.test(KAYNAK));
    ok('<canvas id="masa"> yok', !/id="masa"/.test(KAYNAK));
    ok("video öğelerinde loop özniteliği yok", !/<video[^>]*\bloop\b/.test(KAYNAK));
  }

  console.log("\n2) Hazır, başlat, olta, bekle");
  {
    const u = await kur({ saat: 12 });
    ok("hazırda liman döngüsü", klip(u) === "liman", klip(u));
    ok("liman gün dosyası oynuyor", /liman_gun\.mp4$/.test(onDosya(u) || ""), onDosya(u));
    ok("hazırda gece süzgeci yok (12:00)", !u.d.getElementById("sefer").classList.contains("gece"));
    tikla(u, "bStart"); await bekle();
    ok("başlatınca kalkış", klip(u) === "kalkis", klip(u));
    ok("kalkıştan sonra olta kuyrukta", JSON.stringify(durum(u).kuyruk) === '["olta"]', JSON.stringify(durum(u).kuyruk));
    ok("liman ve kalkış aynı sahnede: kısa geçiş", onVideo(u).style.transitionDuration === "450ms", onVideo(u).style.transitionDuration);
    await bitir(u);
    ok("kalkış bitince olta", klip(u) === "olta", klip(u));
    ok("iskeleden açık denize uzun erime (1400 ms)", onVideo(u).style.transitionDuration === "1400ms", onVideo(u).style.transitionDuration);
    ok("tek seferlik klip kendi içinde sarmaz", onVideo(u).loop === false);
    await bitir(u);
    ok("olta bitince bekle döngüsü", klip(u) === "bekle" && durum(u).kuyruk.length === 0, JSON.stringify(durum(u)));

    console.log("\n3) Dikişsiz döngü: kuyruk boşken klip kendi içinde sarar");
    await bekle(1500);
    const once = onVideo(u).id, oynatOnce = u.gunluk.oynat.length;
    ok("döngü klibi loop ile oynuyor", onVideo(u).loop === true);
    await bitise_yakin(u);
    ok("bitişe yakınken tampon değişmedi", onVideo(u).id === once, onVideo(u).id + " / " + once);
    ok("sarma için yeni play() yok", u.gunluk.oynat.length === oynatOnce, u.gunluk.oynat.length + " / " + oynatOnce);
    ok("tek tampon görünür, çapraz yok", u.d.querySelectorAll(".sefer-v.on").length === 1);
    ok("hâlâ bekle döngüsü", klip(u) === "bekle" && /bekle_gun\.mp4$/.test(onDosya(u) || ""));

    console.log("\n4) Av: hoşgörü, tek av, iki balık aynı anda");
    await ileri(u, 20);
    ok("20 dk sonra kuyrukta tek av", JSON.stringify(durum(u).kuyruk) === '["av"]', JSON.stringify(durum(u).kuyruk));
    ok("av kuyruktayken bekle sürüyor", klip(u) === "bekle");
    await bitise_yakin(u);
    ok("döngü sınırında av oynadı", klip(u) === "av" && durum(u).kuyruk.length === 0, JSON.stringify(durum(u)));
    await bitir(u);
    ok("av bitince bekle", klip(u) === "bekle", klip(u));
    /* hoşgörü: seansın ilk 10 saniyesi içinde sayılan av klip tetiklemez */
    const eskiBas = u.w.eval("activeSession().startedAt");
    u.ofs.v += 20 * 60000;
    u.w.eval("activeSession().startedAt = now() - 5000");
    u.w.eval("SEFER.tazele()"); await bekle();
    ok("hoşgörü penceresinde av yok", durum(u).kuyruk.length === 0, JSON.stringify(durum(u).kuyruk));
    u.w.eval("activeSession().startedAt = " + eskiBas);
    /* bir seferde birden çok balık: kuyrukta yine tek av */
    await ileri(u, 90);
    const n = durum(u).kuyruk.filter(k => k === "av").length;
    ok("iki balık birden gelince tek av", n === 1, JSON.stringify(durum(u).kuyruk));

    console.log("\n5) Mola ve dönüş");
    u.w.takeBreak(); await bekle();
    ok("molada mola döngüsü, av kuyruğu boşaldı", klip(u) === "mola" && durum(u).kuyruk.length === 0, JSON.stringify(durum(u)));
    u.w.resume(); await bekle();
    ok("moladan dönünce bekle", klip(u) === "bekle", klip(u));

    console.log("\n6) Bitir: dönüş, sonra liman");
    u.w.finish(); await bekle();
    ok("bitirince dönüş klibi", klip(u) === "donus", klip(u));
    await bitir(u);
    ok("dönüş bitince liman", klip(u) === "liman", klip(u));
  }

  console.log("\n7) Yenilemede açık seans: kalkış oynamaz");
  {
    const u1 = await kur({ saat: 12 });
    tikla(u1, "bStart"); await bekle();
    u1.ofs.v += 5 * 60000;
    u1.w.saveHemen();
    const kayit = JSON.parse(u1.w.localStorage.getItem("kertik.v1"));
    const u2 = await kur({ saat: 12, kayit, ofset: 5 * 60000 });
    ok("açık seansla yüklenince doğrudan bekle", klip(u2) === "bekle" && durum(u2).kuyruk.length === 0, JSON.stringify(durum(u2)));
    ok("kalkış hiç oynatılmadı", !u2.gunluk.oynat.some(p => /kalkis/.test(p.src || "")));
    /* molada yüklenirse mola */
    u2.w.takeBreak(); await bekle();
    u2.w.saveHemen();
    const kayit2 = JSON.parse(u2.w.localStorage.getItem("kertik.v1"));
    const u3 = await kur({ saat: 12, kayit: kayit2, ofset: 6 * 60000 });
    ok("molada yüklenince mola", klip(u3) === "mola", klip(u3));
  }

  console.log("\n8) Pil: ekran gizlenince iki video durur, yarım klip tekrar oynamaz");
  {
    const u = await kur({ saat: 12 });
    tikla(u, "bStart"); await bekle();
    ok("kalkış sürerken", klip(u) === "kalkis");
    const oncekiOynat = u.gunluk.oynat.length;
    gizle(u, true); await bekle();
    const durmus = [...u.d.querySelectorAll(".sefer-v")].every(v => v.paused);
    ok("hidden iken iki video da durdu", durmus);
    gizle(u, false); await bekle();
    ok("görünür olunca döngü (bekle) başladı", klip(u) === "bekle", klip(u));
    const yeni = u.gunluk.oynat.slice(oncekiOynat);
    ok("yarım kalan kalkış yeniden oynatılmadı", yeni.length > 0 && yeni.every(p => !/kalkis/.test(p.src || "")), JSON.stringify(yeni));
  }

  console.log("\n9) Vakit: gece süzgeci ve akşam dosyaları");
  {
    const g = await kur({ saat: 21 });
    ok("21:00'de gece süzgeci var", g.d.getElementById("sefer").classList.contains("gece") && durum(g).gece === true);
    ok("21:00'de akşam dosyası", /liman_aksam\.mp4$/.test(onDosya(g) || ""), onDosya(g));
    const a = await kur({ saat: 18 });
    ok("18:00'de akşam var, süzgeç yok", !a.d.getElementById("sefer").classList.contains("gece") && /aksam/.test(onDosya(a) || ""), onDosya(a));
    const k = await kur({ saat: 3 });
    ok("03:00'te de gece süzgeci", k.d.getElementById("sefer").classList.contains("gece"));
  }

  console.log("\n10) Hata: manifest okunamadı, afiş durağan, ekranda metin yok");
  {
    for (const tur of ["hata", "404"]) {
      const u = await kur({ saat: 12, manifest: tur });
      ok("(" + tur + ") manifest durumu hata", durum(u).manifest === "hata", durum(u).manifest);
      ok("(" + tur + ") hiçbir video oynamadı", u.gunluk.oynat.length === 0);
      ok("(" + tur + ") afiş gösteriliyor", /liman_gun\.jpg$/.test(u.d.getElementById("seferAfis").getAttribute("src") || ""));
      ok("(" + tur + ") video görünür değil", u.d.querySelectorAll(".sefer-v.on").length === 0);
      ok("(" + tur + ") ekranda hata metni yok", u.d.getElementById("sefer").textContent.trim() === "" && !/okunamad|hata/i.test(u.d.getElementById("timerPage").textContent));
      ok("(" + tur + ") konsola tek uyarı", u.gunluk.uyari.length === 1, u.gunluk.uyari.length);
    }
    const u = await kur({ saat: 12 });
    const v = onVideo(u);
    v.dispatchEvent(new u.w.Event("error")); await bekle();
    ok("video error olunca afiş durağan, video kapalı", u.d.querySelectorAll(".sefer-v.on").length === 0);
    ok("video hatası tek uyarı verdi, ekrana yazmadı", u.gunluk.uyari.length === 1 && u.d.getElementById("sefer").textContent.trim() === "");
  }

  console.log("\n11) Hareketi azalt: video hiç oynamaz");
  {
    const u = await kur({ saat: 12, azalt: true });
    tikla(u, "bStart"); await bekle();
    ok("play() hiç çağrılmadı", u.gunluk.oynat.length === 0, u.gunluk.oynat.length);
    ok("afiş görünüyor, tek seferlik klip yerine döngü afişi", klip(u) === "bekle" && /bekle_gun\.jpg$/.test(u.d.getElementById("seferAfis").getAttribute("src") || ""), klip(u));
  }

  console.log("\n12) Kayıt sayfası: ay denizinin altında tek satır kimlik (fotoğraf yok)");
  {
    const u = await kur({ saat: 12 });
    tikla(u, "bStart"); await bekle();
    u.ofs.v += 30 * 60000;
    u.w.finish(); await bekle();
    u.w.setTab("log"); u.w.render(); await bekle();
    const kutu = u.d.getElementById("wallBox");
    const kim = kutu && kutu.querySelector("button.deniz-kimlik");
    ok("denizin altında kimlik düğmesi var", !!kim);
    ok("ay denizi (.gelgit) kimliğin üstünde", !!(kim && kutu.querySelector(".gelgit") && kutu.querySelector(".gelgit").compareDocumentPosition(kim) & 4));
    ok("kimlikte resim yok", !!kim && !kim.querySelector("img"));
    ok("eski fotoğraf kartı (.deniz-pano) hiçbir yerde yok", u.d.querySelectorAll(".deniz-pano, .deniz-pano-img").length === 0);
    ok("kimlikte unvan dolu", !!(kim && /Denizcisi|Kaptanı/.test(kim.querySelector(".deniz-kimlik-ad").textContent)),
      kim && kim.querySelector(".deniz-kimlik-ad").textContent);
    ok("alt satır 'av defteri' ile bitiyor", !!(kim && /av defteri$/.test(kim.querySelector(".deniz-kimlik-alt").textContent.trim())),
      kim && kim.querySelector(".deniz-kimlik-alt").textContent);
    ok("eski 'fener yandı' yazısı yok", !/fener yandı/.test(u.d.getElementById("logPage").textContent));
    ok("kayıt sayfasında tuval kalmadı (mini deniz tuvali yok)", u.d.querySelectorAll(".deniz-kart-tuval, #kayitDenizTuval").length === 0);
    ok("kimlikten başka kimlik eklenmedi (render tekrarında çift düğme yok)", (u.w.render(), kutu.querySelectorAll("button.deniz-kimlik").length === 1));
    kim.click(); await bekle();
    ok("kimliğe dokununca av sekmesi açılır", u.d.getElementById("avPage").classList.contains("on") && u.d.querySelectorAll("#avBody .defter-kart").length > 20);
  }

  console.log("\n13) Sayaçta kapanış sayfası: dönüş klibi görünür kalır");
  {
    const kural = (KAYNAK.match(/\.sayacta #sheet\{[^}]*\}/) || [""])[0];
    ok("sayaç sekmesi kuralı backdrop-filter: none", /backdrop-filter:none/.test(kural) && /-webkit-backdrop-filter:none/.test(kural), kural);
    ok("gradyanın üst durağı tam şeffaf (açık tema)", /linear-gradient\(to bottom,rgba\(58,46,32,0\) 0%,rgba\(58,46,32,0\) 45%,rgba\(58,46,32,\.28\) 100%\)/.test(kural));
    ok("koyu tema aynı duraklar, üst şeffaf", /:root\.dark\.sayacta #sheet\{background:linear-gradient\(to bottom,rgba\(0,0,0,0\) 0%,rgba\(0,0,0,0\) 45%,rgba\(0,0,0,\.55\) 100%\)/.test(KAYNAK));
    const u = await kur({ saat: 12 });
    ok("sayaçta html.sayacta var", u.d.documentElement.classList.contains("sayacta"));
    u.w.setTab("log"); await bekle();
    ok("başka sekmede sayacta kalkar", !u.d.documentElement.classList.contains("sayacta"));
  }

  console.log("\n14) Liman günü: vakit tablosu, değişkenler, biniş ve iniş");
  {
    const u = await kur({ saat: 12 });
    const vk = (y, a, g, h, dk) => u.w.eval(`EGE_SES.vakitKodu(new Date(${y}, ${a}, ${g}, ${h}, ${dk}).getTime())`);
    ok("2026-01-15 07:00 gece, 08:00 şafak", vk(2026, 0, 15, 7, 0) === "gece" && vk(2026, 0, 15, 8, 0) === "safak");
    ok("2026-01-15 12:00 gün, 17:30 akşam, 19:00 gece", vk(2026, 0, 15, 12, 0) === "gun" && vk(2026, 0, 15, 17, 30) === "aksam" && vk(2026, 0, 15, 19, 0) === "gece");
    ok("2026-06-15 05:00 şafak, 20:00 akşam, 22:00 gece", vk(2026, 5, 15, 5, 0) === "safak" && vk(2026, 5, 15, 20, 0) === "aksam" && vk(2026, 5, 15, 22, 0) === "gece");
    ok("2026-12-04 16:35 gün, 16:37 akşam", vk(2026, 11, 4, 16, 35) === "gun" && vk(2026, 11, 4, 16, 37) === "aksam");
    ok("kaynakta vakit tablosu tek (DOGUS bir kez)", (KAYNAK.match(/const DOGUS = \[/g) || []).length === 1);
  }
  {
    const M3 = {
      surum: 3,
      klipler: Object.assign(JSON.parse(JSON.stringify(MANIFEST.klipler)), {
        liman: { dongu: true, degiskenler: {
          iskele:  { gun: "liman_iskele_gun.mp4", aksam: "liman_iskele_aksam.mp4" },
          guverte: { gun: "liman_guverte_gun.mp4" },
          bos:     { aksam: "liman_bos_aksam.mp4" } } },
        binis: { dongu: false, degiskenler: {
          iskele:  { gun: "binis_iskele_gun.mp4", aksam: "binis_iskele_aksam.mp4" },
          guverte: { gun: "binis_guverte_gun.mp4" },
          bos:     { aksam: "binis_bos_aksam.mp4" } } },
        inis: { dongu: false, gun: "inis_gun.mp4", aksam: "inis_aksam.mp4", sonra: { gun: "guverte", aksam: "bos" } }
      })
    };
    const tohum = (u, s) => u.w.eval(`SEFER._tohum(${JSON.stringify(s)})`);
    const u = await kur({ saat: 12, m: M3 });
    const bek = ["iskele", "guverte"][tohum(u, "2026-12-04|gun") % 2];
    ok("gündüz değişkeni tohumdan (" + bek + ")", durum(u).degisken === bek && onDosya(u).endsWith("liman_" + bek + "_gun.mp4"), JSON.stringify(durum(u)));
    const u2 = await kur({ saat: 14, m: M3 });
    ok("aynı gün ve vakitte aynı değişken", durum(u2).degisken === bek, durum(u2).degisken);
    const gunler = new Set();
    for (let g = 1; g <= 14; g++) gunler.add(["iskele", "guverte"][tohum(u, "2026-12-" + String(g).padStart(2, "0") + "|gun") % 2]);
    ok("günden güne değişebilir (14 günde iki değişken de çıkar)", gunler.size === 2, [...gunler]);
    const ak = await kur({ saat: 17, m: M3 });
    ok("akşam havuzu yalnız akşam dosyası olanlar", ["iskele", "bos"].includes(durum(ak).degisken) && /_aksam\.mp4$/.test(onDosya(ak)), onDosya(ak));
    const sf = await kur({ saat: 8, m: M3 });
    ok("şafakta dosya yoksa gündüze düşer, süzgeç yok", durum(sf).vakit === "safak" && /_gun\.mp4$/.test(onDosya(sf)) && durum(sf).gece === false, onDosya(sf));
    const gc = await kur({ saat: 21, m: M3 });
    ok("gece dosyası yoksa akşama düşer ve süzgeç iner", /_aksam\.mp4$/.test(onDosya(gc)) && durum(gc).gece === true, JSON.stringify(durum(gc)));

    tikla(u, "bStart"); await bekle();
    ok("başlatınca biniş, beklenen değişkenden", klip(u) === "binis" && durum(u).degisken === bek && onDosya(u).endsWith("binis_" + bek + "_gun.mp4"), onDosya(u));
    ok("biniş kuyruğu: kalkış, olta", JSON.stringify(durum(u).kuyruk) === '["kalkis","olta"]', JSON.stringify(durum(u).kuyruk));
    ok("liman ve biniş aynı sahnede: kısa geçiş", onVideo(u).style.transitionDuration === "450ms");
    await bitir(u);
    ok("biniş bitince kalkış", klip(u) === "kalkis" && JSON.stringify(durum(u).kuyruk) === '["olta"]', JSON.stringify(durum(u)));
    await bitir(u); await bitir(u);
    ok("sonra bekle", klip(u) === "bekle");
    u.ofs.v += 30 * 60000;
    u.w.finish(); await bekle();
    ok("bitirince dönüş, kuyrukta iniş", klip(u) === "donus" && JSON.stringify(durum(u).kuyruk) === '["inis"]', JSON.stringify(durum(u)));
    await bitir(u);
    ok("dönüş bitince iniş", klip(u) === "inis" && onDosya(u).endsWith("inis_gun.mp4"), onDosya(u));
    await bitir(u);
    ok("iniş bitince inis.sonra (güverte)", klip(u) === "liman" && durum(u).degisken === "guverte" && onDosya(u).endsWith("liman_guverte_gun.mp4"), JSON.stringify(durum(u)));

    /* değişkenin dosyası hiçbir vakitte yoksa ilk değişken */
    const M4 = JSON.parse(JSON.stringify(M3));
    M4.klipler.binis.degiskenler = { iskele: { gun: "binis_iskele_gun.mp4" } };
    M4.klipler.liman.degiskenler = { guverte: { gun: "liman_guverte_gun.mp4" } };
    const u4 = await kur({ saat: 12, m: M4 });
    tikla(u4, "bStart"); await bekle();
    ok("binişte değişken yoksa ilk değişken", onDosya(u4).endsWith("binis_iskele_gun.mp4"), onDosya(u4));
    /* manifestte biniş/iniş hiç yoksa: kalkış ve liman, bugünkü gibi */
    const u5 = await kur({ saat: 12 });
    tikla(u5, "bStart"); await bekle();
    ok("biniş yoksa doğrudan kalkış", klip(u5) === "kalkis", klip(u5));

    const az = await kur({ saat: 12, m: M3, azalt: true });
    tikla(az, "bStart"); await bekle();
    ok("hareketi azalt: biniş oynamaz, kuyruk boş, bekle afişi", az.gunluk.oynat.length === 0 && klip(az) === "bekle" && durum(az).kuyruk.length === 0, JSON.stringify(durum(az)));
    az.ofs.v += 30 * 60000;
    az.w.finish(); await bekle();
    ok("hareketi azalt: iniş de oynamaz, liman afişi", az.gunluk.oynat.length === 0 && klip(az) === "liman", JSON.stringify(durum(az)));
  }
  {
    const kok = path.join(__dirname, "../app/src/main/assets/sefer");
    const mf = JSON.parse(fs.readFileSync(path.join(kok, "klipler.json"), "utf8"));
    const dosyalar = [];
    const topla = o => { for (const [a, v] of Object.entries(o || {})) if (/^(safak|gun|aksam|gece)$/.test(a) && typeof v === "string") dosyalar.push(v); };
    for (const g of Object.values(mf.klipler)) { topla(g); for (const d of Object.values(g.degiskenler || {})) topla(d); }
    const eksik = dosyalar.filter(f => !fs.existsSync(path.join(kok, f)) || !fs.existsSync(path.join(kok, f.replace(/\.mp4$/, ".jpg"))));
    ok("manifestteki her klip ve afişi diskte (" + dosyalar.length + ")", dosyalar.length > 0 && eksik.length === 0, eksik);
    const sonralar = Object.values(mf.klipler).filter(g => g.sonra);
    ok("inis.sonra adları liman değişkeni", sonralar.every(g => Object.values(g.sonra).every(a => mf.klipler.liman.degiskenler ? a in mf.klipler.liman.degiskenler : true)));
  }

  console.log(`\n${pass} geçti, ${fail} kaldı`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
