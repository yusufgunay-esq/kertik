/* DÜRÜST MATEMATİK VE VAKİT SESİ TESTİ
   - göreli mola eşikleri (molaEsikleri, molaKademeleri)
   - Pomodoro erken çıkış: 15 dk üstü kıyı balığı, altı boş
   - ağırlıklı yenilik: >= 2 eksikte tekrar mümkün, 1 eksikte kesin eksik
   - rota varış notu (yeniRotaDuragi, Kovaya bak)
   - haftalık özet: bugün toplamda, bölende değil
   - EGE_SES vakit tınısı (süzgeç kesimi ve ana kazanç çarpanı)
   Koşturmak için:  node test-durust-matematik.js */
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
    "window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi, seansBaliklari, nadirlikHavuzundanSec, BALIK_TURLERI, EGE_ROTA };");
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
function seans(id, basTs, dakika, ek) {
  return Object.assign({ id, startedAt: basTs, endedAt: basTs + dakika * DK, dayKey: "2026-11-01", note: "", mode: "stopwatch", target: 0,
    events: [{ type: "start", at: basTs }, { type: "end", at: basTs + dakika * DK }],
    awayMs: 0, unconfirmedOk: false, edited: false, editedAt: basTs + dakika * DK }, ek || {});
}
/* hedef dakikalık Pomodoro; calisDk sonra erken çıkılmış */
function pomo(id, basTs, hedef, calisDk) { return seans(id, basTs, calisDk, { mode: "pomodoro", target: hedef }); }
/* tek molalı seans: calisDk çalış, molaDk mola, sonra bitir */
function molali(id, basTs, mode, hedef, calisDk, molaDk) {
  const mb = basTs + calisDk * DK, me = mb + molaDk * DK, son = me + 5 * DK;
  return { id, startedAt: basTs, endedAt: son, dayKey: "2026-11-01", note: "", mode, target: hedef,
    events: [{ type: "start", at: basTs }, { type: "break_start", at: mb }, { type: "break_end", at: me }, { type: "end", at: son }],
    awayMs: 0, unconfirmedOk: false, edited: false, editedAt: son };
}

(async () => {
  const w = await kur();
  const K = w.kertikKova;
  ok("sayfa hatasız açıldı", w._hatalar.length === 0, w._hatalar.slice(0, 2));
  if (!K || !K.seansBaliklari || !K.yeniRotaDuragi) { console.log("  ✗ kertikKova kapısı eksik"); process.exit(1); }
  const T0 = new Date(2026, 10, 2, 10, 0).getTime();
  const J = o => JSON.stringify(o);

  console.log("\n1) Göreli mola eşikleri");
  {
    const e = hedef => w.eval(`molaEsikleri(${J(pomo("e", T0, hedef, hedef))})`);
    const es = h => { const x = e(h); return [x.esinti, x.firtina, x.silme].join("/"); };
    ok("25 dk Pomodoro: 7/15/25", es(25) === "7/15/25", es(25));
    ok("50 dk Pomodoro: 12/20/30", es(50) === "12/20/30", es(50));
    ok("90 dk Pomodoro: 20/28/38", es(90) === "20/28/38", es(90));
    const k = w.eval(`molaKademeleri(${J(molali("m15", T0, "pomodoro", 90, 60, 15))})`);
    ok("90 dk seansta 15 dk mola rüzgâr çıkarmaz (kademe 0)", k.length === 0, J(k));
    const k2 = w.eval(`molaKademeleri(${J(molali("m28", T0, "pomodoro", 90, 60, 28))})`);
    ok("90 dk seansta 28 dk mola fırtına (kademe 2)", k2.length === 1 && k2[0].kademe === 2, J(k2));
    const k3 = w.eval(`molaKademeleri(${J(molali("m38", T0, "pomodoro", 90, 60, 38))})`);
    ok("90 dk seansta 38 dk mola silme (kademe 3)", k3.length === 1 && k3[0].kademe === 3, J(k3));
  }

  console.log("\n2) Pomodoro erken çıkış");
  {
    const a = K.seansBaliklari(pomo("p14", T0, 50, 14));
    ok("50 dk Pomodoro 14 dk'da bırakılırsa balık yok", a.length === 0, a.length);
    const b = K.seansBaliklari(pomo("p42", T0, 50, 42));
    ok("42 dk'da en az bir balık", b.length >= 1, b.length);
    ok("hepsi yaygın katmandan", b.every(x => x.nadirlik === "yaygin"), b.map(x => x.kod).join(","));
    ok("hiçbiri akış avı değil", b.every(x => x.akisAv === false));
    ok("Saat Pullu Çipura ve Fener Kâtibi çıkmaz", !b.some(x => x.kod === "saat_cipura" || x.kod === "fener_katibi"));
    ok("yakalanma dakikaları sıralı ve süre içinde", b.every((x, i) => x.yakalanmaDk <= 42 && (i === 0 || x.yakalanmaDk > b[i - 1].yakalanmaDk)));
    const ham = K.seansBaliklari(pomo("p42", T0, 50, 42), undefined, true);
    ok("hamSayim aynı sayıyı verir", ham.length === b.length, ham.length + " / " + b.length);
    const c = K.seansBaliklari(pomo("p42", T0, 50, 42));
    ok("aynı seans aynı sonucu verir (deterministik)", J(c.map(x => x.kod)) === J(b.map(x => x.kod)));
    const d = K.seansBaliklari(pomo("p50", T0, 50, 50));
    ok("tamamlanan vaat yine garantili balık verir", d.length >= 1 && d[0].yakalanmaDk === 50);
    const f = K.seansBaliklari(pomo("p20", T0, 25, 20));
    ok("25 dk hedefte 20 dk: kıyı balığı var, hedef anında değil", f.length >= 1 && f.every(x => x.yakalanmaDk < 25 && x.akisAv === false), f.length);
  }

  console.log("\n3) Ağırlıklı yenilik");
  {
    const T = K.BALIK_TURLERI.filter(b => b.nadirlik === "yaygin");
    const vk = "gece";
    ok("yaygın türlerin hiçbiri gece vaktine bağlı değil (sınama düzeneği)", T.every(b => !b.vakitler.includes(vk)));
    const eksik2 = T.slice(0, 2).map(b => b.kod), tutulan = new Set(T.slice(2).map(b => b.kod));
    const say = {};
    for (let i = 0; i < 200; i++) {
      const t = K.nadirlikHavuzundanSec("yaygin", vk, (i + 0.5) / 200, tutulan);
      say[t.kod] = (say[t.kod] || 0) + 1;
    }
    const eksikAdet = eksik2.reduce((n, k) => n + (say[k] || 0), 0);
    const tekrarAdet = 200 - eksikAdet;
    ok("iki eksik varken tutulmuş türler de gelebilir", tekrarAdet > 0, tekrarAdet);
    const eksikOran = eksikAdet / eksik2.length, tekrarOran = tekrarAdet / tutulan.size;
    ok("eksik tür tutulmuşa göre 2 kattan fazla tercih edilir", eksikOran > 2 * tekrarOran, eksikOran.toFixed(1) + " vs " + tekrarOran.toFixed(1));
    const bir = new Set(T.slice(1).map(b => b.kod));
    let hep = true;
    for (let i = 0; i < 200; i++) if (K.nadirlikHavuzundanSec("yaygin", vk, (i + 0.5) / 200, bir).kod !== T[0].kod) hep = false;
    ok("tek eksik kalınca %100 o tür gelir", hep);
    const hepsi = new Set(T.map(b => b.kod));
    ok("eksik yokken yine katmandan seçer", K.nadirlikHavuzundanSec("yaygin", vk, 0.5, hepsi).nadirlik === "yaygin");
  }

  console.log("\n4) Rota varış notu");
  {
    const gun = 864e5;
    const liste = [];
    for (let i = 0; i < 40; i++) liste.push(seans("r" + i, T0 + i * gun, 60, { dayKey: "g" + i }));
    w.eval(`S.sessions = ${J(liste)}`);
    let kum = 0, foca = -1, boz = -1, uyum = true;
    const durak = [];
    liste.forEach((s, i) => {
      const adet = K.seansBaliklari(w.eval(`S.sessions[${i}]`)).length;
      const d = K.yeniRotaDuragi(w.eval(`S.sessions[${i}]`));
      const bek = [6, 18, 24, 70, 110].filter(e => kum < e && kum + adet >= e).pop();
      if ((d ? d.esik : undefined) !== bek) uyum = false;
      if (d && d.esik === 6) foca = i;
      if (d && d.esik === 18) boz = i;
      durak.push(d ? d.esik : 0);
      kum += adet;
    });
    ok("her seansta varış, eşiği geçen seansla örtüşür", uyum, durak.join(","));
    ok("6. balıkta Foça Kayalıkları yakalanır", foca >= 0);
    ok("18. balıkta Bozcaada Açıkları yakalanır", boz > foca);
    const hf = K.kovayaBakHtml(w.eval(`S.sessions[${foca}]`));
    ok("Kovaya bak, Foça'yı sessiz tek satır olarak yazar",
      hf.includes(`<div class="kova-durak">tekne Foça Kayalıkları'na vardı.</div>`), hf.slice(0, 160));
    ok("satır Kovaya bak düğmesinin üstünde", hf.indexOf("kova-durak") < hf.indexOf("kova-ac"));
    const bos = liste.findIndex((s, i) => !K.yeniRotaDuragi(w.eval(`S.sessions[${i}]`)) && i > foca);
    ok("eşik geçmeyen seansta satır yok", !K.kovayaBakHtml(w.eval(`S.sessions[${bos}]`)).includes("kova-durak"));
    ok("EGE_ROTA varış metinleri doğru (Urla yok)",
      K.EGE_ROTA[0].varis === null && K.EGE_ROTA[5].varis === "tekne Ege Derin Suları'na vardı." && K.EGE_ROTA[4].varis === "tekne Datça Burnu'na vardı.");
    w.eval("S.sessions = []");
  }

  console.log("\n5) Haftalık dürüst özet");
  {
    const REF = new Date(2026, 11, 4, 18, 0).getTime(), gun = 864e5;
    const ozet = (done, bugun) => w.eval(`haftalikDurustOzet(${J(done)}, ${REF}, ${J(bugun)})`);
    const gecmis = [1, 2, 3].map(n => seans("h" + n, REF - n * gun, 120, { dayKey: "2026-12-0" + (4 - n) }));
    const bugun = seans("hb", REF - 30 * DK, 20, { dayKey: "2026-12-04" });
    const o = ozet(gecmis.concat(bugun), "2026-12-04");
    ok("3 geçmiş gün (120 dk) + bugün 20 dk: toplam 380 dk", o.toplam === 380 * DK, o.toplam / DK);
    ok("günlük ortalama bölende bugünü saymaz: 120 dk", o.ort === 120 * DK, o.ort / DK);
    const t = ozet([seans("hb", REF - 30 * DK, 30, { dayKey: "2026-12-04" })], "2026-12-04");
    ok("yalnız bugün 30 dk: toplam 30 dk, ortalama 30 dk", t.toplam === 30 * DK && t.ort === 30 * DK, J(t));
    ok("boş liste sıfır verir", ozet([], "2026-12-04").ort === 0);
    const eski = ozet([seans("eski", REF - 9 * gun, 60, { dayKey: "2026-11-25" })], "2026-12-04");
    ok("7 günden eski seans girmez", eski.toplam === 0 && eski.aktifGun === 0);
  }

  console.log("\n6) EGE_SES vakit tınısı");
  {
    const kayit = { filtre: [], gain: [] };
    w.AudioContext = class {
      constructor() { this.currentTime = 0; this.state = "running"; this.sampleRate = 48000; this.destination = {}; }
      createBuffer(ch, n) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { getChannelData: i => d[i] }; }
      createBufferSource() { return { buffer: null, loop: false, connect() {}, disconnect() {}, start() {}, stop() {} }; }
      createBiquadFilter() {
        const p = { son: null, value: 0.0001, cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime(v) { p.son = v; } };
        kayit.filtre.push(p);
        return { type: "", frequency: p, Q: { value: 0 }, connect() {}, disconnect() {} };
      }
      createGain() {
        const p = { son: null, value: 0.0001, cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime(v) { p.son = v; } };
        kayit.gain.push(p);
        return { gain: p, connect() {}, disconnect() {} };
      }
      createOscillator() { return { frequency: { value: 0 }, connect() {}, disconnect() {}, start() {}, stop() {} }; }
      resume() { return Promise.resolve(); }
    };
    const f0 = kayit.filtre.length, g0 = kayit.gain.length;
    w.eval("EGE_SES.baslat()");
    const f = kayit.filtre.slice(f0), master = kayit.gain[g0];
    ok("baslat() üç süzgeç kurar", f.length === 3, f.length);
    const hz = () => f.map(p => p.son).join("/");
    const T = (y, a, g, s, d) => new Date(y, a, g, s, d).getTime();
    w.eval(`EGE_SES.vakitUygula(0.1, ${T(2026, 11, 4, 12, 0)})`);
    ok("4 Aralık 12:00 gün: 370/690/170 Hz", hz() === "370/690/170", hz());
    ok("gün: ana kazanç çarpanı 1,00 (0,72)", Math.abs(master.son - 0.72) < 1e-9, master.son);
    w.eval(`EGE_SES.vakitUygula(0.1, ${T(2026, 11, 4, 17, 0)})`);
    ok("4 Aralık 17:00 akşam: 290/540/150 Hz", hz() === "290/540/150", hz());
    ok("akşam çarpanı 0,90", Math.abs(master.son - 0.72 * 0.9) < 1e-9, master.son);
    w.eval(`EGE_SES.vakitUygula(0.1, ${T(2026, 11, 4, 19, 0)})`);
    ok("4 Aralık 19:00 gece: 220/420/135 Hz", hz() === "220/420/135", hz());
    ok("gece çarpanı 0,78", Math.abs(master.son - 0.72 * 0.78) < 1e-9, master.son);
    w.eval(`EGE_SES.vakitUygula(0.1, ${T(2026, 11, 4, 8, 0)})`);
    ok("4 Aralık 08:00 şafak: 320/640/155 Hz", hz() === "320/640/155", hz());
    ok("durum.vakit uygulanan vakti tutar", w.eval("EGE_SES.durum.vakit") === "safak");
    const kod = (a, g, s, d) => w.eval(`EGE_SES.vakitKodu(${T(2026, a, g, s, d)})`);
    ok("yaz mevsimi: 1 Temmuz 19:00 hâlâ gün (batış 20:36)", kod(6, 1, 19, 0) === "gun", kod(6, 1, 19, 0));
    ok("yaz mevsimi: 1 Temmuz 20:00 akşam", kod(6, 1, 20, 0) === "aksam", kod(6, 1, 20, 0));
    ok("yaz mevsimi: 1 Temmuz 03:00 gece", kod(6, 1, 3, 0) === "gece");
    w.eval("EGE_SES.durdur()");
  }

  console.log("\nSonuç: " + pass + " geçti, " + fail + " kaldı.");
  process.exit(fail === 0 ? 0 : 1);
})();
