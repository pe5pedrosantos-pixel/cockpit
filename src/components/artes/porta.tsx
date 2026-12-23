"use client";

import Link from "next/link";
import { useActionState } from "react";
import { entrarAction, esqueciAction, senhaAction } from "@/lib/actions/artes-cliente";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

function Campo({ id, nome, ...p }: { id: string; nome: string } & React.ComponentProps<typeof Input>) {
  return <div className="flex flex-col gap-1.5"><Label htmlFor={id}>{nome}</Label><Input id={id} name={id} required className="h-13 text-[17px]" {...p} /></div>;
}
const Erro = ({ t }: { t?: string }) => (t ? <p role="alert" className="rounded-xl bg-attention-bg px-3.5 py-2.5 text-coral">{t}</p> : null);

export function Entrar() {
  const [e, ir, p] = useActionState(entrarAction, undefined);
  return (
    <form action={ir}>
      <h2>Entrar</h2>
      <Campo id="email" nome="E-mail" type="email" autoComplete="username" />
      <Campo id="senha" nome="Senha" type="password" autoComplete="current-password" />
      <Erro t={e?.erro} />
      <Button size="lg" disabled={p}>{p ? "Entrando" : "Entrar"}</Button>
      <Link href="/artes/esqueci" className="self-start py-2.5 font-semibold text-ink-muted underline underline-offset-4 hover:text-ink">Esqueci a senha</Link>
    </form>
  );
}

export function Esqueci() {
  const [e, ir, p] = useActionState(esqueciAction, undefined);
  return (
    <form action={ir}>
      <h2>{e?.ok ? "Veja o seu e-mail" : "Criar outra senha"}</h2>
      {e?.ok ? (
        <p className="text-[17px]">Se este e-mail tem acesso, o link chega em alguns minutos. Olhe também em Promoções e Spam.</p>
      ) : (
        <>
          <Campo id="email" nome="E-mail do seu acesso" type="email" autoComplete="username" />
          <Erro t={e?.erro} />
          <Button size="lg" disabled={p}>Mandar o link</Button>
        </>
      )}
      <Link href="/artes/entrar" className="self-start py-2.5 font-semibold text-ink-muted underline underline-offset-4 hover:text-ink">Voltar para a entrada</Link>
    </form>
  );
}

export function NovaSenha({ token, email }: { token: string; email: string }) {
  const [e, ir, p] = useActionState(senhaAction.bind(null, token), undefined);
  return (
    <form action={ir}>
      <h2>Crie a sua senha</h2>
      <p className="text-ink-muted">Você entra com {email}.</p>
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
      <Campo id="senha" nome="Senha, 8 caracteres ou mais" type="password" minLength={8} autoComplete="new-password" />
      <Campo id="repete" nome="Repita a senha" type="password" minLength={8} autoComplete="new-password" />
      <Erro t={e?.erro} />
      <Button size="lg" disabled={p}>{p ? "Salvando" : "Salvar e entrar"}</Button>
    </form>
  );
}
