import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// Una sola familia; el eje de ancho (wdth 62–125) hace el contraste.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Toby · Recepcionista con IA", template: "%s · Toby" },
  description:
    "Toby contesta el teléfono de tu negocio 24/7, agenda citas y responde dudas con voz natural en español.",
};

export const viewport: Viewport = {
  themeColor: "#0E3B33",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX" className={`${archivo.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
