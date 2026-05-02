import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type CandleOutcome = {
  Stock: string;
  Action: "Added" | "Updated" | "Skipped";
  CandleDate: string;
};

function isAuthorized(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  return authHeader === `Bearer ${process.env.CRON_BEARER_TOKEN}`;
}

function unixToDateOnly(unixSeconds: number) {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
}

async function getYahooCandles(symbol: string) {
  const url =
    `https://yh-finance.p.rapidapi.com/stock/v3/get-chart` +
    `?interval=1d` +
    `&symbol=${encodeURIComponent(symbol)}` +
    `&range=1mo` +
    `&region=US` +
    `&includePrePost=false` +
    `&includeAdjustedClose=true` +
    `&events=capitalGain%2Cdiv%2Csplit`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      "x-rapidapi-host": "yh-finance.p.rapidapi.com",
      "x-rapidapi-key": process.env.RAPIDAPI_KEY!,
    },
  });

  if (!response.ok) {
    throw new Error(`RapidAPI candle request failed for ${symbol}`);
  }

  return response.json();
}

function getEasternNowParts() {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date());

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

function canManipulateCandle(candleDate: string) {
  const easternNow = getEasternNowParts();

  // Only protect today's candle before market open.
  // Older candles can still be updated/skipped normally.
  if (candleDate !== easternNow.date) {
    return true;
  }

  const minutesAfterMidnight = easternNow.hour * 60 + easternNow.minute;
  const marketOpen = 9 * 60 + 30;
  const latestAllowed = 23 * 60 + 59;

  return (
    minutesAfterMidnight >= marketOpen &&
    minutesAfterMidnight <= latestAllowed
  );
}

async function UpsertCandlesByDate_DB(
  symbol: string,
  high: number | null,
  low: number | null,
  open: number | null,
  close: number | null,
  candleDate: string
): Promise<CandleOutcome> {
  try {
    if (!canManipulateCandle(candleDate)) {
      return {
        Stock: symbol,
        Action: "Skipped",
        CandleDate: candleDate,
      };
    }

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

    return {
      Stock: symbol,
      Action: result.rows[0]?.action ?? "Skipped",
      CandleDate: candleDate,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown candle upsert error";

    throw new Error(
      `UpsertCandlesByDate_DB failed for ${symbol} on ${candleDate}: ${message}`
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const outcomes: CandleOutcome[] = [];

  const stocksResult = await pool.query(`
    SELECT stock_symbol
    FROM stock
    WHERE is_active = true
    ORDER BY stock_symbol;
  `);

  for (const stock of stocksResult.rows) {
    const symbol = stock.stock_symbol;

    const yahooData = await getYahooCandles(symbol);

    const chart = yahooData?.chart?.result?.[0];
    const timestamps: number[] = chart?.timestamp ?? [];
    const quote = chart?.indicators?.quote?.[0];

    const highs = quote?.high ?? [];
    const lows = quote?.low ?? [];
    const opens = quote?.open ?? [];
    const closes = quote?.close ?? [];

    for (let i = 0; i < timestamps.length; i++) {
      const candleDate = unixToDateOnly(timestamps[i]);

      const outcome = await UpsertCandlesByDate_DB(
        symbol,
        highs[i] ?? null,
        lows[i] ?? null,
        opens[i] ?? null,
        closes[i] ?? null,
        candleDate
      );

      outcomes.push(outcome);
    }
  }

  const summary = {
  Added: 0,
  Updated: 0,
  Skipped: 0,
  Error: 0,
};

for (let o of outcomes) {
  if (o.Action === "Added") summary.Added++;
  else if (o.Action === "Updated") summary.Updated++;
  else if (o.Action === "Skipped") summary.Skipped++;
  else summary.Error++;
}

  return NextResponse.json({
  summary,
  outcome: outcomes,
});
}