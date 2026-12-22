"use client";

import { useActionState } from "react";
import { loginAction } from "@/lib/actions/auth-actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { BrandPanel } from "@/components/wordmark";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, undefined);

  return (
    <main className="grid min-h-screen gap-3.5 p-3.5 max-md:grid-rows-[auto_1fr] md:grid-cols-[1fr_1.1fr]">
      {/* Campo da marca */}
      <BrandPanel />

      {/* Entrada */}
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[21rem]">
          <h1 className="font-display text-[36px] font-extrabold leading-none tracking-[-0.045em]">
            Entrar
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-muted">
            Seu comercial, suas entregas e seus prazos em uma tela.
          </p>

          <form action={formAction} className="mt-7 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="voce@email.com"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
              />
            </div>

            {state?.error && (
              <p className="rounded-md bg-attention-bg px-3 py-2 text-[14.5px] text-coral">
                {state.error}
              </p>
            )}

            <Button type="submit" disabled={pending} className="mt-1">
              {pending ? "Entrando…" : "Entrar"}
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
