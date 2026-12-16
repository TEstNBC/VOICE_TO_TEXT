import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { listCasesForUser } from "@/lib/cases";

export async function GET(request) {
  const user = await getSessionUser(request.headers);
  const result = listCasesForUser(user);
  return NextResponse.json(result.body, { status: result.status });
}
