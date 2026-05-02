import { NextResponse } from "next/server";

export async function GET() {
  const response = NextResponse.json({ message: "Session set" });

  response.cookies.set("session_code", "51981e05-086d-4fd1-9f13-0825e0f308f1", {
    httpOnly: true,
    path: "/",
  });

  return response;
}