"""
Daily EOD market data refresher for data/site-data.json.
- Updates closing price (CMP) and return % for all Open FY26 equity trades.
- Updates closing price (CMP) and 52-week High/Low ranges for all listed IPOs.
- Recalculates unrealized profit % for Holding IPOs; keeps realized Exited prices locked.
Runs automatically via GitHub Actions every weekday at 4:30 PM IST (11:00 UTC).
"""
import json
import math
from datetime import datetime, timezone, timedelta
from pathlib import Path

try:
    import yfinance as yf
except ImportError:
    raise SystemExit("Install yfinance first: pip install yfinance")

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "site-data.json"
IST = timezone(timedelta(hours=5, minutes=30))


def fetch_history(symbol: str, bse_code: str = None, period: str = "5d"):
    """Try NSE (.NS) first, then BSE (.BO), then BSE scrip code (.BO)."""
    candidates = []
    clean = (symbol or "").strip().upper()
    if clean:
        if "." in clean:
            candidates.append(clean)
        else:
            candidates.extend([f"{clean}.NS", f"{clean}.BO"])
    if bse_code:
        bse_clean = str(bse_code).strip()
        if bse_clean:
            candidates.append(f"{bse_clean}.BO")

    for sym in candidates:
        try:
            hist = yf.Ticker(sym).history(period=period)
            if hist is not None and not hist.empty:
                return hist
        except Exception:
            continue
    return None


def refresh():
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    now_ist = datetime.now(IST)
    today_label = now_ist.strftime("%d %b %Y")
    trades_updated = 0
    ipos_updated = 0

    # 1. Update EOD closing price & return % for Open FY26 equity trades
    for trade in data.get("trades", []):
        if str(trade.get("status", "")).strip().lower() != "open":
            continue
        ticker = trade.get("nseTicker") or trade.get("symbol")
        if not ticker:
            continue
        hist = fetch_history(ticker, trade.get("bseCode"), period="5d")
        if hist is None or hist.empty:
            continue
        try:
            close_val = float(hist["Close"].dropna().iloc[-1])
            if not math.isfinite(close_val) or close_val <= 0:
                continue
            close_rounded = round(close_val, 2)
            trade["currentOrExitPrice"] = close_rounded
            entry = float(trade.get("entryPrice") or 0)
            if entry > 0:
                trade["returnPct"] = round(((close_rounded - entry) / entry) * 100.0, 2)
            trade["priceUpdated"] = today_label
            trades_updated += 1
        except Exception:
            continue

    # 2. Refresh daily EOD CMP and 52-week ranges for all listed IPOs
    for ipo in data.get("ipos", []):
        ticker = ipo.get("nseTicker")
        bse_code = ipo.get("bseCode")
        if not ticker and not bse_code:
            continue
        hist = fetch_history(ticker, bse_code, period="1y")
        if hist is None or hist.empty:
            continue
        try:
            close_val = float(hist["Close"].dropna().iloc[-1])
            low = float(hist["Low"].dropna().min())
            high = float(hist["High"].dropna().max())
            if math.isfinite(close_val) and close_val > 0:
                ipo["cmp"] = round(close_val, 2)
                if ipo.get("allotted") and ipo.get("exitPrice") is None:
                    ipo_p = float(ipo.get("ipoPrice") or 0)
                    if ipo_p > 0:
                        ipo["profitPct"] = round(((ipo["cmp"] - ipo_p) / ipo_p) * 100.0, 2)
            if math.isfinite(low) and math.isfinite(high) and low > 0 and high > 0:
                ipo["range52w"] = f"₹{low:,.2f} - ₹{high:,.2f}"
            ipo["rangeUpdated"] = today_label
            ipos_updated += 1
        except Exception:
            continue

    if trades_updated > 0 or ipos_updated > 0:
        data["marketUpdatedAt"] = f"{today_label} (EOD)"
        DATA_PATH.write_text(
            json.dumps(data, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )

    print(
        f"EOD refresh ({today_label}): updated {trades_updated} open equity CMPs "
        f"and {ipos_updated} IPO CMPs/52-week ranges."
    )


if __name__ == "__main__":
    refresh()
