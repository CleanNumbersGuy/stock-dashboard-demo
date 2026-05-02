import pool from "@/lib/db";

import { NextRequest, NextResponse } from "next/server";

type YahooQuote = {
  symbol?: string;
  shortName?: string;
  longName?: string;
  regularMarketPrice?: number;
  regularMarketDayHigh?: number;
  regularMarketDayLow?: number;
  regularMarketOpen?: number;
  regularMarketPreviousClose?: number;
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const symbolsParam = searchParams.get("symbols");
  const dbTest = await pool.query("SELECT NOW()");
    console.log("DB TIME:", dbTest.rows);

  if (!symbolsParam) {
    return NextResponse.json(
      { error: "symbols query param is required" },
      { status: 400 }
    );
  }

  const symbols = symbolsParam
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .join(",");

  const url =
    `https://yh-finance.p.rapidapi.com/market/v2/get-quotes` +
    `?region=US&symbols=${encodeURIComponent(symbols)}`;

  const yahooResponse = await fetch(url, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      "x-rapidapi-host": "yh-finance.p.rapidapi.com",
      "x-rapidapi-key": process.env.RAPIDAPI_KEY!,
    },
  });

  if (!yahooResponse.ok) {
    return NextResponse.json(
      {
        error: "Yahoo/RapidAPI request failed",
        status: yahooResponse.status,
      },
      { status: 502 }
    );
  }

  const yahooData = await yahooResponse.json();

  const quotes: YahooQuote[] = yahooData?.quoteResponse?.result ?? [];

  const result = quotes.map((q) => ({
    stockSymbol: q.symbol,
    companyName: q.shortName ?? q.longName ?? q.symbol,
    currentPrice: q.regularMarketPrice,
    dailyHigh: q.regularMarketDayHigh,
    dailyLow: q.regularMarketDayLow,
    dailyOpen: q.regularMarketOpen,
    dailyClose: q.regularMarketPreviousClose,
  }));

  return NextResponse.json(result);
}