"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  Check,
  Film,
  Globe,
  ImagePlus,
  Loader2,
  Locate,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  AuthUserProfile,
  NewPostPayload,
  PostType,
  PostVisibility,
} from "@/types";

const DynamicCoordinatePickerMap = dynamic(
  () => import("./CoordinatePickerMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-xs text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Konum seçici harita hazırlanıyor...
      </div>
    ),
  }
);

const DISTRICT_PRESETS: Array<{
  name: string;
  coords: [number, number];
}> = [
  { name: "Kadıköy", coords: [40.9885, 29.0282] },
  { name: "Beşiktaş", coords: [41.0422, 29.0067] },
  { name: "Karaköy", coords: [41.0226, 28.9768] },
  { name: "Üsküdar", coords: [41.0246, 29.0138] },
  { name: "Balat", coords: [41.0315, 28.9488] },
  { name: "Beyoğlu", coords: [41.0338, 28.9779] },
];

interface SelectedMediaItem {
  id: string;
  file: File;
  previewUrl: string;
  kind: "image" | "video";
}

interface NewPostModalProps {
  isOpen: boolean;
  currentUser: AuthUserProfile | null;
  initialLocation?: { lat: number; lng: number; title?: string } | null;
  communityContext?: { id: string; name: string } | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onCreatePost: (payload: NewPostPayload) => Promise<boolean>;
}

export function NewPostModal({
  isOpen,
  currentUser,
  initialLocation,
  communityContext,
  onClose,
  onOpenAuth,
  onCreatePost,
}: NewPostModalProps) {
  const [title, setTitle] = useState(() => initialLocation?.title ?? "");
  const [description, setDescription] = useState("");
  const [district, setDistrict] = useState("Kadıköy");
  const [transitTip, setTransitTip] = useState("");
  const [visibility, setVisibility] = useState<PostVisibility>("public");
  const [postType, setPostType] = useState<PostType>("memory");

  // Değerlendirme alanları (postType === "review")
  const [rating, setRating] = useState<number>(5);
  const [proInput, setProInput] = useState("");
  const [conInput, setConInput] = useState("");
  const [pros, setPros] = useState<string[]>([]);
  const [cons, setCons] = useState<string[]>([]);

  // Çoklu Fotoğraf & Video medya dosyaları
  const [mediaItems, setMediaItems] = useState<SelectedMediaItem[]>([]);
  const [isLocating, setIsLocating] = useState(false);

  const [pickedCoords, setPickedCoords] = useState<{
    lat: number | null;
    lng: number | null;
  }>(() => ({
    lat: initialLocation?.lat ?? null,
    lng: initialLocation?.lng ?? null,
  }));
  const [focusCoords, setFocusCoords] = useState<[number, number] | null>(() =>
    initialLocation ? [initialLocation.lat, initialLocation.lng] : null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, isSubmitting, onClose]);

  useEffect(() => {
    return () => {
      mediaItems.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, [mediaItems]);

  if (!isOpen) return null;

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const added: SelectedMediaItem[] = [];
    for (const file of files) {
      const isImg = file.type.startsWith("image/");
      const isVid = file.type === "video/mp4" || file.type === "video/webm";
      if (!isImg && !isVid) {
        setError("Yalnızca görsel (image/*) veya kısa video (MP4/WebM) seçebilirsiniz.");
        continue;
      }
      if (file.size > 25 * 1024 * 1024) {
        setError("Her dosya en fazla 25 MB olabilir.");
        continue;
      }
      if (mediaItems.length + added.length >= 4) {
        setError("Tek gönderiye en fazla 4 medya dosyası ekleyebilirsiniz.");
        break;
      }
      added.push({
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        kind: isVid ? "video" : "image",
      });
    }

    if (added.length > 0) {
      setMediaItems((prev) => [...prev, ...added]);
      setError(null);
    }
    e.target.value = "";
  };

  const removeMediaItem = (id: string) => {
    setMediaItems((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((m) => m.id !== id);
    });
  };

  const handleUseGps = () => {
    if (!("geolocation" in navigator)) {
      setError("Tarayıcınız GPS konum servisini desteklemiyor.");
      return;
    }
    setIsLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setPickedCoords({ lat, lng });
        setFocusCoords([lat, lng]);
        setIsLocating(false);
      },
      () => {
        setError("Konum izni alınamadı; haritaya tıklayarak konum seçebilirsiniz.");
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleAddPro = () => {
    const val = proInput.trim();
    if (!val) return;
    setPros((prev) => [...prev, val]);
    setProInput("");
  };

  const handleAddCon = () => {
    const val = conInput.trim();
    if (!val) return;
    setCons((prev) => [...prev, val]);
    setConInput("");
  };

  const handlePresetClick = (preset: {
    name: string;
    coords: [number, number];
  }) => {
    setDistrict(preset.name);
    setFocusCoords(preset.coords);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!currentUser) {
      setError("Deneyim paylaşmak için önce giriş yapmalısınız.");
      return;
    }

    if (pickedCoords.lat === null || pickedCoords.lng === null) {
      setError("Lütfen harita üzerinde tıklayarak veya GPS ile konum seçin.");
      return;
    }

    if (!title.trim() || !description.trim()) {
      setError("Lütfen mekan başlığı ve deneyiminizi yazın.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await onCreatePost({
        title: title.trim(),
        description: description.trim(),
        district,
        username: currentUser.username,
        transitTip: transitTip.trim() || undefined,
        imageUrl: "/images/places/default.svg",
        mediaFiles: mediaItems.map((m) => m.file),
        lat: pickedCoords.lat,
        lng: pickedCoords.lng,
        visibility,
        postType,
        pros: postType === "review" ? pros : [],
        cons: postType === "review" ? cons : [],
        rating: postType === "review" ? rating : null,
        communityId: communityContext?.id ?? null,
      });

      if (ok) {
        setTitle("");
        setDescription("");
        setTransitTip("");
        setPros([]);
        setCons([]);
        setProInput("");
        setConInput("");
        setRating(5);
        setVisibility("public");
        setPostType("memory");
        mediaItems.forEach((m) => URL.revokeObjectURL(m.previewUrl));
        setMediaItems([]);
        setPickedCoords({ lat: null, lng: null });
        setFocusCoords(null);
        setError(null);
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-5 dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-post-modal-title"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Başlık Çubuğu */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-500/15 text-teal-600 dark:text-teal-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="new-post-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Yeni Anı / Değerlendirme Paylaş
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {communityContext
                  ? `${communityContext.name} topluluğuna paylaşım yapıyorsunuz.`
                  : "Herkese açık veya özel günlük anısı oluşturun, medya ve değerlendirme ekleyin."}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Modalı kapat"
            className="rounded-xl border border-slate-200 bg-slate-100 p-2 text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!currentUser ? (
          <div className="flex flex-col items-center justify-center gap-4 px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-300">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Paylaşım için giriş yapın
              </h3>
              <p className="max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Anılarınızı, medya dosyalarınızı ve mekan değerlendirmelerinizi
                kaydetmek için hesabınıza giriş yapmanız gerekir.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              Giriş Yap / Kayıt Ol
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
          >
            {/* Görünürlük ve Paylaşım Türü */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Görünürlük
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setVisibility("public")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                      visibility === "public"
                        ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Herkese Açık
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility("private")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                      visibility === "private"
                        ? "bg-amber-500 text-slate-950"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Sadece Ben
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Paylaşım Türü
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setPostType("memory")}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                      postType === "memory"
                        ? "bg-slate-900 text-white dark:bg-slate-700"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    Anı &amp; Deneyim
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostType("review")}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                      postType === "review"
                        ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    Mekan Değerlendirmesi
                  </button>
                </div>
              </div>
            </div>

            {/* Harita Koordinat Seçici + GPS */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  Konum Etiketle *
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLocating || isSubmitting}
                    onClick={handleUseGps}
                    className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/25 dark:text-sky-300"
                  >
                    {isLocating ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Locate className="h-3 w-3" />
                    )}
                    GPS Konumum
                  </button>

                  {pickedCoords.lat !== null && pickedCoords.lng !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-teal-500/40 bg-teal-500/15 px-2.5 py-0.5 font-mono text-[11px] text-teal-700 dark:text-teal-200">
                      <Check className="h-3 w-3" />
                      {pickedCoords.lat.toFixed(4)}, {pickedCoords.lng.toFixed(4)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-200">
                      <Navigation className="h-3 w-3" />
                      Haritaya tıklayın
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DISTRICT_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handlePresetClick(preset)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      district === preset.name
                        ? "border-teal-500 bg-teal-600 text-white dark:border-teal-400/70 dark:bg-teal-500/20 dark:text-teal-200"
                        : "border-slate-200 bg-slate-100 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
                    }`}
                  >
                    {preset.name}&apos;e odaklan
                  </button>
                ))}
              </div>

              <div className="h-44 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-48 dark:border-slate-800 dark:bg-slate-950">
                <DynamicCoordinatePickerMap
                  lat={pickedCoords.lat}
                  lng={pickedCoords.lng}
                  focusCoords={focusCoords}
                  onPick={(lat, lng) => {
                    setPickedCoords({ lat, lng });
                    setError(null);
                  }}
                />
              </div>
            </div>

            {/* Başlık & İlçe */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="post-title"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Mekan / Başlık *
                </label>
                <input
                  id="post-title"
                  type="text"
                  disabled={isSubmitting}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Örn: Moda Sahil'de Gün Batımı Kahvesi"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500/40 dark:border-slate-800 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
                />
              </div>

              <div>
                <label
                  htmlFor="post-district"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  İlçe / Semt
                </label>
                <select
                  id="post-district"
                  disabled={isSubmitting}
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500/40 dark:border-slate-800 dark:bg-slate-950/80 dark:text-white dark:focus:border-teal-500/70"
                >
                  <option value="Kadıköy">Kadıköy</option>
                  <option value="Beşiktaş">Beşiktaş</option>
                  <option value="Karaköy">Karaköy</option>
                  <option value="Üsküdar">Üsküdar</option>
                  <option value="Balat">Balat</option>
                  <option value="Beyoğlu">Beyoğlu</option>
                  <option value="Ortaköy">Ortaköy</option>
                  <option value="Diğer">Diğer</option>
                </select>
              </div>
            </div>

            {/* Mekan Değerlendirmesi: Yıldız + Pozitif (+) / Negatif (-) Maddeler */}
            {postType === "review" && (
              <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Mekan Puanınız (1–5 Yıldız)
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} yıldız`}
                        className="p-0.5 transition-transform hover:scale-110"
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-slate-300 dark:text-slate-700"
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ml-1.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-300">
                      {rating}/5
                    </span>
                  </div>
                </div>

                {/* Pozitif Yönler (+) */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Pozitif Yönler (+)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={proInput}
                      onChange={(e) => setProInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddPro();
                        }
                      }}
                      placeholder="Örn: Metroya 2 dk, sessiz ortam..."
                      className="min-w-0 flex-1 rounded-xl border border-emerald-500/30 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={handleAddPro}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Ekle
                    </button>
                  </div>
                  {pros.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {pros.map((item, idx) => (
                        <span
                          key={`${item}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-200"
                        >
                          <span>+ {item}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPros((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Maddeyi sil"
                            className="hover:text-rose-500"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Negatif Yönler (-) */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    Negatif Yönler (-)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={conInput}
                      onChange={(e) => setConInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCon();
                        }
                      }}
                      placeholder="Örn: Akşam çok kalabalık, fiyatlar yüksek..."
                      className="min-w-0 flex-1 rounded-xl border border-rose-500/30 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={handleAddCon}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                    >
                      <Minus className="h-3.5 w-3.5" />
                      Ekle
                    </button>
                  </div>
                  {cons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {cons.map((item, idx) => (
                        <span
                          key={`${item}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-800 dark:text-rose-200"
                        >
                          <span>- {item}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setCons((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Maddeyi sil"
                            className="hover:text-rose-950 dark:hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Fotoğraf & Kısa Video Yükleme */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Fotoğraf &amp; Kısa Video (image/*, video/mp4, video/webm)
              </label>

              {mediaItems.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {mediaItems.map((item) => (
                    <div
                      key={item.id}
                      className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950"
                    >
                      {item.kind === "video" ? (
                        <video
                          src={item.previewUrl}
                          controls
                          muted
                          playsInline
                          className="h-32 w-full object-cover"
                        />
                      ) : (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.previewUrl}
                          alt="Seçilen medya önizlemesi"
                          className="h-32 w-full object-cover"
                        />
                      )}
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => removeMediaItem(item.id)}
                        className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white/90 px-2 py-1 text-[11px] text-rose-600 hover:bg-white dark:border-slate-700 dark:bg-slate-950/85 dark:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        Sil
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {mediaItems.length < 4 && (
                <label className="flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3.5 text-xs text-slate-600 transition-colors hover:border-teal-500/60 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-950">
                  <ImagePlus className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <Film className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>
                    Fotoğraf veya kısa video seçin (en fazla 4 dosya · 25 MB)
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/mp4,video/webm"
                    disabled={isSubmitting}
                    onChange={handleFilesChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {/* Deneyim */}
            <div>
              <label
                htmlFor="post-description"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Anı / Deneyim Açıklaması *
              </label>
              <textarea
                id="post-description"
                rows={3}
                disabled={isSubmitting}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mekanın atmosferini, en iyi saatini veya ulaşım tavsiyenizi yazın..."
                className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500/40 dark:border-slate-800 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
              />
            </div>

            {/* Ulaşım İpucu */}
            <div>
              <label
                htmlFor="post-transit"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Ulaşım İpucu (Opsiyonel)
              </label>
              <input
                id="post-transit"
                type="text"
                disabled={isSubmitting}
                value={transitTip}
                onChange={(e) => setTransitTip(e.target.value)}
                placeholder="Örn: M2 Yenikapı-Hacıosman veya vapur iskelesi 5 dk"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500/40 dark:border-slate-800 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
                {error}
              </div>
            )}

            {/* Alt Butonlar */}
            <div className="flex items-center justify-between gap-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {visibility === "private" ? (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                    <Lock className="h-3.5 w-3.5" />
                    Özel Günlüğe Kaydedilecek
                  </span>
                ) : (
                  <span>
                    Paylaşan:{" "}
                    <strong className="text-teal-700 dark:text-teal-300">
                      @{currentUser.username}
                    </strong>
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-teal-500/20 transition-all hover:bg-teal-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Yükleniyor...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {visibility === "private"
                          ? "Günlüğe Kaydet"
                          : "Toplulukla Paylaş"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
