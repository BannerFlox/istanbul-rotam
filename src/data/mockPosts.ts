import { PlacePost } from "@/types";

export const mockPosts: PlacePost[] = [
  {
    id: "kadikoy-moda-iskelesi",
    title: "Moda İskelesi Gün Batımı ve Kitap Kafe",
    description:
      "Tarihi iskelenin üst katında deniz kokusu eşliğinde kahve içmek hâlâ Kadıköy'ün en sakin kaçış noktası. Özellikle 18:30 vapurları yanaşırken gün batımı ışığı muazzam oluyor.",
    district: "Kadıköy",
    imageUrl: "/images/places/kadikoy.svg",
    lat: 40.9809,
    lng: 29.0253,
    username: "melis_moda",
    likes: 184,
    createdAt: "2 saat önce",
    transitTip: "T3 Nostaljik Tramvay + Kadıköy İskele 6 dk yürüyüş",
  },
  {
    id: "besiktas-carsi-kahvaltisi",
    title: "Beşiktaş Çarşı Ara Sokak Kahvecisi",
    description:
      "Vapurdan indikten sonra Ihlamurdere'ye doğru çıkarken ara sokakta gizli kalmış ufak bir üçüncü nesil kahveci. Sabah vapuru öncesi hızlı espresso ve kruvasan için birebir.",
    district: "Beşiktaş",
    imageUrl: "/images/places/besiktas.svg",
    lat: 41.0431,
    lng: 29.0049,
    username: "emre_bogaz",
    likes: 142,
    createdAt: "4 saat önce",
    transitTip: "Beşiktaş Vapur İskelesi & M7 Yıldız durağına yakın",
  },
  {
    id: "karakoy-kemankes-rotasi",
    title: "Kemankeş Caddesi Akşamüstü Yürüyüşü",
    description:
      "T1 tramvayından Karaköy durağında inip arka sokaklardaki galeri ve fırınları gezmek çok keyifli. Eski hanların arasındaki ışıklandırma akşam saatlerinde bambaşka bir atmosfer yaratıyor.",
    district: "Karaköy",
    imageUrl: "/images/places/karakoy.svg",
    lat: 41.0235,
    lng: 28.9765,
    username: "selin_galata",
    likes: 239,
    createdAt: "6 saat önce",
    transitTip: "T1 Kabataş–Bağcılar Tramvayı Karaköy Durağı (2 dk)",
  },
  {
    id: "uskudar-salacak-sahil",
    title: "Salacak Sahili'nde Kız Kulesi Manzarası",
    description:
      "Marmaray'dan çıkıp sahil boyunca yürüdüğünüzde rüzgâr biraz sert esiyor ama karşı kıyıdaki Tarihi Yarımada silüeti tüm yorgunluğu alıyor. Termosla çay getirenler için banklar boştu.",
    district: "Üsküdar",
    imageUrl: "/images/places/uskudar.svg",
    lat: 41.0211,
    lng: 29.0041,
    username: "can_anadolu",
    likes: 311,
    createdAt: "Dün",
    transitTip: "Marmaray & M5 Üsküdar İstasyonu (8 dk sahil yürüyüşü)",
  },
  {
    id: "balat-vodina-renkli-evler",
    title: "Vodina Caddesi Antikacılar ve Yokuş Kahvesi",
    description:
      "Haliç tramvayından Fener durağında indikten sonra Merdivenli Yokuş'a çıkarken fotoğraf çekmek için sabah erken saatler çok ideal. Küçük plakçılarda nadir Türkçe 45'likler denk geliyor.",
    district: "Balat",
    imageUrl: "/images/places/balat.svg",
    lat: 41.0315,
    lng: 28.9488,
    username: "zeynep_halic",
    likes: 167,
    createdAt: "Dün",
    transitTip: "T5 Cibali–Alibeyköy Tramvayı Fener Durağı (4 dk)",
  },
];
