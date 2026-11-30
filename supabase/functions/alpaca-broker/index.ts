// Alpaca Broker API integration (sandbox)
// Docs: https://docs.alpaca.markets/reference/broker-api
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.47.12";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

const ALPACA_KEY = Deno.env.get('ALPACA_BROKER_API_KEY') ?? '';
const ALPACA_SECRET = Deno.env.get('ALPACA_BROKER_API_SECRET') ?? '';
const ALPACA_BASE = (Deno.env.get('ALPACA_BROKER_BASE_URL') ?? 'https://broker-api.sandbox.alpaca.markets').replace(/\/+$/, '');
const IS_SANDBOX = ALPACA_BASE.includes('sandbox');
const OAUTH_TOKEN_URL = IS_SANDBOX
  ? 'https://authx.sandbox.alpaca.markets/v1/oauth2/token'
  : 'https://authx.alpaca.markets/v1/oauth2/token';
const MARKET_DATA_BASE = IS_SANDBOX
  ? 'https://data.sandbox.alpaca.markets'
  : 'https://data.alpaca.markets';

let oauthToken: { token: string; expires: number } | null = null;
let oauthUnavailable = false;

function basicAuthHeader() {
  const token = btoa(`${ALPACA_KEY}:${ALPACA_SECRET}`);
  return `Basic ${token}`;
}

async function getAccessToken() {
  if (oauthUnavailable) throw new Error('OAuth client_credentials unavailable for current Alpaca credentials');
  if (oauthToken && oauthToken.expires > Date.now() + 30_000) return oauthToken.token;
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: ALPACA_KEY,
    client_secret: ALPACA_SECRET,
  });
  const res = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json',
    },
    body: body.toString(),
  });
  const text = await res.text();
  let payload: any = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = { raw: text }; }
  if (!res.ok || !payload?.access_token) {
    if (text.includes('invalid_client')) oauthUnavailable = true;
    throw new Error(`Alpaca token ${res.status}: ${typeof payload === 'string' ? payload : JSON.stringify(payload)}`);
  }
  oauthUnavailable = false;
  oauthToken = { token: payload.access_token, expires: Date.now() + Number(payload.expires_in ?? 900) * 1000 };
  return oauthToken.token;
}

async function alpacaFetch(path: string, init: RequestInit = {}) {
  const attempts: Array<{ name: string; headers: Record<string, string> }> = [];
  try {
    const accessToken = await getAccessToken();
    attempts.push({
      name: 'bearer',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });
  } catch {
    oauthToken = null;
  }
  attempts.push({
    name: 'basic',
    headers: {
      'Authorization': basicAuthHeader(),
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    },
  });

  let lastError: Error | null = null;
  for (const attempt of attempts) {
    const res = await fetch(`${ALPACA_BASE}${path}`, {
      ...init,
      headers: {
        ...attempt.headers,
        ...(init.headers ?? {}),
      },
    });
    const text = await res.text();
    let body: any = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    if (res.ok) return body;
    if (res.status === 401 || res.status === 403) oauthToken = null;
    lastError = new Error(`Alpaca ${res.status} via ${attempt.name}: ${typeof body === 'string' ? body : JSON.stringify(body)}`);
  }

  throw lastError ?? new Error('Alpaca request failed');
}

async function alpacaMarketDataFetch(path: string, init: RequestInit = {}) {
  const attempts: Array<{ name: string; headers: Record<string, string> }> = [];
  try {
    const accessToken = await getAccessToken();
    attempts.push({
      name: 'bearer',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });
  } catch {
    oauthToken = null;
  }
  attempts.push({
    name: 'apca',
    headers: {
      'APCA-API-KEY-ID': ALPACA_KEY,
      'APCA-API-SECRET-KEY': ALPACA_SECRET,
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    },
  });

  let lastError: Error | null = null;
  for (const attempt of attempts) {
    const res = await fetch(`${MARKET_DATA_BASE}${path}`, {
      ...init,
      headers: {
        ...attempt.headers,
        ...(init.headers ?? {}),
      },
    });
    const text = await res.text();
    let body: any = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    if (res.ok) return body;
    if (res.status === 401 || res.status === 403) oauthToken = null;
    lastError = new Error(`Alpaca market data ${res.status} via ${attempt.name}: ${typeof body === 'string' ? body : JSON.stringify(body)}`);
  }

  throw lastError ?? new Error('Alpaca market data request failed');
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    if (!ALPACA_KEY || !ALPACA_SECRET) {
      return jsonResponse({ error: 'Alpaca Broker credentials not configured' }, 500);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return jsonResponse({ error: 'Unauthorized' }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const adminClient = createClient(supabaseUrl, serviceKey);

    const { data: userData, error: authErr } = await userClient.auth.getUser();
    if (authErr || !userData?.user) return jsonResponse({ error: 'Invalid token' }, 401);
    const userId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const action: string = body.action ?? '';

    // Helper: get or fetch the user's linked alpaca account row
    async function getLinkedAccount() {
      const { data } = await adminClient
        .from('trading_accounts')
        .select('id, alpaca_account_id, alpaca_account_status, alpaca_account_number, account_type, balance')
        .eq('user_id', userId)
        .not('alpaca_account_id', 'is', null)
        .maybeSingle();
      return data;
    }

    switch (action) {
      case 'create_account': {
        // Onboard end-user as Alpaca sub-account.
        // Required fields per Alpaca Broker API.
        const { contact, identity, disclosures, agreements } = body;
        if (!contact || !identity || !disclosures || !agreements) {
          return jsonResponse({ error: 'Missing required onboarding fields (contact, identity, disclosures, agreements)' }, 400);
        }
        const created = await alpacaFetch('/v1/accounts', {
          method: 'POST',
          body: JSON.stringify({ contact, identity, disclosures, agreements, enabled_assets: ['us_equity', 'crypto'] }),
        });

        // Persist link on user's existing trading account, or create a "live" trading_account row.
        const { data: existing } = await adminClient
          .from('trading_accounts')
          .select('id')
          .eq('user_id', userId)
          .neq('account_type', 'demo')
          .maybeSingle();

        if (existing) {
          const { error: linkErr } = await adminClient.from('trading_accounts')
            .update({
              alpaca_account_id: created.id,
              alpaca_account_status: created.status,
              alpaca_account_number: created.account_number,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existing.id);
          if (linkErr) {
            return jsonResponse({ error: `Alpaca account created (${created.id}) but linking failed: ${linkErr.message}` }, 500);
          }
        } else {
          // trading_accounts.account_number is NOT NULL — it must carry the
          // Alpaca account number or this insert fails (silently, before the
          // error surfacing below was added) and the account never links.
          const { error: linkErr } = await adminClient.from('trading_accounts').insert({
            user_id: userId,
            account_type: 'live',
            account_name: 'Alpaca Live',
            account_number: created.account_number,
            currency: 'USD',
            balance: 0,
            available_balance: 0,
            is_active: true,
            alpaca_account_id: created.id,
            alpaca_account_status: created.status,
            alpaca_account_number: created.account_number,
          });
          if (linkErr) {
            return jsonResponse({ error: `Alpaca account created (${created.id}) but linking failed: ${linkErr.message}` }, 500);
          }
        }

        return jsonResponse({ ok: true, alpaca_account: created });
      }

      case 'get_account': {
        const linked = await getLinkedAccount();
        if (!linked?.alpaca_account_id) return jsonResponse({ ok: true, linked: false });

        const account = await alpacaFetch(`/v1/trading/accounts/${linked.alpaca_account_id}/account`);
        // Sync balance back to local trading_accounts
        const cash = Number(account.cash ?? 0);
        const buyingPower = Number(account.buying_power ?? cash);
        await adminClient.from('trading_accounts')
          .update({
            balance: cash,
            available_balance: buyingPower,
            alpaca_account_status: account.status,
            updated_at: new Date().toISOString(),
          })
          .eq('id', linked.id);
        return jsonResponse({ ok: true, linked: true, account });
      }

      case 'get_positions': {
        const linked = await getLinkedAccount();
        if (!linked?.alpaca_account_id) return jsonResponse({ ok: true, linked: false, positions: [] });
        const positions = await alpacaFetch(`/v1/trading/accounts/${linked.alpaca_account_id}/positions`);
        return jsonResponse({ ok: true, linked: true, positions });
      }

      case 'get_orders': {
        const linked = await getLinkedAccount();
        if (!linked?.alpaca_account_id) return jsonResponse({ ok: true, linked: false, orders: [] });
        const status = body.status ?? 'all';
        const limit = Math.min(Number(body.limit ?? 50), 500);
        const orders = await alpacaFetch(
          `/v1/trading/accounts/${linked.alpaca_account_id}/orders?status=${encodeURIComponent(status)}&limit=${limit}`,
        );
        // F-17: the local mirror is written once at placement and otherwise
        // went stale (filled orders stayed 'pending'). Sync it from this
        // read-back — Alpaca is the source of truth — so order history in
        // the app agrees with the venue. Same status translation as
        // place_order (the local CHECK only accepts
        // pending/filled/cancelled/rejected/partial).
        for (const o of (orders ?? [])) {
          const localStatus =
            o.status === 'filled' ? 'filled'
            : o.status === 'partially_filled' ? 'partial'
            : o.status === 'canceled' || o.status === 'cancelled' ? 'cancelled'
            : o.status === 'rejected' ? 'rejected'
            : 'pending';
          await adminClient.from('orders').update({
            status: localStatus,
            filled_quantity: o.filled_qty != null ? Number(o.filled_qty) : undefined,
            average_fill_price: o.filled_avg_price != null ? Number(o.filled_avg_price) : undefined,
            updated_at: new Date().toISOString(),
          }).eq('alpaca_order_id', o.id).eq('user_id', userId);
        }
        return jsonResponse({ ok: true, linked: true, orders });
      }

      case 'get_portfolio_history': {
        // F-12: real balance history from the broker (the client used to
        // return an empty series, so Home showed a flat line). Broker
        // portfolio-history endpoint; period 1D/1W/1M/3M/1A maps to Alpaca
        // periods, timeframe to the matching bar size.
        const linked = await getLinkedAccount();
        if (!linked?.alpaca_account_id) return jsonResponse({ ok: true, linked: false, history: { timestamp: [], equity: [], profit_loss: [], profit_loss_pct: [], base_value: 0, timeframe: '1D' } });
        const period = String(body.period ?? '1M');
        const tfByPeriod: Record<string, string> = { '1D': '5Min', '1W': '15Min', '1M': '1D', '3M': '1D', '1A': '1D' };
        const history = await alpacaFetch(
          `/v1/trading/accounts/${linked.alpaca_account_id}/portfolio/history?period=${encodeURIComponent(period)}&timeframe=${encodeURIComponent(tfByPeriod[period] ?? '1D')}`,
        );
        return jsonResponse({ ok: true, linked: true, history });
      }

      case 'place_order': {
        const linked = await getLinkedAccount();
        if (!linked?.alpaca_account_id) return jsonResponse({ error: 'No linked Alpaca account' }, 400);

        const { symbol, qty, side, type = 'market', time_in_force = 'day', limit_price, stop_price } = body;
        if (!symbol || !qty || !side) return jsonResponse({ error: 'symbol, qty and side are required' }, 400);

        const payload: Record<string, unknown> = {
          symbol,
          qty: String(qty),
          side,
          type,
          time_in_force,
        };
        if (limit_price != null) payload.limit_price = String(limit_price);
        if (stop_price != null) payload.stop_price = String(stop_price);

        const order = await alpacaFetch(
          `/v1/trading/accounts/${linked.alpaca_account_id}/orders`,
          { method: 'POST', body: JSON.stringify(payload) },
        );

        // Mirror the order locally for the UI. The local orders table only
        // accepts pending/filled/cancelled/rejected/partial, so Alpaca's
        // status vocabulary must be translated — inserting raw Alpaca
        // statuses ('pending_new', 'accepted', 'canceled', ...) violates
        // the CHECK constraint and the mirror silently never landed.
        const localStatus =
          order.status === 'filled' ? 'filled'
          : order.status === 'partially_filled' ? 'partial'
          : order.status === 'canceled' || order.status === 'cancelled' ? 'cancelled'
          : order.status === 'rejected' ? 'rejected'
          : 'pending';
        await adminClient.from('orders').insert({
          user_id: userId,
          symbol,
          order_type: type,
          side,
          quantity: Number(qty),
          limit_price: limit_price != null ? Number(limit_price) : null,
          stop_price: stop_price != null ? Number(stop_price) : null,
          time_in_force,
          status: localStatus,
          alpaca_order_id: order.id,
          broker: 'alpaca',
        });

        return jsonResponse({ ok: true, order });
      }

      case 'cancel_order': {
        const linked = await getLinkedAccount();
        if (!linked?.alpaca_account_id) return jsonResponse({ error: 'No linked Alpaca account' }, 400);
        const { order_id } = body;
        if (!order_id) return jsonResponse({ error: 'order_id required' }, 400);
        await alpacaFetch(
          `/v1/trading/accounts/${linked.alpaca_account_id}/orders/${order_id}`,
          { method: 'DELETE' },
        );
        await adminClient.from('orders').update({ status: 'cancelled' }).eq('alpaca_order_id', order_id);
        return jsonResponse({ ok: true });
      }

      case 'get_quote': {
        const { symbol } = body;
        if (!symbol) return jsonResponse({ error: 'symbol required' }, 400);
        // F-01: crypto symbols route to the crypto endpoint. The stocks
        // endpoint 404s for BTCUSD ("no quote found for BTCUSD"), which made
        // every amount-first crypto market buy un-sizable. Crypto pairs are
        // BASE/USD (e.g. BTCUSD, BTC/USD); anything else stays on stocks.
        const raw = String(symbol).toUpperCase().replace(/\//g, '');
        const CRYPTO_BASES = new Set(['AAVE','ALGO','APE','AVAX','BAT','BCH','BTC','CRV','DOGE','DOT','ETH','GRT','LINK','LTC','MKR','NEAR','PAXG','PEPE','SHIB','SOL','SUSHI','UNI','USDC','XRP','XTZ','YFI']);
        const isCrypto = raw.endsWith('USD') && CRYPTO_BASES.has(raw.slice(0, -3));
        if (isCrypto) {
          const pair = `${raw.slice(0, -3)}/USD`;
          const data = await alpacaMarketDataFetch(
            `/v2/crypto/${encodeURIComponent(pair)}/quotes/latest`,
          );
          return jsonResponse({ ok: true, quote: data });
        }
        const data = await alpacaMarketDataFetch(
          `/v2/stocks/${encodeURIComponent(symbol)}/quotes/latest?feed=iex`,
        );
        return jsonResponse({ ok: true, quote: data });
      }

      case 'create_ach_relationship': {
        const linked = await getLinkedAccount();
        if (!linked?.alpaca_account_id) return jsonResponse({ error: 'No linked Alpaca account' }, 400);
        const { account_owner_name, bank_account_type, bank_account_number, bank_routing_number } = body;
        const ach = await alpacaFetch(
          `/v1/accounts/${linked.alpaca_account_id}/ach_relationships`,
          { method: 'POST', body: JSON.stringify({ account_owner_name, bank_account_type, bank_account_number, bank_routing_number }) },
        );
        return jsonResponse({ ok: true, ach });
      }

      case 'create_transfer': {
        const linked = await getLinkedAccount();
        if (!linked?.alpaca_account_id) return jsonResponse({ error: 'No linked Alpaca account' }, 400);
        const { relationship_id, amount, direction = 'INCOMING' } = body;
        const transfer = await alpacaFetch(
          `/v1/accounts/${linked.alpaca_account_id}/transfers`,
          { method: 'POST', body: JSON.stringify({ transfer_type: 'ach', relationship_id, amount: String(amount), direction }) },
        );
        return jsonResponse({ ok: true, transfer });
      }

      default:
        return jsonResponse({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (err) {
    console.error('alpaca-broker error:', err);
    const message = err instanceof Error ? err.message : 'Unknown error';
    return jsonResponse({ error: message }, 500);
  }
});
