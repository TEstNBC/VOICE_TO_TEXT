import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getCaseForUser } from "@/lib/cases";

export async function GET(request, context) {
  // Trong Next.js 16, context.params là Promise nên cần await
  const { id } = await context.params;
  const user = await getSessionUser(request.headers);
  const result = getCaseForUser(user, id);
  return NextResponse.json(result.body, { status: result.status });
}
