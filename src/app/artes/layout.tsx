import type { Metadata } from "next";
import "./artes.css";

export const metadata: Metadata = {
  title: { default: "PE5 Artes", template: "%s · PE5 Artes" },
  description: "Veja, aprove e peça mudança nas suas artes.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default function ArtesLayout({ children }: { children: React.ReactNode }) {
  return <div data-area="entregas">{children}</div>;
}
