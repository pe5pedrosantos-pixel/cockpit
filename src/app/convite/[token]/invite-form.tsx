"use client";

import { useActionState } from "react";
import { acceptInvite } from "@/lib/actions/team";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function InviteForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(acceptInvite.bind(null, token), undefined);

  return (
    <form action={formAction} className="mt-7 flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Nova senha</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
        <p className="text-[13.5px] text-ink-faint">Pelo menos 10 caracteres.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirm">Repita a senha</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      {state?.error && (
        <p className="rounded-md bg-attention-bg px-3 py-2 text-[14.5px] text-coral">{state.error}</p>
      )}
      <Button type="submit" variant="coral" disabled={pending} className="mt-1">
        {pending ? "Salvando…" : "Criar senha e entrar"}
      </Button>
    </form>
  );
}
