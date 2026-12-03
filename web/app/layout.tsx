import type { Metadata } from 'next';
import { Geist, Geist_Mono, Noto_Serif_JP } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

// Only for the 栞 in the wordmark. Its glyph lives in one of the font's
// unicode-range slices, so the browser downloads just that slice.
const notoSerifJp = Noto_Serif_JP({
  variable: '--font-noto-serif-jp',
  weight: '500',
  preload: false,
});

export const metadata: Metadata = {
  title: 'Shiori',
  description: 'Acompanhamento de candidaturas',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} ${notoSerifJp.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
