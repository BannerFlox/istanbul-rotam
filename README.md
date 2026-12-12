# İstanbul Rotam — Sosyal Keşif ve Ulaşım Haritası

İstanbul odaklı konum tabanlı sosyal mekan keşfi, İBB toplu taşıma katmanları, OSRM tabanlı rota planlayıcı ve İstanbulkart ücret/süre hesaplayıcıyı tek arayüzde birleştiren **Next.js (App Router)** uygulaması.

## Özellikler

### 1. Canlı Sosyal Akış & Supabase Entegrasyonu
- **Üyelik Sistemi (`src/components/auth/AuthModal.tsx`):** Supabase Auth (`signUp`, `signInWithPassword`, `signOut`) ile e-posta, şifre ve kullanıcı adı (`profiles`) üzerinden kayıt/giriş.
- **Fotoğraf Yükleme & Paylaşım (`src/components/map/NewPostModal.tsx`):** Cihazdan seçilen fotoğraflar Supabase Storage `post-images` bucket'ına yüklenir; haritadan seçilen koordinat (`latitude`, `longitude`), başlık, açıklama ve ilçe bilgileri `posts` tablosuna kaydedilir.
- **Beğeni & Gerçek Zamanlı Yorumlar (`src/components/feed/PostCard.tsx`):** `likes` tablosu ile beğeni ekleme/kaldırma ve `comments` tablosu + Supabase Realtime ile anlık yorum akışı. Veritabanı boşsa veya bağlantı yoksa `src/data/mockPosts.ts` yedek akış olarak gösterilir.

### 2. İBB Toplu Taşıma Katmanları
- **Optimize Edilmiş Veri (`public/data/`):** Ham GeoJSON verileri tarayıcı performansı ve GitHub dosya limitleri için optimize edilerek `rail-stations.json` (362 istasyon) ve `iett-routes.json` (801 benzersiz hat) çıktıları üretilmiştir.
- **Katman Kontrolü (`src/components/map/LayerControl.tsx`):**
  - **Raylı Sistem İstasyonları:** Metro, Marmaray, Tramvay, Füniküler ve Teleferik istasyonları (türe göre renk kodlu + popup bilgisi).
  - **İETT Hat Güzergahları:** Hat kodu arama filtreli Canvas tabanlı hızlı polyline katmanı.

### 3. Rota Planlayıcı & İstanbulkart Hesaplayıcı
- **Rota Modu (`src/components/transit/RoutePlanner.tsx`):** Harita üzerinde Başlangıç (`A`), Ara Duraklar ve Varış (`B`) noktaları seçme veya gönderi kartlarındaki **"Buraya Rota Çiz"** butonuyla varışı otomatik atama.
- **OSRM + Güvenli Haversine Fallback:** `router.project-osrm.org` üzerinden gerçek yol geometrisi, mesafe (km) ve süre hesaplanır; erişim/zaman aşımı durumunda Haversine + şehir içi yol katsayısı otomatik devreye girer.
- **İstanbulkart Ücret Hesaplayıcı (`src/data/fares.json`):** `Tam`, `Öğrenci` ve `Sosyal` kart tipleri için seçilen araç zincirine (`Metro`, `İETT`, `Metrobüs`, `Marmaray`, `Tramvay`, `Vapur`, `Yürüme`) göre aktarma indirimlerini uygular.

### 4. İstanbul Konum Arama & Responsive Arayüz
- **Nominatim Arama (`src/components/map/LocationSearch.tsx`):** İstanbul sınırlarıyla önceliklendirilmiş ücretsiz OpenStreetMap Nominatim aramasıyla haritada doğrudan odaklanma, pin ekleme veya rota noktası yapma.
- **Split-Screen & Mobil Uyum:** Masaüstünde `%35` sosyal akış / `%65` harita; mobilde tam ekran harita üzerinde çekmece/sekme tabanlı akış.

---

## Kurulum

### 1. Bağımlılıkları Yükleyin
```bash
npm install
```

### 2. Ortam Değişkenlerini Ayarlayın
Proje kökünde `.env.local` dosyası oluşturun:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

### 3. Supabase Veritabanı ve Storage Kurulumu
Supabase projenizde aşağıdaki tabloların ve `post-images` (Public) Storage bucket'ının tanımlı olduğundan emin olun:
- `profiles` (`id uuid primary key`, `username text`)
- `posts` (`id uuid primary key`, `user_id uuid`, `title text`, `description text`, `district text`, `image_url text`, `latitude double precision`, `longitude double precision`, `created_at timestamptz`)
- `likes` (`id uuid primary key`, `post_id uuid`, `user_id uuid`)
- `comments` (`id uuid primary key`, `post_id uuid`, `user_id uuid`, `content text`, `created_at timestamptz`)

> Not: Anonim ziyaretçilerin canlı gönderileri okuyabilmesi için `profiles`, `posts`, `likes` ve `comments` tablolarında `SELECT` politikalarının (RLS) tanımlı olması gerekir.

### 4. Geliştirme Sunucusunu Başlatın
```bash
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın.

### Production Derlemesi
```bash
npm run lint
npx tsc --noEmit
npm run build
```
