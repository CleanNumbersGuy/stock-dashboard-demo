"use client";

import { useState } from "react";
import Footer from "./Footer";

type StockPreview = {
  stockSymbol: string;
  companyName: string;
  currentPrice: number;
};

function money(value?: number) {
  return `$${Number(value ?? 0).toFixed(2)}`;
}

export default function AddStockPage() {
  const [stockSymbol, setStockSymbol] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [currentPrice, setCurrentPrice] = useState("");
  const [alertBelow, setAlertBelow] = useState("");
  const [alertAbove, setAlertAbove] = useState("");
  const [shares, setShares] = useState("0");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [loading, setLoading] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  async function LookupStock() {
    const symbol = stockSymbol.trim().toUpperCase();

    if (!symbol) {
      setCompanyName("please add symbol above");
      setCurrentPrice("please add symbol above");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`/api/stocks/preview?symbols=${symbol}`);
      const result: StockPreview[] = await response.json();

      if (!response.ok || result.length === 0) {
        setCompanyName("invalid entry above");
        setCurrentPrice("invalid entry above");
        return;
      }

      setCompanyName(result[0].companyName);
      setCurrentPrice(money(result[0].currentPrice));
    } finally {
      setLoading(false);
    }
  }

  function SubmitDemo() {
    if (!stockSymbol.trim()) {
      alert("Stock is required.");
      return;
    }

    if (!companyName.trim() || companyName.includes("invalid")) {
      alert("Company Name is missing. Please enter a valid stock symbol first.");
      return;
    }

    if (!currentPrice.trim() || currentPrice.includes("invalid")) {
      alert("Current Price is missing. Please enter a valid stock symbol first.");
      return;
    }

    if (shares.trim() === "" || isNaN(Number(shares))) {
      alert("Number of shares must be a number.");
      return;
    }

    if (purchasePrice.trim() === "" || isNaN(Number(purchasePrice))) {
      alert("Purchasing price must be a number.");
      return;
    }

    if (alertBelow.trim() !== "" && isNaN(Number(alertBelow))) {
      alert("Alert below must be a number.");
      return;
    }

    if (alertAbove.trim() !== "" && isNaN(Number(alertAbove))) {
      alert("Alert above must be a number.");
      return;
    }

    setShowSubmitModal(true);
  }

  return (
    <div className="w3-light-grey">
      {loading && (
        <div className="app-loader-overlay">
          <div className="app-loader"></div>
        </div>
      )}

      {showSubmitModal && (
        <div className="app-demo-modal-overlay">
          <div className="app-demo-modal-content">
            <button
              className="app-demo-modal-close"
              onClick={() => setShowSubmitModal(false)}
            >
              &times;
            </button>

            <h3>
              Thanks for participating! <i className="fa fa-smile-o"></i>
            </h3>

            <p>
              This demo is used to display features and capabilities to potential
              clients, business partners, and employers. To learn more about what
              I can do for you, feel free to contact me at abrakson@hotmail.com or{" "}
              <a
                href="https://www.linkedin.com/in/robertabrakson/"
                target="_blank"
              >
                linkedin.com/in/robertabrakson!
              </a>
            </p>
          </div>
        </div>
      )}

      <div className="w3-bar w3-top w3-black w3-large">
        <a href="/">
          <span className="w3-bar-item w3-right">My Stocks</span>
        </a>
      </div>

      <nav
        className="w3-sidebar w3-collapse w3-white w3-animate-left"
        style={{ width: "300px" }}
      >
        <br />

        <div className="w3-container">
          <strong>Alex</strong>
        </div>

        <hr />

        

        <div className="w3-bar-block">
          <a href="/" className="w3-bar-item w3-button w3-padding activelinks">
            <i className="fa fa-home fa-fw"></i>&nbsp; Home
          </a>

          <a
            href="/add-stock"
            className="w3-bar-item w3-button w3-padding activelinks">
            <i className="fa fa-plus-circle fa-fw"></i>&nbsp; Add a Stock
          </a>

          
        </div>
      </nav>

      <div className="w3-main" style={{ marginLeft: "300px", marginTop: "43px" }}>
        <h2 className="w3-container">Add a Stock</h2>

        <form>
          <table id="tblAddFields" className="add-stock-table">
            <tbody>
              <tr>
                <td>Stock</td>
                <td>
                  <input
                    type="text"
                    value={stockSymbol}
                    onChange={(e) => setStockSymbol(e.target.value)}
                    onBlur={LookupStock}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        LookupStock();
                      }
                    }}
                  />
                </td>
              </tr>

              <tr>
                <td>Company Name</td>
                <td>
                  <input type="text" value={companyName} disabled />
                </td>
              </tr>

              <tr>
                <td>Current Price</td>
                <td>
                  <input type="text" value={currentPrice} disabled />
                </td>
              </tr>

              <tr>
                <td>Alert me when price is &lt;=</td>
                <td>
                  <input
                    type="text"
                    value={alertBelow}
                    onChange={(e) => setAlertBelow(e.target.value)}
                  />
                </td>
              </tr>

              <tr>
                <td>Alert me when price is &gt;=</td>
                <td>
                  <input
                    type="text"
                    value={alertAbove}
                    onChange={(e) => setAlertAbove(e.target.value)}
                  />
                </td>
              </tr>

              <tr>
                <td>Number of shares purchased</td>
                <td>
                  <input
                    type="text"
                    value={shares}
                    onChange={(e) => setShares(e.target.value)}
                    placeholder="0"
                  />
                </td>
              </tr>

              <tr>
                <td>Purchasing price</td>
                <td>
                  <input
                    type="text"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    placeholder="$0.00"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </form>

        <button className="finishbuttons" onClick={SubmitDemo}>
          Submit
        </button>
      </div>
      <Footer />
    </div>
  );
}