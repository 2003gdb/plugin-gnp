import type { Metadata, Viewport } from 'next';
import type { JSX } from 'react';
import { Inter } from 'next/font/google';
import './globals.css';

// Apple devices use their system font (SF Pro); everyone else gets Inter, which reads the same way.
const inter = Inter({ variable: '--font-inter', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Asistente de seguros',
  description: 'Tu asistente de WhatsApp para cotizar seguros de auto.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<'/'>): JSX.Element {
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-neutral-100 text-neutral-900">{children}</body>
    </html>
  );
}
