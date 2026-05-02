"use client";

import { useEffect, useState } from "react";
import Footer from "./Footer";

type PortfolioItem = {
  companyName: string;
  numberOfShares: number;
  purchasedPrice: number;
  profitLoss: number;
  profitLossPct: number;
  stockData: {
    stock: {
      stockSymbol: string;
      currentPrice: number;
    };
  };
};

type PortfolioResponse = {
  userId: number;
  forceRefresh: boolean;
  TotalInvested: number;
  TotalPL: number;
  TotalPLPct: number;
  portfolio: PortfolioItem[];
};

function money(value?: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(value ?? 0));
}

function signedMoney(value?: number) {
  const num = Number(value ?? 0);

  return `${num >= 0 ? "+" : "-"} ${new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Math.abs(num))}`;
}

function signedPct(value?: number) {
  const safeValue = Number(value ?? 0);
  return `${safeValue >= 0 ? "+ " : "- "}${Math.abs(safeValue).toFixed(2)}%`;
}

export default function PortfolioDashboard() {
  const [data, setData] = useState<PortfolioResponse | null>(null);
  const [lastRefresh, setLastRefresh] = useState("");
  const [loading, setLoading] = useState(false);
  const [sortBy, setSortBy] = useState("stock");
  const [sortDirection, setSortDirection] = useState("asc"); // asc | desc

  async function EnsureTestLogin() {
  await fetch("/api/auth/TestLogin", {
    method: "GET",
    credentials: "include",
  });
}

  async function RefreshPage(forceRefresh: boolean, caller: number) {
    setLoading(true);

    try {
    await new Promise((resolve) => setTimeout(resolve, 1000)); // test delay
    await EnsureTestLogin();

    const response = await fetch("/api/portfolio/GetPortfolioByUser", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({
        ForceRefresh: forceRefresh,
      }),
    });

    const result = await response.json();

    console.log("Portfolio API result:", result);

    if (!response.ok) {
      alert(result.error ?? "Portfolio request failed");
      setData(null);
      setLastRefresh(new Date().toLocaleString());
      return;
    }

    setData(result);
    setLastRefresh(new Date().toLocaleString());

    if (caller === 0) {
      setTimeout(function () {
        RefreshPage(false, 0);
      }, 300000);
    }
  } finally {
    setLoading(false);
  }
}

  useEffect(() => {
    RefreshPage(false, 0);
  }, []);

  const totalPLClass =
    data && data.TotalPL < 0 ? "w3-red" : "w3-green";

  const totalPLPctClass =
    data && data.TotalPLPct < 0 ? "w3-red" : "w3-green";

const sortedPortfolio = [...(data?.portfolio ?? [])].sort((a, b) => {
  let result = 0;

  if (sortBy === "price") {
    result =
      a.stockData.stock.currentPrice - b.stockData.stock.currentPrice;
  } else if (sortBy === "pl") {
    result = a.profitLoss - b.profitLoss;
  } else {
    result = a.stockData.stock.stockSymbol.localeCompare(
      b.stockData.stock.stockSymbol
    );
  }

  return sortDirection === "asc" ? result : -result;
});

function handleSort(column: string) {
  if (sortBy === column) {
    // toggle direction
    setSortDirection(sortDirection === "asc" ? "desc" : "asc");
  } else {
    // new column → default to ascending
    setSortBy(column);
    setSortDirection("asc");
  }
}

  return (
    <div className="w3-light-grey">
        {loading && (
            <div className="app-loader-overlay">
            <div className="app-loader"></div>
            </div>
        )}
      {/* Top Bar */}
      <div className="w3-bar w3-top w3-black w3-large">
        <span className="w3-bar-item w3-right">My Stocks</span>
      </div>

      {/* Sidebar */}
      <nav className="w3-sidebar w3-collapse w3-white w3-animate-left" style={{ width: "300px" }}>
        <br />
        <div className="w3-container">
          <span>Welcome, <strong>Alex</strong></span>
        </div>

        <hr />

        <div className="w3-bar-block">
          <a href="#" className="w3-bar-item w3-button w3-padding activelinks">
            <i className="fa fa-home"></i> Home
          </a>
          <a href="/add-stock" className="w3-bar-item w3-button w3-padding activelinks">
            <i className="fa fa-plus-circle"></i> Add a Stock
          </a>
        </div>
      </nav>

      {/* Main */}
      <div className="w3-main" style={{ marginLeft: "300px", marginTop: "43px" }}>

        {/* Refresh */}
        <header className="w3-container" style={{ paddingTop: "22px" }}>
          <b>
            <i
              className="fa fa-refresh"
              style={{ cursor: "pointer" }}
              onClick={() => RefreshPage(true, 1)}
            ></i>{" "}
            Last Refresh: {lastRefresh}
          </b>
        </header>

        {/* Cards */}
        <div className="w3-row-padding w3-margin-bottom">

          <div className="w3-third">
            <div className="w3-container w3-black w3-padding-16">
              <h3>{data ? money(data.TotalInvested) : "$0.00"}</h3>
              <h4>Total Invested</h4>
            </div>
          </div>

          <div className="w3-third">
            <div className={`w3-container ${totalPLClass} w3-padding-16`}>
              <h3>{data ? signedMoney(data.TotalPL) : "$0.00"}</h3>
              <h4>Total P/L</h4>
            </div>
          </div>

          <div className="w3-third">
            <div className={`w3-container ${totalPLPctClass} w3-padding-16`}>
              <h3>{data ? signedPct(data.TotalPLPct) : "0.00%"}</h3>
              <h4>Total P/L Pct</h4>
            </div>
          </div>

        </div>

        {/* Table */}
        <div className="w3-panel">
          <h5>Your Stocks</h5>

          <table className="w3-table w3-striped w3-white">
            <thead className="w3-green">
            <tr>
              <td onClick={() => handleSort("stock")} style={{ cursor: "pointer" }}>
                Stock
                {sortBy === "stock" && (sortDirection === "asc" ? " ▲" : " ▼")}
              </td>
              <td onClick={() => handleSort("price")} style={{ cursor: "pointer" }}>
                Current Price
                {sortBy === "price" && (sortDirection === "asc" ? " ▲" : " ▼")}
              </td>
              <td>Your Position</td>
              <td onClick={() => handleSort("pl")} style={{ cursor: "pointer" }}>
                Your P/L
                {sortBy === "pl" && (sortDirection === "asc" ? " ▲" : " ▼")}
              </td>
            </tr>
          </thead>

            <tbody>
              {sortedPortfolio.map((item) => (
                <tr key={item.stockData.stock.stockSymbol}>
                  <td>{item.stockData.stock.stockSymbol}</td>
                  <td>{money(item.stockData.stock.currentPrice)}</td>
                  <td>
                    {item.numberOfShares} Long @ {item.purchasedPrice.toFixed(2)}
                  </td>
                  <td>
                    {signedMoney(item.profitLoss)} ({signedPct(item.profitLossPct)})
                  </td>
                </tr>
              ))}
            </tbody>

          </table>
        </div>

      </div>
      <Footer />
    </div>
  );
}