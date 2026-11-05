import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CRM Autos",
  description: "Clientes y cotizaciones de seguros de auto",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
