/* TÜL KAYITTA: kayıt sayfasındaki her seans satırı kendi ebru şeridini taşır.
   Tarayıcıda koşar (gerçek canvas). node test-tul-kayit.js */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const URL = 'file://' + path.join(__dirname, '../app/src/main/assets/index.html');
const KAYNAK = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/index.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? (pass++, console.log("  ✓ " + n)) : (fail++, console.log("  ✗ " + n, x ?? "")); };

/* Tarayıcıda: n seanslık geçmiş kurar ve kayıt sayfasını çizer. */
const KUR = `(n) => {
  const DK = 60000, g = 864e5, t0 = Date.now() - 2 * g;
  S.sessions = [];
  for (let i = 0; i < n; i++) {
    const bas = t0 - Math.floor(i / 3) * g + (i % 3) * 3 * 3600e3, dk = i === 1 ? 3 : 25 + (i % 5) * 12;
    const ev = [{ type: "start", at: bas }];
    if (dk > 30) ev.push({ type: "break_start", at: bas + 20 * DK }, { type: "break_end", at: bas + 26 * DK });
    ev.push({ type: "end", at: bas + dk * DK });
    S.sessions.push({ id: "t" + i, startedAt: bas, endedAt: bas + dk * DK, dayKey: dayKey(bas), note: "", mode: "stopwatch", target: 0,
      taskId: null, isler: [{ taskId: null, at: bas }], events: ev, awayMs: 0, unconfirmedOk: false, edited: false, editedAt: bas + dk * DK });
  }
  save(); setTab("log"); renderLog();
}`;

(async () => {
  const b = await chromium.launch(process.env.KERTIK_KROM ? { executablePath: process.env.KERTIK_KROM } : {});
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const hatalar = [];
  pg.on('pageerror', e => hatalar.push(e.message));
  await pg.goto(URL);
  await pg.waitForTimeout(500);

  console.log("\n1) Şerit var / yok");
  await pg.evaluate("(" + KUR + ")(6)");
  await pg.evaluate(() => document.querySelector('.card[data-s="t0"]').scrollIntoView());
  /* ilk (soğuk) çizim yüklü makinede 1,5 sn'yi aşabiliyor: sabit bekleme yerine şeridin gelmesini bekle */
  await pg.waitForFunction(() => !!document.querySelector('.card[data-s="t0"] .tul-serit canvas'), null, { timeout: 10000 }).catch(() => {});
  await pg.waitForTimeout(300);
  const ilkCocuk = id => `(() => { const r = document.querySelector('.card[data-s="${id}"] .row'); const e = r && r.firstElementChild; return e ? e.className : ""; })()`;
  ok("10 dk üstü seansta şerit kutusu var", await pg.evaluate(() => !!document.querySelector('.card[data-s="t0"] .tul-serit')));
  ok("şerit satırın ilk çocuğu", /(^|\s)tul-serit(\s|$)/.test(await pg.evaluate(ilkCocuk("t0"))), await pg.evaluate(ilkCocuk("t0")));
  ok("şerit gerçekten çizildi (canvas)", await pg.evaluate(() => !!document.querySelector('.card[data-s="t0"] .tul-serit canvas')));
  ok("10 dk altı seansta boş kutu (.tul-bos), canvas yok", await pg.evaluate(() => {
    const k = document.querySelector('.card[data-s="t1"] .tul-serit');
    return !!k && k.classList.contains("tul-bos") && !k.querySelector("canvas");
  }));
  ok("boş kutu da satırın ilk çocuğu (hiza korunur)", /tul-bos/.test(await pg.evaluate(ilkCocuk("t1"))));
  ok("şerit 76 px kare", await pg.evaluate(() => { const r = document.querySelector('.card[data-s="t0"] .tul-serit').getBoundingClientRect(); return Math.round(r.width) === 76 && Math.round(r.height) === 76; }));
  ok("boş kutu da 76 px", await pg.evaluate(() => { const r = document.querySelector('.card[data-s="t1"] .tul-serit').getBoundingClientRect(); return Math.round(r.width) === 76 && Math.round(r.height) === 76; }));
  ok("şerit canvas'ı kutuyu doldurur (76 px)", await pg.evaluate(() => { const r = document.querySelector('.card[data-s="t0"] .tul-serit canvas').getBoundingClientRect(); return Math.round(r.width) === 76 && Math.round(r.height) === 76; }));
  ok("eski 120 px geniş şerit kalmadı (kartın üstünde şerit yok)", await pg.evaluate(() => !document.querySelector('.card > .tul-serit, #logBody > .tul-serit')));

  console.log("\n1b) 10 dakika eşiği");
  await pg.evaluate(() => {
    const DK = 60000, bas = Date.now() - 3 * 864e5;
    const mk = (id, dk, kayma) => { const b0 = bas + kayma; return { id, startedAt: b0, endedAt: b0 + dk * DK, dayKey: dayKey(b0), note: "", mode: "stopwatch", target: 0, taskId: null,
      isler: [{ taskId: null, at: b0 }], events: [{ type: "start", at: b0 }, { type: "end", at: b0 + dk * DK }], awayMs: 0, unconfirmedOk: false, edited: false, editedAt: b0 + dk * DK }; };
    S.sessions = [mk("e9", 9, 0), mk("e10", 10, 3600e3), mk("e11", 11, 7200e3)];
    save(); setTab("log"); renderLog();
    document.querySelector('.card[data-s="e10"]').scrollIntoView();
  });
  await pg.waitForFunction(() => !!document.querySelector('.card[data-s="e10"] .tul-serit canvas'), null, { timeout: 10000 }).catch(() => {});
  ok("9 dk: boş kutu", await pg.evaluate(() => document.querySelector('.card[data-s="e9"] .tul-serit').classList.contains("tul-bos")));
  ok("10 dk: canvas çizildi", await pg.evaluate(() => !!document.querySelector('.card[data-s="e10"] .tul-serit canvas') && !document.querySelector('.card[data-s="e10"] .tul-serit').classList.contains("tul-bos")));
  ok("11 dk: şerit var, boş değil", await pg.evaluate(() => !document.querySelector('.card[data-s="e11"] .tul-serit').classList.contains("tul-bos")));
  /* sonraki bölümler 6 seanslık kuruluma dönsün */
  await pg.evaluate("(" + KUR + ")(6)");
  await pg.evaluate(() => document.querySelector('.card[data-s="t0"]').scrollIntoView());
  await pg.waitForFunction(() => !!document.querySelector('.card[data-s="t0"] .tul-serit canvas'), null, { timeout: 10000 }).catch(() => {});
  await pg.waitForTimeout(300);

  console.log("\n2) Belirlilik ve önbellek");
  const h1 = await pg.evaluate(() => {
    const s = S.sessions.find(x => x.id === "t0");
    const a = seansResmi(s, 335, 120, 1, false).toDataURL(), c = seansResmi(s, 335, 120, 1, false).toDataURL();
    return a === c && a.length > 2000;
  });
  ok("aynı seans iki kez çizilince piksel özdeş", h1);
  await pg.evaluate(() => { window.__cizim = 0; const o = window.seansResmi; window.seansResmi = function () { window.__cizim++; return o.apply(this, arguments); }; });
  await pg.evaluate("renderLog()");
  await pg.evaluate(() => document.querySelector('.card[data-s="t0"]').scrollIntoView());
  await pg.waitForTimeout(1200);
  ok("yeniden çizimde önbellek kullanıldı (çizim sayısı 0)", (await pg.evaluate(() => window.__cizim)) === 0, await pg.evaluate(() => window.__cizim));
  ok("önbellekten gelen şerit yine ekranda", await pg.evaluate(() => !!document.querySelector('.card[data-s="t0"] .tul-serit canvas')));
  await pg.evaluate(() => { const s = S.sessions.find(x => x.id === "t0"); s.edited = true; s.endedAt += 7 * 60000; renderLog(); document.querySelector('.card[data-s="t0"]').scrollIntoView(); });
  await pg.waitForTimeout(1200);
  ok("düzeltilen seans yeniden çizilir", (await pg.evaluate(() => window.__cizim)) >= 1, await pg.evaluate(() => window.__cizim));

  console.log("\n3) Dokunma");
  await pg.evaluate(() => document.querySelector('.card[data-s="t2"] .tul-serit').click());
  ok("şeride dokununca seans ayrıntısı açılır", await pg.evaluate(() => document.querySelector('.card[data-s="t2"]').classList.contains("open")));
  await pg.evaluate(() => document.querySelector('.card[data-s="t2"] .tul-serit').click());
  ok("şeride ikinci dokunuş kartı kapatır", await pg.evaluate(() => !document.querySelector('.card[data-s="t2"]').classList.contains("open")));
  await pg.evaluate(() => document.querySelector('.card[data-s="t1"] .tul-serit').click());
  ok("kısa seansın boş kutusuna dokununca da kart açılır", await pg.evaluate(() => document.querySelector('.card[data-s="t1"]').classList.contains("open")));
  await pg.evaluate(() => document.querySelector('.card[data-s="t4"] .row').click());
  ok("satıra dokununca da kart açılır", await pg.evaluate(() => document.querySelector('.card[data-s="t4"]').classList.contains("open")));

  console.log("\n4) 60 seans");
  await pg.evaluate("(" + KUR + ")(60)");
  const blok = await pg.evaluate(() => new Promise(res => {
    const t = performance.now(); renderLog();
    res(performance.now() - t);
  }));
  ok("60 seansta ilk boyama ana iş parçacığını 300 ms'den fazla tutmaz (" + Math.round(blok) + " ms)", blok < 300, blok);
  await pg.waitForTimeout(2500);
  ok("60 seansta sayfa hatasız", hatalar.length === 0, hatalar.join("|"));
  ok("görünen satırların şeridi çizildi", await pg.evaluate(() => document.querySelectorAll(".tul-serit canvas").length) > 0);
  ok("görünmeyen satırlar tembel bekliyor (hepsi çizilmedi)", await pg.evaluate(() => document.querySelectorAll(".tul-serit canvas").length < document.querySelectorAll(".tul-serit").length));

  console.log("\n5) Kâğıt görünümü");
  const i = KAYNAK.indexOf("function tulSeritleri"), j = KAYNAK.indexOf("function kayitSayfasiZenginlestir");
  const blokKod = KAYNAK.slice(KAYNAK.indexOf("const TUL_ONBELLEK"), j);
  ok("tül kodunda filter/shadowBlur yok", !/filter|shadowBlur/.test(blokKod) && i > 0);
  const cssSatir = (KAYNAK.match(/\.tul-serit[^\n]*/g) || []).join(" ");
  ok("tül CSS'inde gölge/parıltı yok", !/shadow|glow|filter/.test(cssSatir) && cssSatir.length > 0);

  await b.close();
  console.log(`\n${pass} geçti, ${fail} kaldı`);
  process.exit(fail ? 1 : 0);
})();
