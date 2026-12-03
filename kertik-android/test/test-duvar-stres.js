/* DUVAR & KAYIT EKRANI AŞIRI YÜK VE STRES TESTİ
   
   Sınır Değerler:
   1. Pomodoro Taş Yükü: 1, 2, 4, 8, 12, 16, 20, 25, 30 taş tek günde
   2. Kronometre Süre Yükü: 5 dk, 25 dk, 60 dk, 120 dk, 240 dk, 360 dk, 600 dk (10 saat), 1440 dk (24 saat)
   3. Mola & Sayılmayan Süre Kombinasyonları
   4. 30 Günlük Tam Dolu Ay vs Tam Boş Ay vs Seyrek Ay
   5. Komşu Günlere Taşma Kontrolü (Bounding Box Integrity)
   6. Sayısal Değer Bütünlüğü (NaN, null, undefined, negatif koordinat yok)
*/

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const HTML = path.join(__dirname, "../app/src/main/assets/index.html");

let passed = 0, failed = 0;
function test(ad, fn) {
  try {
    fn();
    console.log("  ✓ " + ad);
    passed++;
  } catch (e) {
    console.log("  ✗ " + ad + " -> " + e.message);
    failed++;
  }
}

function sahteCtx() {
  const c = {
    canvas: null, globalAlpha: 1, globalCompositeOperation: "source-over",
    strokeStyle: "", fillStyle: "", lineWidth: 1, lineCap: "", lineJoin: ""
  };
  const yut = ["beginPath", "moveTo", "lineTo", "stroke", "fill", "fillRect", "strokeRect", "clearRect",
               "setTransform", "drawImage", "putImageData", "closePath", "arc", "save", "restore"];
  for (const k of yut) c[k] = () => {};
  c.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const grad = { addColorStop() {} };
  c.createRadialGradient = () => grad;
  c.createLinearGradient = () => grad;
  return c;
}

function kur(kayit) {
  const dom = new JSDOM(fs.readFileSync(HTML, "utf8"), {
    runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/",
    beforeParse(w) {
      if (!w.structuredClone) w.structuredClone = o => JSON.parse(JSON.stringify(o));
      w.HTMLCanvasElement.prototype.getContext = function () {
        const c = sahteCtx(); c.canvas = this; return c;
      };
      w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
      if (kayit) w.localStorage.setItem("kertik.v1", JSON.stringify(kayit));
    }
  });
  return new Promise(res => setTimeout(() => res(dom.window), 60));
}

async function runStressTests() {
  console.log("\n==========================================");
  console.log(" KERTİK DUVAR STRES TESTİ KOŞUMU ");
  console.log("==========================================\n");

  const w = await kur();
  const d = w.document;

  // 1. TAŞ STRES TESTLERİ
  console.log("1) Pomodoro Taş Sıkışma & Höyük Stres Testi");
  {
    const testStoneCounts = [1, 2, 4, 8, 12, 16, 20, 25, 30];
    testStoneCounts.forEach(count => {
      test(`Taş Adedi: ${count} adet (Aşırı Gün Sınırı)`, () => {
        const dkList = [];
        for (let i = 0; i < count; i++) dkList.push(25);
        const svg = d.createElementNS("http://www.w3.org/2000/svg", "svg");
        w.cizTas(svg, { id: "stress-stone-" + count, dkList }, { taban: 14, maxW: 180, top: 4 });
        
        const paths = svg.querySelectorAll("path");
        assert.ok(paths.length > 0, "Taş path'leri üretildi");
        
        const widthVal = parseFloat(svg.getAttribute("width"));
        const heightVal = parseFloat(svg.getAttribute("height"));
        assert.ok(!isNaN(widthVal) && widthVal > 0, "Genişlik geçerli bir pozitif sayı");
        assert.ok(!isNaN(heightVal) && heightVal > 0, "Yükseklik geçerli bir pozitif sayı");
        assert.ok(widthVal <= 240, `Genişlik tavanı aşılmadı (${widthVal}px <= 240px)`);
        
        const svgHtml = svg.innerHTML;
        assert.ok(!svgHtml.includes("NaN"), "SVG içinde NaN koordinat yok");
        assert.ok(!svgHtml.includes("undefined"), "SVG içinde undefined yok");
      });
    });
  }

  // 2. KRONOMETRE SÜRE & ÇOKLU SÜTUN STRES TESTLERİ
  console.log("\n2) Kronometre Aşırı Süre (10 Saat - 24 Saat) Stres Testi");
  {
    const testMinutes = [5, 25, 60, 120, 240, 360, 600, 1440];
    testMinutes.forEach(mins => {
      test(`Kronometre Süresi: ${mins} dk (${(mins/60).toFixed(1)} saat)`, () => {
        const molalar = [];
        if (mins >= 120) molalar.push([50, 65]);
        if (mins >= 300) molalar.push([200, 230]);
        if (mins >= 600) molalar.push([450, 490]);
        
        const v = { id: "stress-kron-" + mins, dk: mins, molalar, sayilmayan: mins > 180 ? 30 : 0 };
        const svg = d.createElementNS("http://www.w3.org/2000/svg", "svg");
        w.cizCubuk(svg, v, { rp: 2.2, sw: 16, gap: 8, top: 4 });
        
        const kalaslar = svg.querySelectorAll("[data-kalas]");
        const expectedCols = Math.max(1, Math.ceil(mins / 60));
        assert.strictEqual(kalaslar.length, expectedCols, `Kalas sütun sayısı doğru (${expectedCols})`);
        
        const centikler = svg.querySelectorAll("[data-centik]");
        assert.ok(centikler.length > 0, "V-kesit çentikler üretildi");
        
        const widthVal = parseFloat(svg.getAttribute("width"));
        const heightVal = parseFloat(svg.getAttribute("height"));
        assert.ok(!isNaN(widthVal) && widthVal > 0, "Genişlik geçerli");
        assert.ok(!isNaN(heightVal) && heightVal > 0, "Yükseklik geçerli");
        
        const svgHtml = svg.innerHTML;
        assert.ok(!svgHtml.includes("NaN"), "Çubuk SVG'sinde NaN koordinat yok");
      });
    });
  }

  // 3. 30 GÜNLÜK TAM DOLU AY STRES TESTİ
  console.log("\n3) 30 Günlük Tam Dolu / Aşırı Yoğun Ay Stres Testi");
  {
    const sessions = [];
    const now = Date.now();
    const DAY_MS = 86400000;
    
    for (let i = 0; i < 30; i++) {
      const dayTime = now - i * DAY_MS;
      const k = w.dayKey(dayTime);
      
      // Kronometre seansı
      sessions.push({
        id: "se-kron-" + i,
        dayKey: k,
        startedAt: dayTime - 120 * 60000,
        endedAt: dayTime,
        mode: "stopwatch",
        events: [{ type: "start", at: dayTime - 120 * 60000 }, { type: "end", at: dayTime }]
      });
      
      // Pomodoro seansı (aynı gün 4 pomodoro)
      for (let p = 0; p < 4; p++) {
        sessions.push({
          id: `se-pomo-${i}-${p}`,
          dayKey: k,
          startedAt: dayTime - (200 + p * 30) * 60000,
          endedAt: dayTime - (175 + p * 30) * 60000,
          mode: "pomodoro",
          target: 25,
          events: [
            { type: "start", at: dayTime - (200 + p * 30) * 60000 },
            { type: "end", at: dayTime - (175 + p * 30) * 60000 }
          ]
        });
      }
    }
    
    const wFull = await kur({
      sessions, tasks: [], tombstones: [], active: null,
      settings: { mode: "stopwatch", theme: "light" }, sync: { connected: false }
    });
    const dFull = wFull.document;
    wFull.setTab("log");
    
    test("30 günün tamamında çift seans: tek ay denizi, 30 gün denizde", () => {
      const box = dFull.getElementById("wallBox");
      assert.ok(box, "wallBox DOM elementi mevcut");
      assert.strictEqual(box.querySelectorAll(".gelgit").length, 1, "tek deniz (iki ayrı duvar yok)");
      assert.strictEqual(box.querySelectorAll(".wall, .day").length, 0, "eski duvar kalıntısı yok");
      const svg = box.querySelector(".gelgit svg");
      assert.strictEqual(svg.getAttribute("viewBox"), "0 0 340 128");
      const yollar = [...svg.querySelectorAll(".gg-su, .gg-ana, .gg-ic")];
      assert.strictEqual(yollar.length, 4, "su + ana + iki iç çizgi");
      for (const p of yollar) {
        const dd = p.getAttribute("d");
        assert.ok(dd && dd.length > 20, "yol dolu");
        assert.ok(!/NaN|Infinity|undefined/.test(dd), "yolda geçersiz sayı yok");
      }
      assert.ok(!/NaN|Infinity|undefined/.test(svg.innerHTML), "svg içinde geçersiz sayı yok");
      assert.strictEqual(svg.querySelectorAll(".gg-etiket text").length, 5, "5 etiket");
      assert.strictEqual(svg.querySelectorAll("g.gg-kayik-dis > g.gg-kayik .gg-yelken").length, 1, "bugünün kayığı var");
      const toplam = sessions.reduce((a, se) => a + wFull.stats(se).confirmed, 0);
      assert.ok(toplam > 0, "kayıt süresi sıfır değil");
      const beklenen = wFull.soz("gelgit_ozet", { a: wFull.human(toplam), n: 30 });
      const norm = t => t.replace(/\s+/g, " ").trim();
      assert.strictEqual(norm(box.querySelector(".gelgit-not").textContent), norm(beklenen), "özet 30 gün ve toplam süre");
    });

    test("aşırı yoğun ay: dalga sonlu ve viewBox içinde", () => {
      const ana = dFull.querySelector("#wallBox .gg-ana").getAttribute("d");
      const ys = [...ana.matchAll(/[ML][-\d.]+,([-\d.]+)/g)].map(m => parseFloat(m[1]));
      assert.ok(ys.length > 100, "yeterli nokta");
      assert.ok(ys.every(y => isFinite(y)), "tüm y değerleri sonlu sayı");
      /* yoğun ayda komşu kabarmalar toplanır; uygulama zarfı tavana indirir, deniz viewBox'tan taşmaz */
      assert.ok(Math.min(...ys) >= 0, "dalga viewBox'ın üstüne taşmıyor (en yüksek y " + Math.min(...ys).toFixed(1) + ")");
    });

    test("denizin altında kimlik düğmesi var, resim içermiyor", () => {
      const k = dFull.querySelector("#wallBox button.deniz-kimlik");
      assert.ok(k, "kimlik düğmesi");
      assert.ok(k.querySelector(".deniz-kimlik-ad").textContent.length > 0, "unvan dolu");
      assert.ok(!k.querySelector("img"), "img yok");
    });
  }

  // 4. BOŞ / SEYREK AY STRES TESTİ
  console.log("\n4) Tam Boş & Aşırı Seyrek Ay Stres Testi");
  {
    const now = Date.now();
    const dObj = new Date(now);
    const k = w.dayKey(now);
    
    const sparseSeans = {
      id: "solo-session",
      dayKey: k,
      startedAt: now - 30 * 60000,
      endedAt: now,
      mode: "stopwatch",
      events: [{ type: "start", at: now - 30 * 60000 }, { type: "end", at: now }]
    };
    const wSparse = await kur({
      sessions: [sparseSeans],
      tasks: [], tombstones: [], active: null,
      settings: { mode: "stopwatch", theme: "light" }, sync: { connected: false }
    });
    const dSparse = wSparse.document;
    wSparse.setTab("log");
    
    test("30 günde sadece tek 1 seans olan ay (kopma veya bozulma yok)", () => {
      const box = dSparse.getElementById("wallBox");
      assert.strictEqual(box.querySelectorAll(".gelgit").length, 1, "tek deniz çizildi");
      const svg = box.querySelector(".gelgit svg");
      for (const p of svg.querySelectorAll(".gg-su, .gg-ana, .gg-ic")) {
        assert.ok(!/NaN|Infinity|undefined/.test(p.getAttribute("d")), "yolda geçersiz sayı yok");
      }
      const norm = t => t.replace(/\s+/g, " ").trim();
      const st = sparseSeans;
      const beklenen = wSparse.soz("gelgit_ozet", { a: wSparse.human(wSparse.stats(st).confirmed), n: 1 });
      assert.strictEqual(norm(box.querySelector(".gelgit-not").textContent), norm(beklenen), "özet: 1 gün denizde");
      assert.strictEqual(svg.querySelectorAll(".gg-etiket text").length, 5, "etiketler korundu");
    });
  }

  // 5. YALNIZ POMODORO VE UÇ SÜRE
  console.log("\n5) Yalnız Pomodoro ve 24 Saatlik Gün");
  {
    const t = Date.now();
    const k = w.dayKey(t);
    const pomo = [0, 1, 2].map(p => ({
      id: "yp" + p, dayKey: k, mode: "pomodoro", target: 25,
      startedAt: t - (200 + p * 30) * 60000, endedAt: t - (175 + p * 30) * 60000,
      events: [{ type: "start", at: t - (200 + p * 30) * 60000 }, { type: "end", at: t - (175 + p * 30) * 60000 }]
    }));
    const wP = await kur({ sessions: pomo, tasks: [], tombstones: [], active: null,
      settings: { mode: "pomodoro", theme: "light" }, sync: { connected: false } });
    wP.setTab("log");
    test("yalnız pomodoro verisi aynı denizde çizilir, 1 gün", () => {
      const box = wP.document.getElementById("wallBox");
      assert.strictEqual(box.querySelectorAll(".gelgit svg").length, 1);
      const norm = x => x.replace(/\s+/g, " ").trim();
      const top = pomo.reduce((a, se) => a + wP.stats(se).confirmed, 0);
      assert.ok(top > 0, "pomodoro süresi sayıldı");
      assert.strictEqual(norm(box.querySelector(".gelgit-not").textContent),
        norm(wP.soz("gelgit_ozet", { a: wP.human(top), n: 1 })));
    });

    const gun = 86400000;
    const dev = { id: "dev", dayKey: k, mode: "stopwatch", startedAt: t - gun, endedAt: t,
      events: [{ type: "start", at: t - gun }, { type: "end", at: t }] };
    const wD = await kur({ sessions: [dev], tasks: [], tombstones: [], active: null,
      settings: { mode: "stopwatch", theme: "light" }, sync: { connected: false } });
    wD.setTab("log");
    test("24 saatlik tek gün: dalga sınırlı, geçersiz sayı yok", () => {
      const ana = wD.document.querySelector("#wallBox .gg-ana").getAttribute("d");
      assert.ok(!/NaN|Infinity|undefined/.test(ana));
      const ys = [...ana.matchAll(/[ML][-\d.]+,([-\d.]+)/g)].map(m => parseFloat(m[1]));
      assert.ok(ys.every(y => isFinite(y) && y >= 0 && y <= 128), "y 0..128");
    });
  }

  console.log("\n==========================================");
  console.log(` STRES TESTİ SONUCU: ${passed} GEÇTİ, ${failed} KALDI `);
  console.log("==========================================\n");

  process.exit(failed > 0 ? 1 : 0);
}

runStressTests();
