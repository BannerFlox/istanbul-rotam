---
name: istanbul-rotam-ui
description: >-
  İstanbul Rotam için özgün tasarım sistemi ve UI/UX kuralları. Tekdüze AI şablonlarından kaçınır;
  Boğaz laciverti (#0F2942), sıcak/ferah açık yüzey (#F5F7FA / #FFFFFF), koyu mod (#0B1220 + backdrop-blur),
  ikinci/paylaşım vurguları (#D97706 / #E11D48), resmi hat renkleri, yüksek kontrastlı üst bar butonları
  ve kırpmasız object-contain + lightbox medya deneyimini zorunlu kılar.
---

# İstanbul Rotam UI Tasarım Sistemi

Bu skill dosyası, `istanbul-rotam` arayüzünde yapılacak tüm tasarım ve bileşen güncellemeleri için temel referanstır. Mevcut Next.js / TypeScript / Tailwind / Leaflet / Supabase / TomTom işlevleri, sürüklenebilir sol panel, canlı trafik, konum takibi, Lightbox ve 20.07.2026 / 1 Ocak 2027 İstanbulkart bütçe mantığı korunur.

## 1. Anti-AI Şablon Kuralı
- Tekdüze beyaz/gri kutulara ve tek bir `teal` vurgu rengine yaslanma.
- Yüzeyi sıcak ve ferah tut:
  - Açık mod arka plan: `#F5F7FA`
  - Açık mod kart yüzeyi: `#FFFFFF`
  - Koyu mod yüzey: `#0B1220` + `backdrop-blur`

## 2. İstanbul Kimliği Paleti
- **Ana aksiyon (Primary):** `#0F2942` (Boğaz laciverti) — ana sekmeler, Rota Oluştur butonu, odak durumları.
- **İkinci / Paylaşım vurgusu (Secondary / CTA):** `#D97706` (Amber/Altın) veya `#E11D48` (İstanbul kırmızısı) — `+ Paylaş` butonu, aktif uyarı/etiket vurguları.
- **Raylı sistem ve ulaşım rozetleri:** Kendi resmi hat renkleriyle gösterilir (`M7` pembe `#f29cb5` / `#db2777`, `M2` yeşil `#16a34a`, `Marmaray` lacivert/gri-mavi `#1e3a5f`, `İETT` turuncu `#f97316`, `Vapur` camgöbeği `#06b6d4`).

## 3. Kontrast & Butonlar
- Üst araç çubuğundaki **Rota Oluştur** (`#0F2942`) ve **+ Paylaş** (`#D97706` / `#E11D48`) butonları dolgun, net ve yüksek kontrastlıdır.
- Sağdaki kompakt ikon grubu (`Zil`, `DM`, `Tarife`, `Tema`, `Profil`) asla soluk kalmaz: `bg-white/95 border border-slate-200 shadow-sm` (koyu modda `dark:bg-[#0B1220]/90 dark:border-slate-700/80`).

## 4. Kart & Medya Kuralları
- Kartlar `rounded-2xl`, kalın `border` yerine ince `ring-1 ring-slate-900/5` (koyu modda `dark:ring-white/10`) kullanır.
- Gövde metinlerinde `leading-relaxed` satır aralığı korunur.
- Akış görsellerinde `object-contain` (`max-h-[380px]`) + tam ekran **Lightbox** (`ESC` veya dışa tıklamayla kapanır) varsayılandır.
- `@kullanıcı`, tarih ve ilçe/rozet meta bilgileri fotoğrafın **dışında**, altında ayrı satırda yer alır; fotoğrafın üstünde yalnızca en fazla 1 küçük köşe rozeti bulunur.
- Görseli olmayan veya boş medya alanlı kartlarda (`@BesiktasPark` vb.) Boğaz laciverti / hat renkli zarif SVG veya gradyan kapak gösterilir.

## 5. Sürüklenebilir Panel & Harita Uyumu
- Masaüstünde (`lg:+`) sol panelin sağ kenarındaki `6px` dikey sürükleme tutamacı Boğaz laciverti / amber hover vurgusuyla belirgin olur.
- Sürükleme veya panel daraltma/genişletme sonrası `map.invalidateSize()` çağrısı her zaman korunur.
