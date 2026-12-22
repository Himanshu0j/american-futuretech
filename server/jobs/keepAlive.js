/**
 * Self keep-alive ping.
 *
 * Hostinger stops the Node app when it sees no request for 300 seconds
 * ("lsnode: no request in 300 seconds, exit."). The next visitor then pays the
 * cold start — boot + DB connect + first settings read — which is 2–10 seconds
 * of "website bhut slow" on every first visit after a quiet period.
 *
 * The request must arrive through the platform's public proxy: Hostinger's
 * idle timer only counts requests that come from outside (a ping to
 * 127.0.0.1 kept the process busy but the app still exited with
 * "no request in 300 seconds"). So this pings the public site origin's
 * /api/health — stateless and read-only, no database write.
 *
 * Guards:
 *   KEEP_ALIVE_ENABLED=false   turn it off
 *   NODE_ENV !== production    off in local dev (nodemon restarts, tests)
 */

const https = require('https');
const http = require('http');
const { resolveSiteOrigin } = require('../config/site');

const DEFAULT_INTERVAL_MS = 2 * 60 * 1000;
const START_DELAY_MS = 30 * 1000;

let keepAliveStatus = { armed: false, intervalMinutes: null, lastPingAt: null, lastOkAt: null, failures: 0 };

const getKeepAliveStatus = () => ({ ...keepAliveStatus });

const startKeepAlive = () => {
  if (process.env.KEEP_ALIVE_ENABLED === 'false') {
    keepAliveStatus = { ...keepAliveStatus, armed: false };
    return null;
  }
  if (process.env.NODE_ENV !== 'production') return null;
  if (process.env.VERCEL) return null;

  const configured = Number(process.env.KEEP_ALIVE_INTERVAL_MS);
  const intervalMs = Number.isFinite(configured) && configured >= 60 * 1000 ? configured : DEFAULT_INTERVAL_MS;
  const origin = resolveSiteOrigin();
  const target = new URL('/api/health', origin);
  const client = target.protocol === 'http:' ? http : https;

  const ping = () => {
    const req = client.get(target, { timeout: 20000 }, (res) => {
      res.resume();
      keepAliveStatus.lastPingAt = new Date().toISOString();
      if (res.statusCode >= 200 && res.statusCode < 400) {
        keepAliveStatus.lastOkAt = keepAliveStatus.lastPingAt;
      } else {
        keepAliveStatus.failures += 1;
      }
    });
    req.on('timeout', () => req.destroy(new Error('keep-alive timeout')));
    req.on('error', () => {
      keepAliveStatus.lastPingAt = new Date().toISOString();
      keepAliveStatus.failures += 1;
    });
  };

  const startTimer = setTimeout(ping, START_DELAY_MS);
  const intervalTimer = setInterval(ping, intervalMs);
  if (typeof startTimer.unref === 'function') startTimer.unref();
  if (typeof intervalTimer.unref === 'function') intervalTimer.unref();

  keepAliveStatus = {
    armed: true,
    intervalMinutes: Math.round(intervalMs / 60000),
    lastPingAt: null,
    lastOkAt: null,
    failures: 0,
  };
  console.log(`[Keep Alive] armed — pinging ${target.href} every ${Math.round(intervalMs / 60000)} min`);

  return {
    stop() {
      clearTimeout(startTimer);
      clearInterval(intervalTimer);
      keepAliveStatus = { ...keepAliveStatus, armed: false };
    },
  };
};

module.exports = { startKeepAlive, getKeepAliveStatus };
