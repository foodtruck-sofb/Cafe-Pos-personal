export function buildCspHeader(opts: {
  nonce: string;
  isDev: boolean;
  allowSameOriginFrame: boolean;
}): string {
  const frameAncestors = opts.allowSameOriginFrame ? "'self'" : "'none'";
  const scriptSrc = [
    "'self'",
    `'nonce-${opts.nonce}'`,
    "'strict-dynamic'",
    "https://checkout.razorpay.com",
    opts.isDev ? "'unsafe-eval'" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const connectSrc = [
    "'self'",
    "https://api.razorpay.com",
    "https://lumberjack.razorpay.com",
    opts.isDev ? "ws: wss:" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "media-src 'self' blob: data: https:",
    "font-src 'self' data:",
    "worker-src 'self'",
    `connect-src ${connectSrc}`,
    "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://maps.google.com https://www.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
    opts.isDev ? "" : "upgrade-insecure-requests",
  ].filter(Boolean);

  return directives.join("; ");
}
