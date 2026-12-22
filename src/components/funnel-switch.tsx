import Link from "next/link";
import { Seg } from "@/components/motion/seg";

/** Troca entre os dois funis. */
export function FunnelSwitch({ current }: { current: "pedro" | "sobe" }) {
  return (
    <Seg label="Qual funil">
      <Link href="/leads" prefetch={false} aria-current={current === "pedro" ? "page" : undefined}>
        Pedro Santos
      </Link>
      <Link href="/funil" prefetch={false} aria-current={current === "sobe" ? "page" : undefined}>
        SOBE
      </Link>
    </Seg>
  );
}
