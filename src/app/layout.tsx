import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "İstanbul Rotam | Konum Tabanlı Sosyal & Ulaşım Haritası",
  description:
    "İstanbul'un semtlerinden mekan deneyimleri, interaktif OpenStreetMap harita senkronizasyonu ve ulaşım tarife şablonu.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="dark h-full antialiased">
      <body className="h-full overflow-hidden bg-slate-950 font-sans text-slate-100">
        {children}
      </body>
    </html>
  );
}
