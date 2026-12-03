import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import './globals.css';

/** Inter (variable weight, Latin), served from this app: no request leaves the site. */
const inter = localFont({
  src: './fonts/inter-latin-wght.woff2',
  weight: '100 900',
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'FLUX',
  description: 'Fluid & Laboratory Unified eXchange',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Render per request, so every page carries this request's CSP nonce (see proxy.ts).
  await connection();
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
