import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { parseParticipantRoster } from "@/lib/certificates/roster-parser";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a participant document (CSV, Excel, PDF, or TXT)." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await parseParticipantRoster(buffer, file.name);

    return NextResponse.json({
      fileName: file.name,
      ...result,
    });
  } catch (err: unknown) {
    console.error("Roster parse error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to parse participant document" },
      { status: 500 }
    );
  }
}
