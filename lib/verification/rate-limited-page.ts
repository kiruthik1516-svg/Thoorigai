import { brand } from '@/lib/brand'

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

/**
 * The page a visitor sees when the per-IP limit on credential pages is reached. The proxy returns it directly
 * (status 429), so it is plain HTML: inline style attributes (allowed by the CSP's style-src-attr), no scripts,
 * and only same-origin assets.
 */
export function rateLimitedPageHtml(retryAfterSeconds: number): string {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds))
  const wait = seconds >= 60 ? 'a minute' : seconds === 1 ? '1 second' : `${seconds} seconds`
  const name = escapeHtml(brand.displayName)
  const email = escapeHtml(brand.supportEmail)

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Please wait a moment | ${name}</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;flex-direction:column;background:#f4f6f5;color:#0f172a;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">
<header style="background:#fff;border-bottom:1px solid rgba(0,0,0,.05)">
<div style="max-width:64rem;margin:0 auto;padding:14px 20px;display:flex;align-items:center;gap:10px">
<img src="${escapeHtml(brand.logoPath)}" alt="" width="32" height="32" style="border-radius:8px;object-fit:contain">
<strong style="font-size:14px">${name}</strong>
</div>
</header>
<main style="flex:1;padding:48px 20px">
<div style="max-width:36rem;margin:0 auto;background:#fff;border:1px solid rgba(0,0,0,.05);border-radius:26px;padding:40px 28px">
<h1 style="margin:0;font-size:24px;letter-spacing:-.01em">Please wait a moment</h1>
<p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#64748b">Too many credentials were checked from this network in a short time. Try again in ${wait}. This says nothing about whether a credential is valid.</p>
<p style="margin:18px 0 0;font-size:12px;color:#64748b">Still stuck? Write to <a href="mailto:${email}" style="color:#0f172a">${email}</a>.</p>
</div>
</main>
</body>
</html>`
}
