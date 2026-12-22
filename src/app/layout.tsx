import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
// Fonte servida localmente: o build não depende do Google Fonts.
import "@fontsource-variable/schibsted-grotesk/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pe5 Cockpit",
  description: "Comercial, entregas e prioridades de Pedro Santos em uma tela.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ececE8" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0e11" },
  ],
};

/** Aplica o tema escolhido antes da primeira pintura, para não piscar. */
const TEMA = `try{var t=localStorage.getItem("cockpit-tema");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA }} />
      </head>
      <body className={`${GeistMono.variable} antialiased`} suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
