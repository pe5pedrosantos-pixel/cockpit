"use client";

import { createContext, useContext } from "react";

/** Fonte do funil: quando é só leitura, as telas escondem o que escreveria nela. */
const Ctx = createContext({ readOnly: false, name: "Pipedrive" });

export function CrmProvider({ value, children }: { value: { readOnly: boolean; name: string }; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useCrm = () => useContext(Ctx);
