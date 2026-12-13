import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "İstanbul Rotam | Konum Tabanlı Sosyal & Ulaşım Haritası",
  description:
    "İstanbul'un semtlerinden mekan deneyimleri, interaktif OpenStreetMap harita senkronizasyonu ve güncel İstanbulkart ulaşım hesaplayıcı.",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('istanbul-rotam-theme');
    var theme = saved === 'light' ? 'light' : 'dark';
    var root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="dark h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="h-full overflow-hidden bg-slate-50 font-sans text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
