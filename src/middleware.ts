import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE = "cockpit_session";
const PUBLIC_PATHS = ["/login", "/convite", "/sair/"];
// manter igual a ADMIN_ONLY_PATHS em src/lib/auth.ts
const ADMIN_ONLY_PATHS = ["/erp"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/api/health") ||
    // protegida pelo CRON_SECRET, não pela sessão
    pathname.startsWith("/api/cron") ||
    // formulário do site de Pedro Santos (entrada pública de leads)
    pathname.startsWith("/api/leads") ||
    // resultados do envio (assinados pela plataforma) e descadastro de um clique
    pathname.startsWith("/api/email/webhook/") ||
    pathname.startsWith("/api/email/sair/") ||
    // conector MCP do Claude: protegido pelo MCP_SECRET no caminho
    pathname.startsWith("/api/mcp/") ||
    // descoberta de OAuth do cliente MCP: responde 404 em vez de mandar ao login
    pathname.startsWith("/.well-known/")
  ) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token && process.env.AUTH_SECRET) {
    try {
      const { payload } = await jwtVerify(
        token,
        new TextEncoder().encode(process.env.AUTH_SECRET)
      );
      if (
        payload.role === "colaborador" &&
        ADMIN_ONLY_PATHS.some((p) => pathname.startsWith(p))
      ) {
        return NextResponse.redirect(new URL("/", req.url));
      }
      return NextResponse.next();
    } catch {
      // token inválido → login
    }
  }

  const loginUrl = new URL("/login", req.url);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
