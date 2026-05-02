import pool from "@/lib/db";

export type StockQuote = {
  stockSymbol: string;
  currentPrice: number;
};

export async function GetStockQuote_DB(
  stockSymbol: string
): Promise<StockQuote | null> {
  const result = await pool.query(
    `
    SELECT *
    FROM GetStockQuote($1);
    `,
    [stockSymbol.toUpperCase()]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];

  return {
    stockSymbol: row.stock_symbol,
    currentPrice: Number(row.current_price),
  };
}

export type Candle = {
  candleDate: string;
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  closePrice: number;
  adjustedClosePrice: number | null;
  volume: number | null;
};

export async function GetCandles_DB(
  stockSymbol: string,
  numberOfCandles: number
): Promise<Candle[]> {
  const result = await pool.query(
    `
    SELECT *
    FROM GetCandles($1, $2);
    `,
    [stockSymbol.toUpperCase(), numberOfCandles]
  );

  // Map DB rows → clean JS objects
  const candles: Candle[] = result.rows.map((row) => ({
    candleDate: new Date(row.candle_date).toLocaleDateString("en-CA", { timeZone: "America/New_York" }),
    openPrice: Number(row.open_price),
    highPrice: Number(row.high_price),
    lowPrice: Number(row.low_price),
    closePrice: Number(row.close_price),
    adjustedClosePrice:
      row.adjusted_close_price !== null
        ? Number(row.adjusted_close_price)
        : null,
    volume: row.volume !== null ? Number(row.volume) : null,
  }));

  return candles;
}

export type StockWithCandles = {
  stock: StockQuote;
  candles: Candle[];
};

export async function GetStockAndCandles_DB(
  stockSymbol: string,
  numberOfCandles: number
): Promise<StockWithCandles | null> {
  const symbol = stockSymbol.toUpperCase();

  const stock = await GetStockQuote_DB(symbol);

  if (!stock) {
    return null;
  }

  const candles = await GetCandles_DB(symbol, numberOfCandles);

  return {
    stock,
    candles,
  };
}

export type PortfolioStock = {
  companyName: string;
  numberOfShares: number;
  purchasedPrice: number;
  profitLoss: number;
  profitLossPct: number;
  stockData: StockWithCandles | null;
};

export type PortfolioSummary = {
  TotalInvested: number;
  TotalPL: number;
  TotalPLPct: number;
};

export type UserPortfolio = {
  TotalInvested: number;
  TotalPL: number;
  TotalPLPct: number;
  positions: PortfolioStock[];
};

export async function GetPortfolioByUser_DB(
  userId: number
): Promise<UserPortfolio> {
  const positionsResult = await pool.query(
  `
  SELECT
    s.company_name,
    s.stock_symbol,
    p.number_of_shares,
    p.purchased_price,

    ROUND(
      ((s.current_price - p.purchased_price) * p.number_of_shares)::numeric,
      2
    ) AS profit_loss,

    ROUND(
      CASE
        WHEN (p.purchased_price * p.number_of_shares) = 0 THEN 0
        ELSE
          (
            ((s.current_price - p.purchased_price) * p.number_of_shares)
            / (p.purchased_price * p.number_of_shares)
          ) * 100
      END::numeric,
      2
    ) AS profit_loss_pct

  FROM positions p
  INNER JOIN stock s ON s.stock_id = p.stock_id
  WHERE p.user_id = $1
  ORDER BY s.stock_symbol;
  `,
  [userId]
);

const summaryResult = await pool.query(
  `
  SELECT
    ROUND(SUM(p.number_of_shares * p.purchased_price)::numeric, 2) AS total_invested,

    ROUND(SUM((s.current_price - p.purchased_price) * p.number_of_shares)::numeric, 2) AS total_pl,

    ROUND(
      CASE
        WHEN SUM(p.number_of_shares * p.purchased_price) = 0 THEN 0
        ELSE
          (
            SUM((s.current_price - p.purchased_price) * p.number_of_shares)
            / SUM(p.number_of_shares * p.purchased_price)
          ) * 100
      END::numeric,
      2
    ) AS total_pl_pct

  FROM positions p
  INNER JOIN stock s ON s.stock_id = p.stock_id
  WHERE p.user_id = $1;
  `,
  [userId]
);

  const portfolio: PortfolioStock[] = [];

  for (const row of positionsResult.rows) {
    const stockData = await GetStockAndCandles_DB(row.stock_symbol, 10);

    portfolio.push({
      companyName: row.company_name,
      numberOfShares: Number(row.number_of_shares),
      purchasedPrice: Number(row.purchased_price),
      profitLoss: Number(row.profit_loss),
      profitLossPct: Number(row.profit_loss_pct),
      stockData,
    });
  }

  const summaryRow = summaryResult.rows[0];

  return {
  TotalInvested: Number(summaryRow.total_invested ?? 0),
  TotalPL: Number(summaryRow.total_pl ?? 0),
  TotalPLPct: Number(summaryRow.total_pl_pct ?? 0),
  positions: portfolio,
};
}