import { NextRequest, NextResponse } from "next/server";
import { GetUserFromSession_DB } from "@/lib/db/user";
import { GetPortfolioByUser_DB } from "@/lib/db/stock";

function getSessionCode(req: NextRequest): string | null {
  const cookieSession = req.cookies.get("session_code")?.value;

  if (cookieSession) {
    return cookieSession;
  }

  const authHeader = req.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.replace("Bearer ", "").trim();
  }

  return null;
}

async function callInternalCronEndpoint(
  req: NextRequest,
  endpointPath: string
) {
  const protocol = req.headers.get("x-forwarded-proto") ?? "http";
  const host = req.headers.get("host");

  const url = `${protocol}://${host}${endpointPath}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.CRON_BEARER_TOKEN}`,
    },
  });

  if (!response.ok) {
    throw new Error(`${endpointPath} failed with status ${response.status}`);
  }

  return response.json();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const forceRefresh = Boolean(body.ForceRefresh);

    const sessionCode = getSessionCode(req);

    if (!sessionCode) {
      return NextResponse.json(
        { error: "Missing session code" },
        { status: 401 }
      );
    }

    const user = await GetUserFromSession_DB(sessionCode);

    if (forceRefresh) {
  await callInternalCronEndpoint(req, "/api/cron/GetQuotesFromYahoo");
  await callInternalCronEndpoint(req, "/api/cron/ManageCandles");
}

    const portfolio = await GetPortfolioByUser_DB(user.userId);

    return NextResponse.json({
      userId: user.userId,
      forceRefresh,
      TotalInvested: portfolio.TotalInvested,
      TotalPL: portfolio.TotalPL,
      TotalPLPct: portfolio.TotalPLPct,
      portfolio: portfolio.positions,
    });

  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected portfolio error";

    if (message.includes("Session Expired")) {
      return NextResponse.json(
        { error: "Session Expired" },
        { status: 401 }
      );
    }

    if (message.includes("Invalid Session")) {
      return NextResponse.json(
        { error: "Invalid Session" },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}