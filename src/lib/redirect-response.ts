import { NextResponse } from "next/server";

export const redirectTo = (path: string) =>
  new NextResponse(null, { status: 307, headers: { Location: path } });
