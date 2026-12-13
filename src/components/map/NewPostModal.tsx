"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  Check,
  ImagePlus,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AuthUserProfile, NewPostPayload } from "@/types";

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

interface NewPostModalProps {
  isOpen: boolean;
  currentUser: AuthUserProfile | null;
  initialLocation?: { lat: number; lng: number; title?: string } | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onCreatePost: (payload: NewPostPayload) => Promise<boolean>;
}

export function NewPostModal({
  isOpen,
  currentUser,
  initialLocation,
  onClose,
  onOpenAuth,
  onCreatePost,
}: NewPostModalProps) {
  const [title, setTitle] = useState(() => initialLocation?.title ?? "");
  const [description, setDescription] = useState("");
  const [district, setDistrict] = useState("Kadıköy");
  const [transitTip, setTransitTip] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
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
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Lütfen yalnızca resim dosyası (JPG, PNG, WEBP) seçin.");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError("Fotoğraf boyutu en fazla 6 MB olabilir.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setError(null);
  };

  const clearSelectedFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(null);
    setPreviewUrl(null);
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
      setError("Lütfen harita üzerinde bir noktaya tıklayarak konum seçin.");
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
        imageFile,
        lat: pickedCoords.lat,
        lng: pickedCoords.lng,
      });

      if (ok) {
        setTitle("");
        setDescription("");
        setTransitTip("");
        clearSelectedFile();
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
                Yeni Deneyim Paylaş
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Haritada konum seçin, fotoğraf yükleyin ve deneyiminizi paylaşın.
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
                Deneyimlerinizi Supabase veritabanına kaydetmek ve fotoğraf
                yüklemek için hesabınıza giriş yapmanız gerekir.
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
            {/* Harita Koordinat Seçici */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  Haritadan Konum Seç *
                </label>

                {pickedCoords.lat !== null && pickedCoords.lng !== null ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/40 bg-teal-500/15 px-2.5 py-0.5 font-mono text-xs text-teal-700 dark:text-teal-200">
                    <Check className="h-3 w-3" />
                    {pickedCoords.lat.toFixed(5)}, {pickedCoords.lng.toFixed(5)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-200">
                    <Navigation className="h-3 w-3" />
                    Haritaya tıklayın
                  </span>
                )}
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

              <div className="h-48 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-52 dark:border-slate-800 dark:bg-slate-950">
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

            {/* Fotoğraf Yükleme */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mekan Fotoğrafı (Cihazınızdan Seçin)
              </label>

              {previewUrl ? (
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Seçilen mekan önizlemesi"
                    className="h-36 w-full object-cover"
                  />
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={clearSelectedFile}
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white/90 px-2.5 py-1 text-xs text-rose-600 hover:bg-white dark:border-slate-700 dark:bg-slate-950/85 dark:text-rose-300 dark:hover:bg-slate-900"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Kaldır
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs text-slate-600 transition-colors hover:border-teal-500/60 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-950">
                  <ImagePlus className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                  <span>
                    Fotoğraf seçmek için tıklayın (JPG, PNG, WEBP · maks. 6 MB)
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isSubmitting}
                    onChange={handleFileChange}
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
                Deneyiminiz *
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
                Paylaşan:{" "}
                <strong className="text-teal-700 dark:text-teal-300">
                  @{currentUser.username}
                </strong>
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
                      <span>Paylaş</span>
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
