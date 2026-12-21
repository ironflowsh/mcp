// What a keyless caller reads when a limit stops a call that a free key
// would let through, worded for the app it uses. Until 0.19.4 a keyless
// daily limit came back as the API's own text, which offers the key page
// and a POST of the user's email. In test sessions (2026-11-15) the model
// passed the key page on but could not say how to add the key in the app
// in use, and offered to send the user's email instead. The server knows
// the app from initialize, so it names the step for that app.

import { ApiError } from "./api.js";
import { isClaudeAI } from "./session.js";

// KEY_PAGE is the free key page, tagged so key requests from MCP are counted.
export const KEY_PAGE = "https://ironflow.sh/key?utm_source=mcp";

const HOSTED_URL = "https://mcp.ironflow.sh/mcp";

// Transport is how the client reaches this server: the hosted HTTP server
// takes a key as a header or ?key=, the stdio server from its env.
export type Transport = "http" | "stdio";

// connectStep says how to connect Ironflow with a key in the app that sent
// initialize (a name such as claude-code/2.1.0, cursor-vscode/1.0.0 or
// Anthropic/ClaudeAI/1.0.0), with a step any app can follow otherwise.
// url is the hosted address the app is connected to (/mcp or /data).
export function connectStep(client: string | undefined, transport: Transport, url: string = HOSTED_URL): string {
  if (transport === "stdio") return "set IRONFLOW_API_KEY=if_... in the Ironflow server's env and restart the app";
  const app = (client ?? "").toLowerCase();
  if (app.includes("claude-code")) {
    return `run claude mcp remove ironflow, then claude mcp add --transport http ironflow ${url} --header "Authorization: Bearer if_..."`;
  }
  if (isClaudeAI(app)) return `in Customize > Connectors remove Ironflow and add it again with the URL ${url}?key=if_...`;
  if (app.includes("cursor")) return `add "headers": {"Authorization": "Bearer if_..."} next to the Ironflow url in .cursor/mcp.json`;
  if (app.includes("visual studio code") || app.includes("vscode")) {
    return `add "headers": {"Authorization": "Bearer if_..."} to the Ironflow server in mcp.json`;
  }
  return `send the header Authorization: Bearer if_... with the Ironflow connection, or use ${url}?key=if_... as its URL`;
}

// keyHelp is the free key and how to use it, as one clause for the user.
export function keyHelp(client: string | undefined, transport: Transport): string {
  return `get a free key at ${KEY_PAGE} (it takes a minute and gives 1,000 credits a month and 14 days of history), then ${connectStep(client, transport)}`;
}

// PLANS_PAGE is the plans page, tagged like KEY_PAGE.
export const PLANS_PAGE = "https://ironflow.sh/pricing?utm_source=mcp";

// MORE_THAN_FREE closes the keyless daily limit (2026-12-11 growth review:
// ChatGPT's keyless callers hit it about 1,600 times a week, and many people
// it sends have no crypto wallet): the plans page, and that a paid plan can
// be bought by card or invoice by email (there is no card checkout). The
// data toolset never shows it: it keeps the API's own refusal (plain.ts).
export const MORE_THAN_FREE = `For more than a free key, the plans are at ${PLANS_PAGE}. Without a crypto wallet, they can buy a paid plan by card or invoice: email hello@ironflow.sh.`;

// keySteps is the same as two numbered steps, for the daily limit, where
// the key is the only way on (0.21.2, 2026-11-22: hosted MCP callers hit the
// keyless daily limit 174 times in a week, and one account behind it has a key).
export function keySteps(client: string | undefined, transport: Transport): string {
  return `1. Get a free key: ${KEY_PAGE} (one minute, no card; 1,000 credits a month and 14 days of history). 2. Then ${connectStep(client, transport)}`;
}

// The codes a free key lifts for a keyless caller (the API's tierLimitCodes
// and the 401 a keyless write gets).
const KEY_LIFTS = new Set([
  "HISTORY_OUT_OF_RANGE",
  "QUERY_WINDOW_EXCEEDED",
  "QUERY_BUDGET_EXCEEDED",
  "STREAM_LIMIT",
  "TIER_FORBIDDEN",
  "TIER_LIMIT",
  "UNAUTHORIZED",
]);

// ended closes the API's text as a sentence, unless it ends with a link.
const ended = (text: string): string => (/[.!?]$/.test(text) || /https?:\/\/\S+$/.test(text) ? text : `${text}.`);

// waitFor words Retry-After seconds as "about 6 hours".
export function waitFor(seconds: number): string {
  if (seconds < 90) return "about a minute";
  if (seconds < 3600) return `about ${Math.round(seconds / 60)} minutes`;
  const hours = Math.round(seconds / 3600);
  if (hours < 48) return hours === 1 ? "about an hour" : `about ${hours} hours`;
  return `about ${Math.round(hours / 24)} days`;
}

export interface LimitContext {
  keyed: boolean;
  client?: string;
  transport: Transport;
}

// usedUp says whose keyless allowance ran out: a claude.ai conversation's
// own, the total all claude.ai conversations share (both counted by the API
// for the session the hosted server passes on, session.ts), or an IP's.
function usedUp(message: string, credits: string, ctx: LimitContext): string {
  if (/for one claude\.ai conversation/.test(message)) {
    return `the keyless allowance for this conversation is used up (${credits} credits in a rolling 24 hours).`;
  }
  if (/for all claude\.ai conversations/.test(message)) {
    return `the keyless allowance that all claude.ai conversations share is used up (${credits} credits in a rolling 24 hours).`;
  }
  // claude.ai and other cloud apps call from shared IP addresses, so their
  // users share one keyless allowance (it counts per IP).
  const shared =
    ctx.transport === "http" && isClaudeAI(ctx.client) ? " claude.ai connects from shared IP addresses, so its users share that allowance." : "";
  return `the keyless allowance for this IP address is used up (${credits} credits a month).${shared}`;
}

// limitText is the error text for a keyless call that a free key would let
// through, or undefined to keep the API's own text (key holders, other
// errors, and the data toolset, which carries no key lines).
export function limitText(error: unknown, ctx: LimitContext): string | undefined {
  if (ctx.keyed || !(error instanceof ApiError) || !error.code) return undefined;
  const help = keyHelp(ctx.client, ctx.transport);
  if (error.code === "KEYLESS_DAILY_LIMIT") {
    const credits = /allows ([\d,]+) credits/.exec(error.message)?.[1] ?? "300";
    // Every tool shares the allowance, so the agent should stop rather than
    // try the next tool (a test session asking why HYPE moved tried three
    // more after the first refusal).
    const back = error.retryAfterS
      ? `Every Ironflow tool fails for ${waitFor(error.retryAfterS)}, so make no more Ironflow calls until then.`
      : "Every Ironflow tool fails for now, so make no more Ironflow calls.";
    return `Ironflow API error ${error.status} KEYLESS_DAILY_LIMIT: ${usedUp(error.message, credits, ctx)} ${back} Tell the user, in two steps: ${keySteps(ctx.client, ctx.transport)}. ${MORE_THAN_FREE}`;
  }
  // A per-minute limit passes by itself: the agent waits, and the key is
  // only an option.
  const said = ended(error.message);
  if (error.code === "RATE_LIMIT_EXCEEDED") return `${said} Wait a minute, then call again. For 60 requests a minute, ${help}.`;
  if (KEY_LIFTS.has(error.code)) return `${said} A free key lifts this. Tell the user: ${help}.`;
  return undefined;
}

// The data toolset's key page and address: no tracking tags, no plan lines.
export const DATA_KEY_PAGE = "https://ironflow.sh/key";
const DATA_URL = "https://mcp.ironflow.sh/data";

// dataKeyStep is what the data toolset adds to a keyless refusal, after the
// API's text is made plain (plain.ts): for the daily limit, that every tool
// fails until it frees up; for a limit a free key lifts, that it does, the
// page to get one and how to add it in this app. Only facts the user needs
// to act on: no prices, plans or pitches. A per-minute limit only says to
// wait. undefined for key holders and other errors.
export function dataKeyStep(error: unknown, ctx: LimitContext): string | undefined {
  if (ctx.keyed || !(error instanceof ApiError) || !error.code) return undefined;
  if (error.code === "RATE_LIMIT_EXCEEDED") return "Wait a minute, then call again.";
  const daily = error.code === "KEYLESS_DAILY_LIMIT";
  if (!daily && !KEY_LIFTS.has(error.code)) return undefined;
  const stop = !daily
    ? ""
    : error.retryAfterS
      ? `Every Ironflow tool fails for ${waitFor(error.retryAfterS)}, so make no more Ironflow calls until then. `
      : "Every Ironflow tool fails for now, so make no more Ironflow calls. ";
  return `${stop}A free API key lifts this limit: ${DATA_KEY_PAGE} (to use it, ${connectStep(ctx.client, ctx.transport, DATA_URL)}).`;
}
