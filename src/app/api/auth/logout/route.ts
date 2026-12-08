import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSessionCookieName } from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  const cookieName = getSessionCookieName(req.headers.get("host"));
  const { searchParams } = new URL(req.url);
  const next = searchParams.get("next") || "/login";

  try {
    const token = req.cookies.get(cookieName)?.value;
    if (token) {
      await prisma.session.deleteMany({
        where: { sessionToken: token },
      });
    }
  } catch {
    // Ignore error
  }

  const redirectUrl = new URL(next, req.url);
  const res = NextResponse.redirect(redirectUrl);

  res.cookies.set(cookieName, "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
  res.cookies.delete(cookieName);

  return res;
}

export async function POST(req: NextRequest) {
  const cookieName = getSessionCookieName(req.headers.get("host"));

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(cookieName)?.value;

    if (token) {
      await prisma.session.deleteMany({
        where: { sessionToken: token },
      });
    }

    const res = NextResponse.json({ success: true });
    res.cookies.set(cookieName, "", {
      httpOnly: true,
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });
    res.cookies.delete(cookieName);
    return res;
  } catch {
    const res = NextResponse.json({ success: true });
    res.cookies.set(cookieName, "", {
      httpOnly: true,
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });
    res.cookies.delete(cookieName);
    return res;
  }
}
