import * as cheerio from 'cheerio';
import { safeFetch } from './safeFetch.js';
import { ApiError } from '../middleware/errorHandler.js';

// Types of personal data we look for in the policy text
const DATA_TYPES = [
  ['Name', /\b(full )?name\b/i],
  ['Email address', /\be-?mail( address)?\b/i],
  ['Phone number', /\b(phone|mobile|telephone)( number)?\b/i],
  ['Postal address', /\b(postal|mailing|billing|shipping|home) address\b/i],
  ['Location', /\b(location|geolocation|gps)\b/i],
  ['Payment information', /\b(payment|credit card|debit card|card number|bank account|upi)\b/i],
  ['IP address', /\bip address(es)?\b/i],
  ['Device information', /\b(device (information|identifier|id)|browser type|operating system)\b/i],
  ['Cookies & online identifiers', /\b(cookies?|advertising id|online identifiers?)\b/i],
  ['Usage / browsing data', /\b(usage data|browsing (history|activity)|pages? (you )?visit|interactions?)\b/i],
  ['Contacts', /\b(contact list|address book|contacts)\b/i],
  ['Photos / media', /\b(photos?|camera|microphone|media files)\b/i],
  ['Biometric data', /\b(biometric|fingerprint|face ?id|facial recognition|voiceprint)\b/i],
  ['Health data', /\b(health|medical)\b/i],
  ['Government ID', /\b(aadhaar|pan card|passport|social security|government[- ]issued id)\b/i],
];

const SECTIONS = [
  {
    key: 'collection',
    title: 'Personal information collected',
    patterns: [/\b(we|may) (collect|gather|obtain|receive)\b/i, /\binformation (we|you) (collect|provide)\b/i, /\bpersonal (data|information)\b/i],
  },
  {
    key: 'sharing',
    title: 'Third-party sharing',
    patterns: [/\b(share|disclose|transfer|sell|rent)\b.*\b(third[- ]part(y|ies)|partners?|affiliates?|advertisers?|service providers?|vendors?)\b/i, /\bthird[- ]part(y|ies)\b/i],
  },
  {
    key: 'cookies',
    title: 'Cookies & tracking',
    patterns: [/\bcookies?\b/i, /\b(tracking|pixels?|web beacons?|analytics|google analytics|fingerprinting)\b/i],
  },
  {
    key: 'retention',
    title: 'Data retention',
    patterns: [/\b(retain|retention|keep|store)\b.*\b(data|information|records?)\b/i, /\bas long as\b/i, /\b(period|days|months|years)\b.*\b(delete|retain)\b/i],
  },
  {
    key: 'rights',
    title: 'Your rights & deletion options',
    patterns: [/\b(right to|you (can|may) (request|access|delete|correct|opt[- ]out))\b/i, /\b(delete|deletion|erasure|opt[- ]out|unsubscribe|withdraw consent)\b/i, /\b(gdpr|ccpa|dpdp|data protection)\b/i],
  },
  {
    key: 'security',
    title: 'Data security',
    patterns: [/\b(encrypt(ion|ed)?|secure|security measures|safeguards?|ssl|tls)\b/i],
  },
];

const NEGATION = /\b(not|never|don't|do not|does not|doesn't|won't|will not|no)\b/i;

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25 && s.length < 1200);
}

function clip(s, n = 260) {
  return s.length > n ? s.slice(0, n).trim() + '…' : s;
}

export function htmlToText(html) {
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, iframe, nav, header, form, button').remove();
  const main = $('main').text() || $('article').text() || $('body').text() || $.root().text();
  return main.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

export async function fetchPolicyText(url) {
  let response;
  try {
    response = await safeFetch(url.href, { maxBytes: 3 * 1024 * 1024 });
  } catch (err) {
    if (err.status === 400) throw err;
    throw new ApiError(422, `${err.message} Please copy the privacy policy text and paste it instead.`);
  }
  if ([401, 403, 429, 503].includes(response.status)) {
    throw new ApiError(422, `The website blocked automated access (HTTP ${response.status}). Please open the policy in your browser, copy the text and paste it instead.`);
  }
  if (response.status >= 400) {
    throw new ApiError(422, `The page returned HTTP ${response.status}. Check the URL, or paste the policy text instead.`);
  }
  const type = response.headers['content-type'] || '';
  if (type.includes('pdf')) {
    throw new ApiError(422, 'This privacy policy is a PDF. Please copy the text and paste it instead.');
  }
  const text = /html|xml/i.test(type) || /<html/i.test(response.body) ? htmlToText(response.body) : response.body;
  if (text.length < 400) {
    throw new ApiError(422, 'Very little text was found on this page - it is probably loaded with JavaScript or blocked. Please paste the policy text instead.');
  }
  return { text, finalUrl: response.finalUrl };
}

export function analyzePolicyText(text, source = 'text', sourceUrl = null) {
  const sentences = splitSentences(text);
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const lower = text.toLowerCase();

  const sections = SECTIONS.map((section) => {
    const evidence = sentences.filter((s) => section.patterns.some((p) => p.test(s))).slice(0, 3).map((s) => clip(s));
    return { key: section.key, title: section.title, found: evidence.length > 0, evidence };
  });

  const dataCollected = DATA_TYPES.filter(([, regex]) => regex.test(text)).map(([name]) => name);

  const concerns = [];
  const positives = [];
  const clauseFor = (regex) => {
    const s = sentences.find((x) => regex.test(x));
    return s ? clip(s, 320) : null;
  };
  const addConcern = (severity, title, text, regex) => concerns.push({ severity, title, text, clause: regex ? clauseFor(regex) : null });

  // Selling data: check each sentence that mentions selling and whether it is negated
  const sellSentences = sentences.filter((s) => /\bsell(s|ing)?\b|\bsale of\b/i.test(s) && /\b(data|information|personal)\b/i.test(s));
  const sellsData = sellSentences.some((s) => !NEGATION.test(s));
  const deniesSelling = sellSentences.some((s) => NEGATION.test(s));
  if (sellsData && !deniesSelling) {
    concerns.push({ severity: 'high', title: 'Personal data may be sold', text: 'The policy indicates personal data may be sold.', clause: clip(sellSentences.find((s) => !NEGATION.test(s)), 320) });
  }
  if (deniesSelling) positives.push('States that personal data is not sold.');

  const adRegex = /\b(advertis(ers|ing partners)|ad networks?|targeted advertising|personali[sz]ed (ads|advertising)|interest-based)\b/i;
  if (adRegex.test(text))
    addConcern('medium', 'Advertising use of your data', 'Data is used for advertising or shared with advertising partners.', adRegex);

  if (sections.find((s) => s.key === 'sharing').found && !/\bservice providers?\b/i.test(text))
    addConcern('medium', 'Broad third-party sharing', 'Data is shared with third parties without clearly limiting it to service providers.', /\b(share|disclose|third[- ]part)/i);

  const sensitive = dataCollected.filter((d) => ['Biometric data', 'Health data', 'Government ID', 'Location', 'Contacts'].includes(d));
  if (sensitive.length)
    addConcern('medium', 'Sensitive data collected', `Sensitive data types are mentioned: ${sensitive.join(', ')}.`, /\b(biometric|health|medical|aadhaar|passport|government|location|gps|contacts?)\b/i);

  const retentionRegex = /\b(indefinitely|as long as (necessary|needed|required)|for as long as)\b/i;
  if (retentionRegex.test(text))
    addConcern('medium', 'Open-ended data retention', 'Data may be retained for an open-ended period ("as long as necessary" or indefinitely).', retentionRegex);
  if (!sections.find((s) => s.key === 'retention').found)
    addConcern('low', 'Retention period not explained', 'The policy does not clearly explain how long data is kept.');

  if (!sections.find((s) => s.key === 'rights').found)
    addConcern('medium', 'No clear deletion rights', 'No clear information about deleting your data or other user rights.');
  else positives.push('Explains user rights such as access, deletion or opt-out.');

  const trackingRegex = /\b(third[- ]party cookies|tracking technologies|web beacons?|pixels?|fingerprinting|cross[- ](site|device))\b/i;
  if (trackingRegex.test(text))
    addConcern('low', 'Cookies and tracking', 'Uses third-party cookies or tracking technologies.', trackingRegex);

  const changeRegex = /\b(change|update|modify) (this|our) (privacy )?policy (at any time|without (prior )?notice)\b/i;
  if (changeRegex.test(text))
    addConcern('low', 'Policy can change without notice', 'The policy may be changed at any time without notifying you directly.', changeRegex);

  if (/\b(gdpr|ccpa|cpra|dpdp|digital personal data protection)\b/i.test(lower)) positives.push('References data protection laws (GDPR / CCPA / DPDP).');
  if (sections.find((s) => s.key === 'security').found) positives.push('Mentions security measures to protect data.');
  if (/\bopt[- ]out\b/i.test(text)) positives.push('Offers an opt-out option.');
  if (/\b(contact|grievance|data protection) officer\b|\bdpo\b/i.test(text)) positives.push('Provides a privacy contact / grievance officer.');

  const weights = { high: 30, medium: 15, low: 6 };
  const concernScore = Math.min(100, concerns.reduce((s, c) => s + weights[c.severity], 0) + Math.min(15, dataCollected.length * 1.5));
  const roundedScore = Math.round(concernScore);
  const overallConcern = roundedScore <= 30 ? 'Low' : roundedScore <= 60 ? 'Medium' : 'High';

  const summary =
    `This policy (${wordCount.toLocaleString()} words, about ${Math.max(1, Math.round(wordCount / 230))} min read) ` +
    `mentions ${dataCollected.length} type(s) of personal data${dataCollected.length ? ` such as ${dataCollected.slice(0, 4).join(', ')}` : ''}. ` +
    `We found ${concerns.length} potential concern(s) and ${positives.length} positive practice(s). ` +
    `Overall privacy concern level: ${overallConcern}. This is an automated keyword-based reading - always check the original policy for important decisions.`;

  return {
    source,
    sourceUrl,
    wordCount,
    readingTimeMinutes: Math.max(1, Math.round(wordCount / 230)),
    concernScore: roundedScore,
    overallConcern,
    summary,
    dataCollected,
    sections,
    concerns,
    positives,
    textForAi: text.slice(0, 15000),
    analyzedAt: new Date().toISOString(),
  };
}
