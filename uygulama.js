"use strict";
const ANAHTAR = "konu-testi-v1";
const SECENEKLER = [[2, "Tam"], [1, "Yarım"], [0, "Az"]];
const $ = (s) => document.querySelector(s);

// "ortak": AYT dersine eklenen TYT konularının id listesi. id'ler aynı olduğu için işaretlemeler de ortaktır.
const TUM_DERSLER = VERI.sinavlar.flatMap((s) => s.dersler);
const TUM_KONULAR = new Map(TUM_DERSLER.flatMap((d) => d.konular).map((k) => [k.id, k]));
for (const d of TUM_DERSLER.filter((d) => d.ortak))
  d.konular = [...d.konular, ...d.ortak.map((id) => ({ ...TUM_KONULAR.get(id), tyt: true }))];

// Yalnızca bilinen kazanım id'lerini ve 0/1/2 değerlerini kabul et (eski kayıtlarda artık olmayan satırlar olabilir).
const GECERLI = new Set(VERI.sinavlar.flatMap((s) => s.dersler.flatMap((d) => d.konular.flatMap((k) => k.kazanimlar.map((m) => m.id)))));
function temizle(ham) {
  const cevaplar = {};
  for (const [id, v] of Object.entries((ham && ham.cevaplar) || {}))
    if (GECERLI.has(id) && [0, 1, 2].includes(v)) cevaplar[id] = v;
  const alanlar = VERI.sinavlar.flatMap((s) => s.alanlar || []);
  return { cevaplar, alan: alanlar.some((a) => a.id === (ham && ham.alan)) ? ham.alan : "" };
}

let durum = temizle(null);
try { durum = temizle(JSON.parse(localStorage.getItem(ANAHTAR))); } catch {}
let aktif = VERI.sinavlar[0].id;

function kaydet() {
  try { localStorage.setItem(ANAHTAR, JSON.stringify(durum)); }
  catch { alert("Tarayıcı kayda izin vermiyor. Sonucunu kaybetmemek için PDF olarak kaydet."); }
}

function hesapla(maddeler) {
  const secilen = maddeler.map((m) => durum.cevaplar[m.id]).filter((v) => v !== undefined);
  const yuzde = secilen.length ? Math.round(secilen.reduce((a, b) => a + b, 0) / (2 * secilen.length) * 100) : 0;
  const duzey = yuzde >= 80 ? "Tam" : yuzde >= 40 ? "Yarım" : "Az";
  return { yanit: secilen.length, toplam: maddeler.length, yuzde, duzey, bitti: secilen.length === maddeler.length };
}

function el(etiket, ozellik = {}, ...cocuklar) {
  const e = Object.assign(document.createElement(etiket), ozellik);
  e.append(...cocuklar);
  return e;
}

function rozet(hedef, r) {
  hedef.textContent = r.bitti ? `%${r.yuzde}` : `${r.yanit}/${r.toplam}`;
  hedef.className = "rozet";
}

let guncelleyiciler = [];
function guncelle() { guncelleyiciler.forEach((f) => f()); }

function dersCiz(ders) {
  const baslik = ders.grup ? "h3" : "h2";
  const bolum = el("section", {}, el(baslik, { textContent: ders.ad }));
  for (const konu of ders.konular) {
    const im = el("span");
    const kutu = el("details", {}, el("summary", {}, el("span", {}, konu.ad, ...(konu.tyt ? [el("small", { className: "etiket", textContent: "TYT" })] : [])), im));
    for (const m of konu.kazanimlar) {
      const grup = el("div", { className: "secim" });
      for (const [deger, ad] of SECENEKLER) {
        const r = el("input", { type: "radio", name: m.id, value: deger, checked: durum.cevaplar[m.id] === deger });
        r.addEventListener("change", () => { durum.cevaplar[m.id] = deger; kaydet(); guncelle(); });
        grup.append(el("label", { className: "s-" + ad }, r, el("span", { textContent: ad })));
      }
      kutu.append(el("fieldset", {}, el("legend", { className: "gizli", textContent: m.metin }), el("p", { textContent: m.metin, ariaHidden: "true" }), grup));
    }
    guncelleyiciler.push(() => rozet(im, hesapla(konu.kazanimlar)));
    bolum.append(kutu);
  }

  const sonuc = el("div", { className: "sonuc" });
  guncelleyiciler.push(() => {
    const r = hesapla(ders.konular.flatMap((k) => k.kazanimlar));
    const tekrar = ders.konular.filter((k) => { const s = hesapla(k.kazanimlar); return s.yanit && s.duzey !== "Tam"; })
      .sort((a, b) => hesapla(a.kazanimlar).yuzde - hesapla(b.kazanimlar).yuzde);
    sonuc.replaceChildren(el(ders.grup ? "h4" : "h3", { textContent: `${ders.ad} sonucu` }));
    sonuc.append(r.bitti
      ? el("p", { className: "buyuk d-" + r.duzey, textContent: `${r.duzey} (%${r.yuzde})` })
      : el("p", { textContent: `Nihai sonuç için tüm satırları işaretle: ${r.yanit}/${r.toplam}` + (r.yanit ? ` (şu ana kadar %${r.yuzde})` : "") }));
    if (tekrar.length) sonuc.append(
      el("p", { textContent: "Tekrar etmen gereken konular (en zayıftan başlayarak):" }),
      el("ol", {}, ...tekrar.map((k) => el("li", { textContent: `${k.ad} (%${hesapla(k.kazanimlar).yuzde})` }))));
  });
  bolum.append(sonuc);
  return bolum;
}

// Aynı "grup" adını taşıyan ardışık dersleri tek başlık altında toplar.
function derslerCiz(dersler) {
  const bolumler = [];
  let grup, kutu;
  for (const ders of dersler) {
    if (!ders.grup) bolumler.push(dersCiz(ders));
    else {
      if (ders.grup !== grup) bolumler.push((kutu = el("div", { className: "grup" }, el("h2", { textContent: ders.grup }))));
      kutu.append(dersCiz(ders));
    }
    grup = ders.grup;
  }
  return bolumler;
}

function ciz() {
  guncelleyiciler = [];
  const sinav = VERI.sinavlar.find((s) => s.id === aktif);
  $("#sekmeler").replaceChildren(...VERI.sinavlar.map((s) => {
    const b = el("button", { textContent: s.ad, onclick: () => { aktif = s.id; ciz(); } });
    b.setAttribute("aria-pressed", s.id === aktif);
    return b;
  }));
  const alan = (sinav.alanlar || []).find((a) => a.id === durum.alan);
  const dersler = !sinav.alanlar ? sinav.dersler : alan ? alan.dersler.map((id) => sinav.dersler.find((d) => d.id === id)) : [];
  const alanSecimi = [];
  if (sinav.alanlar) {
    const nav = el("nav", {}, ...sinav.alanlar.map((a) => {
      const b = el("button", { textContent: a.ad, onclick: () => { durum.alan = a.id; kaydet(); ciz(); } });
      b.setAttribute("aria-pressed", a.id === durum.alan);
      return b;
    }));
    nav.setAttribute("aria-label", "Alan");
    alanSecimi.push(nav);
    if (!alan) alanSecimi.push(el("p", { className: "not", textContent: "Derslerini görmek için alanını seç." }));
  }
  $("#icerik").replaceChildren(
    el("p", { className: "yazdir", textContent: [sinav.ad, alan && alan.ad, new Date().toLocaleDateString("tr-TR")].filter(Boolean).join(" · ") }),
    ...alanSecimi,
    ...(sinav.not ? [el("p", { className: "not", textContent: sinav.not })] : []),
    ...derslerCiz(dersler));
  guncelle();
}

let acikOlanlar = [];
addEventListener("beforeprint", () => {
  ciz(); // tarih güncel olsun
  acikOlanlar = [...document.querySelectorAll("details:not([open])")];
  acikOlanlar.forEach((d) => (d.open = true));
});
addEventListener("afterprint", () => acikOlanlar.forEach((d) => (d.open = false)));
$("#pdf").onclick = () => print();

$("#sil").onclick = () => {
  if (!confirm("Tüm işaretlemelerin (TYT ve AYT) silinsin mi?")) return;
  durum = temizle(null); kaydet(); ciz();
};

ciz();
