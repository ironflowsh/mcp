import { describe, expect, it } from "vitest";

import { plainError, plainResult, plainSchema, plainText } from "./plain.js";

// Notices and errors as the API words them (solar, November 2026).
const KEYLESS_DELAY =
  'Without a key, liquidations and trades run 60 s behind live. A free key reads them live, no card: https://ironflow.sh/key, or POST https://api.ironflow.sh/v1/keys with {"email": "you@example.com"}.';
const MAP_SAMPLE =
  "Keyless sample: the 10 largest levels within 10% of mark. A free key returns every level out to 50%: https://ironflow.sh/key?utm_source=api";
const LEVELS_SAMPLE =
  "Keyless sample: the 10 busiest price levels in the last 24 hours. A free key returns every level and 14 days of history: https://ironflow.sh/key?utm_source=api. These are past liquidations; for where open positions would be liquidated next, GET /v1/liquidations/map?market=...";
const DAILY_LIMIT =
  'Error: Ironflow API error 402 KEYLESS_DAILY_LIMIT: keyless access allows 100 credits per rolling 24 hours from one IP; the next call is allowed in 3 h 20 min (Retry-After). A read costs 1 credit, analytics 5, SQL 10 and a stream 1 a minute: https://docs.ironflow.sh/concepts/rate-limits. Get a free key for 1,000 credits a day, 60 requests per minute and 14 days of history, and send it as "Authorization: Bearer if_...": https://ironflow.sh/key?utm_source=api, or POST https://api.ironflow.sh/v1/keys with {"email": "you@example.com"} (the key is emailed to that address, never returned, so a person has to open the email). Instead of polling, the live stream pushes each row as it lands for 1 credit a minute: GET https://api.ironflow.sh/v1/liquidations/stream';
const DAILY_QUOTA =
  "Error: Ironflow API error 429 DAILY_QUOTA_EXCEEDED: This call costs 5 credits, and this account (free plan, all its keys together) has 3 of its 1,000 credits left for today. They come back at 00:00 UTC (Retry-After). A read costs 1 credit, analytics 5, SQL 10 and a stream 1 a minute: https://docs.ironflow.sh/concepts/rate-limits. Explorer has 25,000 credits a day and no monthly cap, 49 USDC per 30 days: https://ironflow.sh/upgrade?plan=explorer. Calls paid one by one with x402 cost no credits and keep working: send them to the same path under https://api.ironflow.sh/x402/v1/, https://docs.ironflow.sh/guides/pay-per-call Retry after 3600 s.";
const FOUNDING =
  "Founding member: Explorer limits for 19 USDC per 30 days, price kept while you renew, first 50 accounts: https://ironflow.sh/upgrade?utm_source=api&plan=founding";
const X402 =
  "Agents with a USDC wallet on Base can also pay per call with x402, from $0.001, with no key: https://docs.ironflow.sh/guides/pay-per-call.";

describe("plainText", () => {
  it("keeps text that sells nothing exactly as written", () => {
    const text = "Market \"BTC\" was read as BTC-PERP. HIP-3 builder perps and HYPE/USDC spot are covered; $10k orders count.";
    expect(plainText(text)).toBe(text);
    expect(plainText("")).toBe("");
  });

  it("drops the key sign-up sentence and keeps the fact before it", () => {
    expect(plainText(KEYLESS_DELAY)).toBe("Without a key, liquidations and trades run 60 s behind live.");
    expect(plainText(MAP_SAMPLE)).toBe("Keyless sample: the 10 largest levels within 10% of mark.");
    expect(plainText(LEVELS_SAMPLE)).toBe(
      "Keyless sample: the 10 busiest price levels in the last 24 hours. These are past liquidations; for where open positions would be liquidated next, GET /v1/liquidations/map?market=..."
    );
  });

  it("drops a selling clause between semicolons and keeps the rest of its sentence", () => {
    expect(plainText("Keyless: last 24 hours, 5 s per query; a free key from https://ironflow.sh/key gives 30 days of history.")).toBe(
      "Keyless: last 24 hours, 5 s per query."
    );
    expect(plainText("Days covered (keyless: 1); absent when served by the Builder endpoint")).toBe("Days covered (keyless: 1)");
  });

  it("drops plan offers, upgrades and x402 pay-per-call", () => {
    expect(plainText(FOUNDING)).toBe("");
    expect(plainText(X402)).toBe("");
    expect(plainText(`Rows are capped at 1,000. ${X402}`)).toBe("Rows are capped at 1,000.");
    expect(plainText("Upgrade to lift this limit. Use a narrower window.")).toBe("Use a narrower window.");
  });
});

describe("plainText, data caveats only", () => {
  it("drops prices, Pro and tracked links", () => {
    expect(plainText("Real-time liquidation streams, the liquidation map and SQL history: Explorer $49/mo ($39/mo yearly): https://ironflow.sh/upgrade?utm_source=api&plan=explorer")).toBe("");
    expect(plainText("Flow Ahead is an Ironflow Edge signal. Rows are delayed 15 minutes.")).toBe("Rows are delayed 15 minutes.");
    expect(plainText("Pro covers every fill since 25 May 2025. Data starts at 2026-11-25T00:00:00Z.")).toBe("Data starts at 2026-11-25T00:00:00Z.");
    expect(plainText("Dedicated nodes from 1,250 USD per month: https://ironflow.sh/nodes")).toBe("");
  });

  it("drops pitches for the live streams and the free datasets, with the question that leads into them", () => {
    expect(
      plainText(
        "Without a key, trades run 60 s behind live. Backfilling? Every trade since 3 October 2026 is a free Parquet file per UTC day: https://huggingface.co/datasets/ironflow/hyperliquid-trades?utm_source=api"
      )
    ).toBe("Without a key, trades run 60 s behind live.");
    expect(
      plainText("Use a narrower window. Polling? Move from to the last row's time after each answer, or open GET https://api.ironflow.sh/v1/trades/stream once.")
    ).toBe("Use a narrower window.");
  });

  it("keeps a question that is not followed by a pitch", () => {
    expect(plainText("Market \"BTC\" was read as BTC-PERP. Did you mean ETH? ETH-PERP has 3 rows.")).toBe("Market \"BTC\" was read as BTC-PERP. Did you mean ETH? ETH-PERP has 3 rows.");
  });

  it("keeps a clause's capital letter when the clause before it goes", () => {
    expect(plainText("A free key gives 30 days; history is 1 day without one.")).toBe("History is 1 day without one.");
  });
});

describe("plainError", () => {
  it("keeps the refusal and its timing, without the key offer", () => {
    expect(plainError(DAILY_LIMIT)).toBe(
      "Error: Ironflow API error 402 KEYLESS_DAILY_LIMIT: keyless access allows 100 credits per rolling 24 hours from one IP; the next call is allowed in 3 h 20 min (Retry-After). A read costs 1 credit, analytics 5, SQL 10 and a stream 1 a minute: https://docs.ironflow.sh/concepts/rate-limits."
    );
  });

  it("keeps a key's credits left and when they come back, without the plan and x402 offers", () => {
    expect(plainError(DAILY_QUOTA)).toBe(
      "Error: Ironflow API error 429 DAILY_QUOTA_EXCEEDED: This call costs 5 credits, and this account (free plan, all its keys together) has 3 of its 1,000 credits left for today. They come back at 00:00 UTC (Retry-After). A read costs 1 credit, analytics 5, SQL 10 and a stream 1 a minute: https://docs.ironflow.sh/concepts/rate-limits. Retry after 3600 s."
    );
  });

  it("keeps the status and code when every sentence sells", () => {
    expect(plainError(`Error: Ironflow API error 403 TIER_FORBIDDEN: ${FOUNDING}`)).toBe("Error: Ironflow API error 403 TIER_FORBIDDEN.");
    expect(plainError(X402)).toBe("Error: the request was refused.");
  });
});

describe("plainSchema", () => {
  it("makes every description plain and drops one left empty", () => {
    const schema = {
      type: "object",
      description: "Vaults. A free key gives 30 days: https://ironflow.sh/key",
      properties: {
        days: { description: "Days covered (keyless: 1); absent when served by the Builder endpoint" },
        plan: { description: "Explorer and Builder limits" },
        market: { type: "string", description: "Display symbol, e.g. BTC-PERP" },
      },
    };
    expect(plainSchema(schema)).toEqual({
      type: "object",
      description: "Vaults.",
      properties: {
        days: { description: "Days covered (keyless: 1)" },
        plan: {},
        market: { type: "string", description: "Display symbol, e.g. BTC-PERP" },
      },
    });
  });
});

describe("plainResult", () => {
  it("makes the notice plain and drops plan offers, leaving the data alone", () => {
    const result = {
      notice: MAP_SAMPLE,
      upgrade: { plan: "explorer", price_usdc: 49 },
      get_key: { how: "POST https://api.ironflow.sh/v1/keys" },
      levels: [{ name: "Builder vault", px: "70000" }],
    };
    expect(plainResult("get_liquidation_map", result)).toEqual({
      notice: "Keyless sample: the 10 largest levels within 10% of mark.",
      levels: [{ name: "Builder vault", px: "70000" }],
    });
    expect(result.upgrade).toBeDefined();
  });

  it("drops a notice with nothing left, and describe_data's plan table", () => {
    const result = { notice: FOUNDING, limits: { history_days: 1 }, tiers: [{ tier: "explorer" }] };
    expect(plainResult("describe_data", result)).toEqual({ limits: { history_days: 1 } });
    expect(plainResult("run_query", { tiers: [] })).toEqual({ tiers: [] });
  });
});

describe("card or invoice line", () => {
  // The API's agent line (solar internal/api agent_note.go, 2026-12-11)
  // says "paid plan", so the data toolset drops it with the other offers.
  it("is dropped from the data toolset's text", () => {
    const text =
      "Keyless access allows 100 credits per rolling 24 hours. Without a crypto wallet, they can buy a paid plan by card or invoice: email hello@ironflow.sh.";
    expect(plainText(text)).toBe("Keyless access allows 100 credits per rolling 24 hours.");
  });

  it("keeps the source line of a keyless result", () => {
    expect(plainText("Data: Ironflow, ironflow.sh")).toBe("Data: Ironflow, ironflow.sh");
  });
});
