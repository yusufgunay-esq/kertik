/* AV DEFTERİ TESTİ — 26 tür, yalnız Ege, eşikler, determinizm.
   Uygulama koduna dokunmadan: yalnız bellekte kovanın dış kapısına sabitler eklenir.
   Koşturmak için:  node test-av-defteri.js */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const HTML = path.join(__dirname, "../app/src/main/assets/index.html");
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ " + name, extra === undefined ? "" : extra); }
}

function sahteCtx() {
  const c = { canvas: null, globalAlpha: 1, globalCompositeOperation: "source-over", strokeStyle: "", fillStyle: "", lineWidth: 1, lineCap: "", lineJoin: "" };
  for (const k of ["beginPath", "moveTo", "lineTo", "stroke", "fill", "fillRect", "clearRect", "setTransform", "drawImage", "putImageData", "closePath", "arc", "ellipse", "save", "restore", "translate", "rotate", "scale", "setLineDash", "quadraticCurveTo", "bezierCurveTo", "arcTo", "clip", "rect", "roundRect", "fillText", "strokeText", "strokeRect", "resetTransform", "getLineDash"]) c[k] = () => {};
  c.measureText = t => ({ width: String(t).length * 6 });
  c.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const grad = { addColorStop() {} };
  c.createRadialGradient = () => grad; c.createLinearGradient = () => grad;
  return c;
}
function kur() {
  const hatalar = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => { const m = String((e && e.message) || e); if (!/^Not implemented/.test(m)) hatalar.push(m); });
  const kaynak = fs.readFileSync(HTML, "utf8").replace("window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi };",
    "window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi, seansBaliklari, nadirlikHavuzundanSec, BALIK_TURLERI, BALIK_BOY_ARALIK, ROTA_KATMAN_ESIK, EGE_ROTA };");
  const dom = new JSDOM(kaynak, {
    runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, url: "http://localhost/",
    beforeParse(w) {
      if (!w.structuredClone) w.structuredClone = o => JSON.parse(JSON.stringify(o));
      w.HTMLCanvasElement.prototype.getContext = function () { const c = sahteCtx(); c.canvas = this; return c; };
      w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
    }
  });
  return new Promise(res => setTimeout(() => { dom.window._hatalar = hatalar; res(dom.window); }, 400));
}

const DK = 60000;
function seans(id, basTs, dakika) {
  return { id, startedAt: basTs, endedAt: basTs + dakika * DK, dayKey: "", note: "", mode: "stopwatch", target: 0,
    events: [{ type: "start", at: basTs }, { type: "end", at: basTs + dakika * DK }],
    awayMs: 0, unconfirmedOk: false, edited: false, editedAt: basTs + dakika * DK };
}

(async () => {
  const w = await kur();
  const K = w.kertikKova;
  ok("sayfa hatasız açıldı", w._hatalar.length === 0, w._hatalar.slice(0, 2));
  if (!K || !K.BALIK_TURLERI) { console.log("  ✗ kertikKova kapısı yok"); process.exit(1); }
  const T = K.BALIK_TURLERI;
  const say = n => T.filter(b => b.nadirlik === n).length;

  console.log("\n1) Tür listesi");
  ok("26 tür", T.length === 26, T.length);
  ok("katman sayıları 8/7/6/5 (yaygın/nadir/destansı/efsanevi)",
    say("yaygin") === 8 && say("nadir") === 7 && say("destansi") === 6 && say("efsanevi") === 5,
    [say("yaygin"), say("nadir"), say("destansi"), say("efsanevi")].join("/"));
  ok("kodlar tekil", new Set(T.map(b => b.kod)).size === 26);
  ok("tatlı su türleri (sazan, koi) yok", !T.some(b => b.kod === "sazan" || b.kod === "koi") && !("sazan" in K.BALIK_BOY_ARALIK) && !("koi" in K.BALIK_BOY_ARALIK));
  ok("her tür için boy aralığı var ve min < max", T.every(b => { const a = K.BALIK_BOY_ARALIK[b.kod]; return Array.isArray(a) && a[0] < a[1]; }));
  ok("boy aralığında fazladan kod yok", Object.keys(K.BALIK_BOY_ARALIK).length === 26);
  const YENI = { istavrit: "Ege İstavriti", isparoz: "Çizgili İsparoz", kupez: "Küpeşte Küpez", mirmir: "Kumsal Mırmırı", sinarit: "Ege Sinariti",
    karagoz: "Kara Karagöz", lufer: "Boğaz Lüferi", orfoz: "Kayalık Orfozu", akya: "Açık Su Akyası", lahos: "Mercan Lahozu" };
  ok("yeni on türün adı Türkçe yazımla (ASCII ikamesi yok)", Object.keys(YENI).every(k => { const b = T.find(x => x.kod === k); return b && b.ad === YENI[k]; }));
  ok("her türün vakitleri, rengi ve çizim ölçeği geçerli", T.every(b => b.vakitler.length >= 2 && /^#[0-9A-Fa-f]{6}$/.test(b.renk) && /^#[0-9A-Fa-f]{6}$/.test(b.vurgu) && b.boy > 0.9 && b.boy < 1.3));
  ok("derin su yalnız destansı ve efsanevide", T.every(b => b.derinSu === (b.nadirlik === "destansi" || b.nadirlik === "efsanevi")));

  console.log("\n2) Rota ve eşikler");
  const E = K.ROTA_KATMAN_ESIK, R = K.EGE_ROTA;
  const sira = ["yaygin", "nadir", "destansi", "efsanevi"].map(k => E[k]);
  ok("katman eşikleri kesin artan", sira.every((v, i) => i === 0 || v > sira[i - 1]), sira.join(","));
  ok("rota durakları kesin artan", R.every((d, i) => i === 0 || d.esik > R[i - 1].esik));
  ok("rota eşikleri katman eşikleriyle tutarlı", [E.nadir, E.destansi, E.efsanevi].every(v => R.some(d => d.esik === v)));
  ok("boş defter 26 tür toplamı verir", K.avDefteriDerle([]).toplamTur === 26);

  console.log("\n3) Determinizm ve defter");
  const liste = [];
  for (let i = 0; i < 40; i++) liste.push(seans("t-" + i, new Date(2026, 2, 1 + i, 6 + (i % 5) * 3, 0).getTime(), 30 + (i * 7) % 60));
  w.eval("S.sessions = []");
  const a = JSON.stringify(K.avDefteriDerle(liste)), b = JSON.stringify(K.avDefteriDerle(liste.slice().reverse()));
  ok("aynı seans listesi aynı defteri verir (sıradan bağımsız)", a === b);
  const d = JSON.parse(a);
  ok("defterdeki her tür gerçek bir tür", Object.keys(d.defter).every(k => T.some(x => x.kod === k)));
  ok("açılan tür sayısı defter anahtarlarıyla eşit", d.acilanTur === Object.keys(d.defter).length && d.acilanTur > 0);
  ok("sayfa kapanışta hatasız", w._hatalar.length === 0, w._hatalar.slice(0, 2));

  console.log("\n4) Yenilik eğilimi (kopya koruması)");
  const pick = K.nadirlikHavuzundanSec;
  const KAT = ["yaygin", "nadir", "destansi", "efsanevi"], VK = ["safak", "sabah", "ogle", "gurup", "gece"];
  {
    let hepsi = true, n = 0;
    for (const kat of KAT) {
      const kodlar = T.filter(b => b.nadirlik === kat).map(b => b.kod);
      for (const eksik of kodlar) {
        const set = new Set(kodlar.filter(k => k !== eksik));
        for (let i = 0; i < 10; i++) { n++; if (pick(kat, VK[i % 5], (i * 0.1031 + 0.007) % 1, set).kod !== eksik) hepsi = false; }
      }
    }
    ok("(a) bir tür dışında hepsi defterdeyse seçici eksik olanı verir (" + n + " deneme)", hepsi);
  }
  const ESKI = ["sardalya","cipura","mercan","aybaligi","izmarit","sinarit","fener","kilic","uskumru","cipura","mercan","kilic","kefal","kirlangic","fener","vatoz","isparoz","sinarit","lufer","lahos"];
  {
    const yeni = [];
    for (let i = 0; i < 20; i++) yeni.push(pick(KAT[i % 4], VK[(i * 3) % 5], (i * 0.0487 + 0.013) % 1).kod);
    ok("(b) set verilmezse davranış değişiklikten önceki işlevle aynı (20 sabit zar)", JSON.stringify(yeni) === JSON.stringify(ESKI), yeni.join(","));
  }
  {
    const uzun = [];
    for (let i = 0; i < 60; i++) uzun.push(seans("u-" + i, new Date(2026, 3, 1 + (i >> 1), 7 + (i % 2) * 8, 0).getTime(), 40 + (i * 11) % 70));
    w.eval("S.sessions = []"); w.eval("S.sessions = []");
    const hedef = uzun[45];
    w.S_set = uzun; w.eval("S.sessions = window.S_set");
    const x1 = JSON.stringify(K.seansBaliklari(hedef).map(b => b.kod));
    w.eval("S.sessions = window.S_set.map(s => Object.assign({}, s))");
    const x2 = JSON.stringify(K.seansBaliklari(hedef).map(b => b.kod));
    ok("(c) aynı geçmişle seansBaliklari iki kez aynı sonucu verir", x1 === x2 && x1.length > 2, x1 + " / " + x2);
    w.eval("S.sessions = window.S_set");
    ok("sayım turu (hamSayim) ile gerçek av aynı adette", K.seansBaliklari(hedef, undefined, true).length === K.seansBaliklari(hedef).length);
    const tam = K.avDefteriDerle(uzun);
    ok("uzun geçmişte defter eğilimsiz yarıdan fazla tür açar (60 seans)", tam.acilanTur >= 18, tam.acilanTur);
    w.eval("S.sessions = []");
  }
  {
    const kat = "destansi", kodlar = T.filter(b => b.nadirlik === kat).map(b => b.kod);
    const tam = new Set(kodlar);
    let ayni = true;
    for (let i = 0; i < 20; i++) { const z = (i * 0.0733 + 0.02) % 1; if (pick(kat, VK[i % 5], z, tam).kod !== pick(kat, VK[i % 5], z).kod) ayni = false; }
    ok("(d) katman tamamlanınca eğilim kalkar (eski havuzla aynı)", ayni);
  }

  console.log("\n" + pass + " geçti, " + fail + " kaldı");
  process.exit(fail ? 1 : 0);
})();
