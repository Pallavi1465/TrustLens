import net from 'node:net';
import * as cheerio from 'cheerio';
import { safeFetch, isPrivateIp, TLS_ERROR_CODES } from './safeFetch.js';

const SUSPICIOUS_TLDS = ['zip', 'mov', 'xyz', 'top', 'tk', 'ml', 'ga', 'cf', 'gq', 'click', 'country', 'work', 'loan', 'rest', 'icu', 'buzz', 'cam', 'support'];
const URL_SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'cutt.ly', 'rb.gy', 'buff.ly', 'shorturl.at', 'tiny.cc'];
const PHISHING_WORDS = ['login', 'signin', 'verify', 'verification', 'secure', 'account', 'update', 'banking', 'confirm', 'wallet', 'password', 'unlock', 'suspended', 'prize', 'bonus', 'free-gift', 'reward'];
const BRANDS = ['paypal', 'google', 'apple', 'microsoft', 'amazon', 'facebook', 'instagram', 'whatsapp', 'netflix', 'flipkart', 'paytm', 'phonepe', 'sbi', 'hdfc', 'icici', 'axisbank'];
// Common two-part public suffixes so "example.co.in" is treated as the registered domain
const TWO_PART_SUFFIXES = ['co.in', 'co.uk', 'org.in', 'net.in', 'gov.in', 'ac.in', 'edu.in', 'com.au', 'co.jp', 'com.br', 'org.uk', 'ac.uk'];

export function getRegisteredDomain(hostname) {
  const parts = hostname.split('.');
  if (parts.length <= 2) return hostname;
  const lastTwo = parts.slice(-2).join('.');
  if (TWO_PART_SUFFIXES.includes(lastTwo)) return parts.slice(-3).join('.');
  return lastTwo;
}

function indicator(id, label, status, detail, points = 0) {
  return { id, label, status, detail, points };
}

/** Checks that only look at the URL text itself (no network needed). */
export function analyzeUrlStructure(url) {
  const results = [];
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const isIp = net.isIP(host) !== 0;
  const fullUrl = url.href;

  results.push(indicator('format', 'Valid URL format', 'pass', 'The URL is correctly formatted.'));

  if (url.protocol === 'https:') {
    results.push(indicator('https', 'HTTPS encryption', 'pass', 'The URL uses HTTPS, so data sent to the site is encrypted in transit. (HTTPS alone does not prove a site is trustworthy.)'));
  } else {
    results.push(indicator('https', 'HTTPS encryption', 'fail', 'The URL uses plain HTTP. Anything you type (passwords, card details) can be read or modified by others on the network.', 20));
  }

  if (isIp) {
    const priv = isPrivateIp(host);
    results.push(indicator('ip-host', 'Domain name instead of IP address', 'fail', `The link uses a raw IP address (${host})${priv ? ' on a private/local network' : ''}. Legitimate public websites almost always use a domain name.`, 25));
  } else {
    results.push(indicator('ip-host', 'Domain name instead of IP address', 'pass', 'The site uses a domain name.'));
  }

  if (!isIp) {
    const registered = getRegisteredDomain(host);
    const subdomainPart = host.slice(0, Math.max(0, host.length - registered.length - 1));
    const subCount = subdomainPart ? subdomainPart.split('.').length : 0;
    if (subCount >= 4) {
      results.push(indicator('subdomains', 'Number of subdomains', 'fail', `The domain has ${subCount} subdomain levels. Attackers often stack subdomains to hide the real domain (${registered}).`, 15));
    } else if (subCount === 3) {
      results.push(indicator('subdomains', 'Number of subdomains', 'warn', `The domain has ${subCount} subdomain levels. Make sure the real domain (${registered}) is the one you expect.`, 8));
    } else {
      results.push(indicator('subdomains', 'Number of subdomains', 'pass', `Normal domain structure. Registered domain: ${registered}.`));
    }

    // Brand impersonation: brand name appears but the real domain belongs to someone else
    const brandLabel = registered.split('.')[0];
    const impersonated = BRANDS.find((b) => host.includes(b) && brandLabel !== b);
    if (impersonated) {
      results.push(indicator('brand', 'Brand impersonation', 'fail', `The address mentions "${impersonated}" but the actual domain is ${registered}. This is a common phishing trick.`, 20));
    }

    if (host.split('.').some((label) => label.startsWith('xn--'))) {
      results.push(indicator('punycode', 'Look-alike characters (punycode)', 'fail', 'The domain uses international characters (punycode "xn--"). These can be used to imitate real domains, e.g. "аpple.com" with a Cyrillic "а".', 20));
    }

    const hyphens = (registered.match(/-/g) || []).length;
    if (hyphens >= 3) {
      results.push(indicator('hyphens', 'Excessive hyphens', 'warn', `The domain contains ${hyphens} hyphens. Phishing domains often look like "secure-login-bank-update.com".`, 10));
    }

    const digits = (registered.split('.')[0].match(/\d/g) || []).length;
    if (digits >= 4) {
      results.push(indicator('digits', 'Many digits in domain', 'warn', 'The domain contains many numbers, which is unusual for well-known websites.', 5));
    }

    const tld = host.split('.').pop();
    if (SUSPICIOUS_TLDS.includes(tld)) {
      results.push(indicator('tld', 'Domain extension', 'warn', `The ".${tld}" extension is cheap and frequently abused for scam sites. It is not automatically bad, but be careful.`, 10));
    }

    if (URL_SHORTENERS.includes(host)) {
      results.push(indicator('shortener', 'URL shortener', 'warn', 'This is a shortened link. The real destination is hidden until you open it.', 10));
    }
  }

  if (url.username || url.password || fullUrl.includes('@')) {
    results.push(indicator('at-symbol', 'Suspicious "@" symbol', 'fail', 'The URL contains "@". Browsers ignore everything before "@", so it can disguise the real destination.', 20));
  }

  if (url.port && !['80', '443'].includes(url.port)) {
    results.push(indicator('port', 'Non-standard port', 'warn', `The URL uses port ${url.port}. Normal websites use the default ports 80/443.`, 10));
  }

  const lowerPathAndHost = (host + url.pathname + url.search).toLowerCase();
  const words = PHISHING_WORDS.filter((w) => lowerPathAndHost.includes(w));
  if (words.length > 0) {
    const pts = Math.min(15, words.length * 5);
    results.push(indicator('keywords', 'Sensitive keywords', 'warn', `The URL contains words often used in phishing links: ${words.join(', ')}. Only enter credentials if you are sure this is the official site.`, pts));
  }

  if (/https?(:|%3a)/i.test(url.pathname + url.search)) {
    results.push(indicator('embedded-url', 'Embedded redirect URL', 'warn', 'The URL contains another web address inside it, which may redirect you somewhere else.', 5));
  }

  if (fullUrl.length > 150) {
    results.push(indicator('length', 'URL length', 'warn', `The URL is very long (${fullUrl.length} characters). Long URLs can hide suspicious parts.`, 10));
  } else if (fullUrl.length > 100) {
    results.push(indicator('length', 'URL length', 'warn', `The URL is long (${fullUrl.length} characters).`, 5));
  }

  return results;
}

/** Live checks: is the site reachable, does HTTPS work, which security headers are present. */
export async function analyzeLiveSite(url) {
  const results = [];
  const live = { reachable: false, httpsWorks: null, finalUrl: null, statusCode: null, privacyPolicyUrl: null, pageTitle: null };
  const host = url.hostname.replace(/^\[|\]$/g, '');

  if (host === 'localhost' || (net.isIP(host) && isPrivateIp(host))) {
    results.push(indicator('live', 'Live website check', 'info', 'Skipped: private/local addresses are not fetched for security reasons (SSRF protection).'));
    return { results, live };
  }

  // Always try HTTPS first so we can tell whether a secure version exists
  const httpsUrl = new URL(url.href);
  httpsUrl.protocol = 'https:';
  if (httpsUrl.port === '80') httpsUrl.port = '';

  let response = null;
  try {
    response = await safeFetch(httpsUrl.href, { maxBytes: 600 * 1024 });
    live.httpsWorks = true;
  } catch (err) {
    live.httpsWorks = false;
    if (TLS_ERROR_CODES.includes(err.code)) {
      results.push(indicator('certificate', 'SSL certificate', 'fail', `${err.message} Browsers will show a security warning for this site.`, 35));
    } else if (err.status === 400) {
      results.push(indicator('live', 'Live website check', 'info', `Skipped: ${err.message}`));
      return { results, live };
    }
    if (url.protocol === 'http:') {
      try {
        response = await safeFetch(url.href, { maxBytes: 600 * 1024 });
      } catch (httpErr) {
        results.push(indicator('reachable', 'Website reachable', 'warn', `${httpErr.message} We could not check the live site.`, 10));
        return { results, live };
      }
    } else if (!results.some((r) => r.id === 'certificate')) {
      results.push(indicator('reachable', 'Website reachable', 'warn', `${err.message} We could not check the live site.`, 10));
      return { results, live };
    }
  }

  if (!response) return { results, live };

  live.reachable = true;
  live.finalUrl = response.finalUrl;
  live.statusCode = response.status;

  results.push(indicator('reachable', 'Website reachable', response.status < 400 ? 'pass' : 'info', `The site responded with HTTP status ${response.status}${response.status >= 400 ? ' (it may block automated checks)' : ''}.`));

  if (live.httpsWorks && !results.some((r) => r.id === 'certificate')) {
    results.push(indicator('certificate', 'SSL certificate', 'pass', 'A valid SSL/TLS certificate was presented for this domain.'));
  }
  const final = new URL(response.finalUrl);
  if (final.protocol === 'http:' && live.httpsWorks) {
    results.push(indicator('downgrade', 'HTTPS downgrade', 'fail', 'The site redirects from HTTPS back to insecure HTTP.', 15));
  }
  if (getRegisteredDomain(final.hostname) !== getRegisteredDomain(url.hostname)) {
    results.push(indicator('redirect', 'Redirects to another domain', 'warn', `The site redirects to a different domain: ${final.hostname}.`, 5));
  }

  // Security headers tell us how carefully the site is configured
  const h = response.headers;
  const headerChecks = [
    ['strict-transport-security', 'HSTS (forces HTTPS)', 3],
    ['content-security-policy', 'Content-Security-Policy (limits malicious scripts)', 3],
    ['x-frame-options', 'X-Frame-Options (prevents clickjacking)', 2],
    ['x-content-type-options', 'X-Content-Type-Options', 2],
  ];
  const missing = headerChecks.filter(([name]) => !h[name] && !(name === 'x-frame-options' && /frame-ancestors/i.test(h['content-security-policy'] || '')));
  const present = headerChecks.filter((c) => !missing.includes(c));
  const headerPoints = missing.reduce((sum, [, , p]) => sum + p, 0);
  results.push(
    indicator(
      'headers',
      'Security headers',
      missing.length === 0 ? 'pass' : missing.length <= 2 ? 'warn' : 'fail',
      missing.length === 0
        ? 'All key security headers are present.'
        : `Present: ${present.map((c) => c[1]).join(', ') || 'none'}. Missing: ${missing.map((c) => c[1]).join(', ')}.`,
      headerPoints
    )
  );

  // Try to find a privacy policy link on the page so the user can analyze it next
  if (response.body && /html/i.test(h['content-type'] || '')) {
    try {
      const $ = cheerio.load(response.body);
      live.pageTitle = $('title').first().text().trim().slice(0, 150) || null;
      // Score every link mentioning "privacy" and keep the most likely privacy policy page
      let best = { score: 0, url: null };
      $('a[href]').each((_, el) => {
        const text = $(el).text().toLowerCase().trim();
        const rawHref = $(el).attr('href') || '';
        const href = rawHref.toLowerCase();
        if (!/privacy/.test(text) && !/privacy/.test(href)) return;
        let score = 1;
        if (/privacy (policy|notice|statement)/.test(text)) score += 3;
        if (/privacy[-_]?(policy|notice|statement)?\/?($|[?#])/.test(href)) score += 2;
        if (/cookie|setting|choice|preference|center|manage/.test(href + ' ' + text)) score -= 2;
        if (score > best.score) {
          try {
            best = { score, url: new URL(rawHref, response.finalUrl).href };
          } catch {
            /* ignore bad links */
          }
        }
      });
      live.privacyPolicyUrl = best.url;
    } catch {
      /* page parsing is optional */
    }
    results.push(
      live.privacyPolicyUrl
        ? indicator('privacy-link', 'Privacy policy link', 'pass', 'A privacy policy link was found on the page.')
        : indicator('privacy-link', 'Privacy policy link', 'warn', 'No privacy policy link was found on the page (it may be loaded with JavaScript).', 3)
    );
  }

  return { results, live };
}

export function categorize(score) {
  if (score <= 30) return 'Low';
  if (score <= 60) return 'Medium';
  return 'High';
}

function buildSuggestions(indicators, category) {
  const ids = new Set(indicators.filter((i) => i.status === 'fail' || i.status === 'warn').map((i) => i.id));
  const tips = [];
  if (ids.has('https')) tips.push('Do not enter passwords, OTPs or payment details on a site without HTTPS.');
  if (ids.has('brand') || ids.has('punycode') || ids.has('subdomains'))
    tips.push('Type the official website address yourself instead of clicking links in messages or emails.');
  if (ids.has('ip-host') || ids.has('at-symbol')) tips.push('Avoid links that hide the real destination (IP addresses or "@" in the URL).');
  if (ids.has('shortener')) tips.push('Use a link expander to preview where the short link leads before opening it.');
  if (ids.has('certificate')) tips.push('Do not bypass browser certificate warnings for this site.');
  if (ids.has('keywords')) tips.push('Be extra careful with pages asking you to "verify" or "update" your account.');
  if (category === 'High') tips.push('We recommend not using this website for anything sensitive.');
  if (category !== 'High') tips.push('Check the privacy policy before sharing personal information.');
  tips.push('Keep your browser updated and use two-factor authentication on important accounts.');
  return tips;
}

function buildExplanation(score, category, indicators) {
  const problems = indicators.filter((i) => i.points > 0).sort((a, b) => b.points - a.points);
  const passes = indicators.filter((i) => i.status === 'pass');
  let text = `This website received a risk score of ${score}/100 (${category} risk). `;
  if (problems.length === 0) {
    text += 'No risk indicators were detected in the checks we performed. ';
  } else {
    text += `The main factors increasing the score are: ${problems.slice(0, 4).map((p) => p.label.toLowerCase()).join(', ')}. `;
  }
  if (passes.length) {
    text += `Positive signs include: ${passes.slice(0, 4).map((p) => p.label.toLowerCase()).join(', ')}. `;
  }
  text += 'This is an indicator-based assessment, not a guarantee: a low score does not prove a site is safe, and HTTPS only means the connection is encrypted.';
  return text;
}

export async function analyzeUrl(url) {
  const structure = analyzeUrlStructure(url);
  const { results: liveResults, live } = await analyzeLiveSite(url);

  // If HTTPS works for an http:// link, soften the HTTPS penalty
  if (url.protocol === 'http:' && live.httpsWorks) {
    const httpsInd = structure.find((i) => i.id === 'https');
    httpsInd.status = 'warn';
    httpsInd.points = 10;
    httpsInd.detail += ' A secure https:// version of this site exists - use that instead.';
  }

  const indicators = [...structure, ...liveResults];
  const raw = indicators.reduce((sum, i) => sum + i.points, 0);
  const score = Math.max(0, Math.min(100, raw));
  const category = categorize(score);

  return {
    url: url.href,
    hostname: url.hostname,
    score,
    category,
    indicators,
    explanation: buildExplanation(score, category, indicators),
    suggestions: buildSuggestions(indicators, category),
    live,
    disclaimer: 'TrustLens uses indicator-based checks. Results are guidance only and do not guarantee that a website is safe or unsafe.',
    analyzedAt: new Date().toISOString(),
  };
}
