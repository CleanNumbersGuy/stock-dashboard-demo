import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type QuoteOutcome = {
  Stock: string;
  QuoteAction: string;
  CandleAction: string;
  CandleDate: string;
};

function isAuthorized(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  return authHeader === `Bearer ${process.env.CRON_BEARER_TOKEN}`;
}

function getTodayDateOnly() {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "America/New_York",
  });
}

async function UpdateQuote_DB(symbol: string, currentPrice: number) {
  await pool.query(
    `
    UPDATE stock
    SET current_price = $1,
        date_updated = NOW()
    WHERE stock_symbol = $2;
    `,
    [currentPrice, symbol]
  );

  return "Updated";
}

async function UpsertCandlesByDate_DB(
  symbol: string,
  high: number | null,
  low: number | null,
  open: number | null,
  close: number | null,
  candleDate: string
) {
  const result = await pool.query(
    `
    WITH target_stock AS (
      SELECT stock_id
      FROM stock
      WHERE stock_symbol = $1
    ),
    incoming AS (
      SELECT
        $2::date AS candle_date,
        ROUND($3::numeric, 6) AS high_price,
        ROUND($4::numeric, 6) AS low_price,
        ROUND($5::numeric, 6) AS open_price,
        ROUND($6::numeric, 6) AS close_price
    ),
    existing AS (
      SELECT c.*
      FROM candle c
      JOIN target_stock s ON s.stock_id = c.stock_id
      JOIN incoming i ON i.candle_date = c.candle_date
    ),
    updated AS (
      UPDATE candle c
      SET
        high_price = i.high_price,
        low_price = i.low_price,
        open_price = i.open_price,
        close_price = i.close_price,
        date_updated = NOW()
      FROM target_stock s, incoming i
      WHERE c.stock_id = s.stock_id
        AND c.candle_date = i.candle_date
        AND (
          c.high_price IS DISTINCT FROM i.high_price OR
          c.low_price IS DISTINCT FROM i.low_price OR
          c.open_price IS DISTINCT FROM i.open_price OR
          c.close_price IS DISTINCT FROM i.close_price
        )
      RETURNING 'Updated' AS action
    ),
    inserted AS (
      INSERT INTO candle (
        stock_id,
        candle_date,
        high_price,
        low_price,
        open_price,
        close_price,
        date_added,
        date_updated
      )
      SELECT
        s.stock_id,
        i.candle_date,
        i.high_price,
        i.low_price,
        i.open_price,
        i.close_price,
        NOW(),
        NOW()
      FROM target_stock s, incoming i
      WHERE NOT EXISTS (SELECT 1 FROM existing)
      RETURNING 'Added' AS action
    )
    SELECT action FROM updated
    UNION ALL
    SELECT action FROM inserted
    UNION ALL
    SELECT 'Skipped' AS action
    WHERE NOT EXISTS (SELECT 1 FROM updated)
      AND NOT EXISTS (SELECT 1 FROM inserted);
    `,
    [symbol, candleDate, high, low, open, close]
  );

  return result.rows[0]?.action ?? "Skipped";
}

async function getQuotesFromRapidApi(symbols: string) {
  const url =
    `https://yh-finance.p.rapidapi.com/market/v2/get-quotes` +
    `?region=US&symbols=${encodeURIComponent(symbols)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      "x-rapidapi-host": "yh-finance.p.rapidapi.com",
      "x-rapidapi-key": process.env.RAPIDAPI_KEY!,
    },
  });

  if (!response.ok) {
    throw new Error(`RapidAPI quote request failed: ${response.status}`);
  }

  return response.json();
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stocksResult = await pool.query(`
    SELECT stock_symbol
    FROM stock
    WHERE is_active = true
    ORDER BY stock_symbol;
  `);

  const symbols = stocksResult.rows.map((row) => row.stock_symbol).join(",");

  if (!symbols) {
    return NextResponse.json({
      summary: "0 stocks updated",
      outcome: [],
    });
  }

  const yahooData = await getQuotesFromRapidApi(symbols);
  const quotes = yahooData?.quoteResponse?.result ?? [];

  const outcomes: QuoteOutcome[] = [];
  const today = getTodayDateOnly();

  for (const quote of quotes) {
    const symbol = quote.symbol;
    const currentPrice = quote.regularMarketPrice;
    const high = quote.regularMarketDayHigh;
    const low = quote.regularMarketDayLow;
    const open = quote.regularMarketOpen;

    let quoteAction = "Skipped";
    let candleAction = "Skipped";

    try {
      quoteAction = await UpdateQuote_DB(symbol, currentPrice);

      candleAction = await UpsertCandlesByDate_DB(
        symbol,
        high ?? null,
        low ?? null,
        open ?? null,
        currentPrice ?? null,
        today
      );
    } catch (error) {
      quoteAction = "Error";
      candleAction = "Error";
    }

    outcomes.push({
      Stock: symbol,
      QuoteAction: quoteAction,
      CandleAction: candleAction,
      CandleDate: today,
    });
  }

  return NextResponse.json({
    summary: `${outcomes.length} stocks updated`,
    outcome: outcomes,
  });
}