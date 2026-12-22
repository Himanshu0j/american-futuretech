/**
 * Self keep-alive ping.
 *
 * Hostinger stops the Node app when it sees no request for 300 seconds
 * ("lsnode: no request in 300 seconds, exit."). The next visitor then pays the
 * cold start — boot + DB connect + first settings read — which is 2–10 seconds
 * of "website bhut slow" on every first visit after a quiet period.
 *
 * A tiny request to our own /api/health every 2 minutes keeps the app warm.
 * It is stateless and read-only, costs almost nothing, and the public health
 * route does no database write.
 *
 * Guards:
 *   KEEP_ALIVE_ENABLED=false   turn it off
 *   NODE_ENV !== production    off in local dev (nodemon restarts, tests)
 */

const http = require('http');

const DEFAULT_INTERVAL_MS = 2 * 60 * 1000;
const START_DELAY_MS = 30 * 1000;

let keepAliveStatus = { armed: false, intervalMinutes: null, lastPingAt: null, lastOkAt: null, failures: 0 };

const getKeepAliveStatus = () => ({ ...keepAliveStatus });

const startKeepAlive = (port) => {
  if (process.env.KEEP_ALIVE_ENABLED === 'false') {
    keepAliveStatus = { ...keepAliveStatus, armed: false };
    return null;
  }
  if (process.env.NODE_ENV !== 'production') return null;
  if (process.env.VERCEL) return null;

  const configured = Number(process.env.KEEP_ALIVE_INTERVAL_MS);
  const intervalMs = Number.isFinite(configured) && configured >= 60 * 1000 ? configured : DEFAULT_INTERVAL_MS;
  const targetPort = Number(port) || Number(process.env.PORT) || 5000;

  const ping = () => {
    const req = http.get(
      { host: '127.0.0.1', port: targetPort, path: '/api/health', timeout: 15000 },
      (res) => {
        res.resume();
        keepAliveStatus.lastPingAt = new Date().toISOString();
        if (res.statusCode >= 200 && res.statusCode < 400) {
          keepAliveStatus.lastOkAt = keepAliveStatus.lastPingAt;
        } else {
          keepAliveStatus.failures += 1;
        }
      },
    );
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
  console.log(`[Keep Alive] armed — pinging /api/health on port ${targetPort} every ${Math.round(intervalMs / 60000)} min`);

  return {
    stop() {
      clearTimeout(startTimer);
      clearInterval(intervalTimer);
      keepAliveStatus = { ...keepAliveStatus, armed: false };
    },
  };
};

module.exports = { startKeepAlive, getKeepAliveStatus };
