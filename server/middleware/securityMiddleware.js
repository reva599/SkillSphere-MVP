const WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;
const MAX_REQUESTS = Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 600;
const buckets = new Map();

const securityHeaders = (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  next();
};

const rateLimiter = (req, res, next) => {
  const now = Date.now();
  const key = `${req.ip}:${req.path.split("/").slice(0, 3).join("/")}`;
  const record = buckets.get(key) || { count: 0, resetAt: now + WINDOW_MS };

  if (record.resetAt <= now) {
    record.count = 0;
    record.resetAt = now + WINDOW_MS;
  }

  record.count += 1;
  buckets.set(key, record);

  res.setHeader("X-RateLimit-Limit", String(MAX_REQUESTS));
  res.setHeader("X-RateLimit-Remaining", String(Math.max(MAX_REQUESTS - record.count, 0)));
  res.setHeader("X-RateLimit-Reset", String(Math.ceil(record.resetAt / 1000)));

  if (record.count > MAX_REQUESTS) {
    return res.status(429).json({
      success: false,
      message: "Too many requests. Try again shortly.",
    });
  }

  return next();
};

const sanitizeValue = (value) => {
  if (typeof value === "string") {
    return value.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "").replace(/javascript:/gi, "");
  }

  if (Array.isArray(value)) return value.map(sanitizeValue);

  if (value && typeof value === "object") {
    Object.keys(value).forEach((key) => {
      if (key.startsWith("$") || key.includes(".")) {
        delete value[key];
        return;
      }
      value[key] = sanitizeValue(value[key]);
    });
  }

  return value;
};

const sanitizeRequest = (req, res, next) => {
  req.body = sanitizeValue(req.body);
  req.query = sanitizeValue(req.query);
  req.params = sanitizeValue(req.params);
  next();
};

module.exports = {
  rateLimiter,
  sanitizeRequest,
  securityHeaders,
};
