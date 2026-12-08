import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // Retire cross-portal SSO transfers. Portal sessions are host-scoped and
  // users must authenticate separately on each workspace.
  return NextResponse.redirect(new URL("/login", req.url));
}

