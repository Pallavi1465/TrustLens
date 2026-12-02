// AI explanations using Google Gemini (free tier). Falls back to rule-based answers when no key is set.

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export function isAiEnabled() {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function getAiModel() {
  return process.env.GEMINI_MODEL || 'gemini-2.5-flash';
}

const SYSTEM_PROMPT = `You are TrustLens, a friendly web privacy and security assistant.
Explain things in simple, clear language for non-technical users.
Use short paragraphs or bullet points. Give practical recommendations.
Never claim a website is 100% safe; TrustLens results are indicator-based guidance.
If the question is unrelated to web safety, privacy or the provided analysis, politely say you can only help with those topics.`;

function contextToText(context) {
  if (!context) return 'No analysis context was provided.';
  if (context.type === 'url' && context.data) {
    const d = context.data;
    const issues = (d.indicators || [])
      .filter((i) => i.status === 'fail' || i.status === 'warn')
      .map((i) => `- ${i.label}: ${i.detail}`)
      .join('\n');
    return `Website analysis for ${d.url}\nRisk score: ${d.score}/100 (${d.category} risk)\nIssues found:\n${issues || '- none'}`;
  }
  if (context.type === 'policy' && context.data) {
    const d = context.data;
    return (
      `Privacy policy analysis (${d.sourceUrl || 'pasted text'})\nConcern level: ${d.overallConcern} (${d.concernScore}/100)\n` +
      `Data collected: ${(d.dataCollected || []).join(', ') || 'unclear'}\n` +
      `Concerns:\n${(d.concerns || []).map((c) => `- [${c.severity}] ${c.text}`).join('\n') || '- none'}\n` +
      `Positives:\n${(d.positives || []).map((p) => `- ${p}`).join('\n') || '- none'}\n` +
      (d.textForAi ? `\nPolicy text (truncated):\n${String(d.textForAi).slice(0, 12000)}` : '')
    );
  }
  return 'No analysis context was provided.';
}

export async function askGemini(prompt) {
  const res = await fetch(`${GEMINI_URL}/${getAiModel()}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 1024 },
    }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error?.message || `Gemini API error (HTTP ${res.status})`);
  }
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
  if (!text) throw new Error('The AI returned an empty response.');
  return text;
}

// ---------- Rule-based fallback ----------

const TOPICS = [
  [/https|ssl|tls|padlock|certificate|encrypt/i, 'HTTPS means the connection between your browser and the website is encrypted, so others on the network cannot read what you send. It does NOT prove the website owner is honest - many phishing sites also use HTTPS. Always check the domain name carefully as well.'],
  [/phish|scam|fake|fraud/i, 'Phishing sites imitate real brands to steal passwords, OTPs or card details. Warning signs: misspelled or look-alike domains, brand names inside a different domain (e.g. paypal.secure-login.xyz), urgent messages asking you to "verify" your account, and links received by SMS/email. Type the official address yourself when in doubt.'],
  [/cookie|track/i, 'Cookies are small files websites store in your browser. First-party cookies keep you logged in; third-party and tracking cookies follow you across sites to build an advertising profile. You can reject non-essential cookies in cookie banners and clear them in browser settings.'],
  [/third[- ]?part|share|sell/i, 'Third-party sharing means the website gives your data to other companies such as advertisers, analytics providers or partners. Look for statements like "we do not sell your personal data" and check whether you can opt out.'],
  [/delete|deletion|erase|remove my data|right/i, 'Many privacy laws (GDPR in Europe, CCPA in California, DPDP Act in India) give you the right to access, correct and delete your personal data. Look for a "Your rights" section or a privacy contact email in the policy and send a deletion request there.'],
  [/retention|retain|how long/i, 'Data retention describes how long a company keeps your information. Good policies give specific periods (e.g. "deleted 90 days after account closure"). Vague wording like "as long as necessary" means data could be kept for a long time.'],
  [/password|login|credential|otp/i, 'Only enter passwords or OTPs on the official domain with HTTPS. Use a unique password for every site (a password manager helps) and turn on two-factor authentication. Never share OTPs with anyone.'],
  [/header|hsts|csp|content-security/i, 'Security headers are instructions a website sends to your browser. HSTS forces HTTPS, Content-Security-Policy limits which scripts can run, and X-Frame-Options blocks clickjacking. Missing headers do not mean a site is malicious, but they suggest weaker security configuration.'],
];

// Gives a direct answer first for common questions about a policy
function policyDirectAnswer(question, d) {
  const has = (list, regex) => (list || []).some((item) => regex.test(typeof item === 'string' ? item : item.text));
  const section = (key) => (d.sections || []).find((s) => s.key === key);
  if (/sell|sold/i.test(question)) {
    if (has(d.concerns, /sold/i)) return 'Answer: the policy contains wording suggesting your personal data may be sold.';
    if (has(d.positives, /not sold/i)) return 'Answer: the policy states that personal data is NOT sold. It may still be shared with partners or service providers, so check the sharing section.';
    return 'Answer: the policy does not clearly say whether personal data is sold.';
  }
  if (/delete|deletion|erase|remove/i.test(question)) {
    const s = section('rights');
    return s?.found
      ? `Answer: the policy describes user rights. Relevant text: "${s.evidence[0]}"`
      : 'Answer: the policy does not clearly explain how to delete your data. Try contacting the company\'s privacy or support email.';
  }
  if (/cookie|track/i.test(question)) {
    const s = section('cookies');
    return s?.found ? `Answer: yes, the policy mentions cookies/tracking. Relevant text: "${s.evidence[0]}"` : 'Answer: cookies and tracking are not clearly described.';
  }
  if (/retain|retention|how long|keep/i.test(question)) {
    const s = section('retention');
    return s?.found ? `Answer: relevant text about retention: "${s.evidence[0]}"` : 'Answer: the policy does not clearly state how long data is kept.';
  }
  if (/share|third/i.test(question)) {
    const s = section('sharing');
    return s?.found ? `Answer: the policy mentions sharing data. Relevant text: "${s.evidence[0]}"` : 'Answer: third-party sharing is not clearly described.';
  }
  return null;
}

function ruleBasedAnswer(question, context) {
  const parts = [];
  const d = context?.data;

  if (context?.type === 'url' && d) {
    const issues = (d.indicators || []).filter((i) => i.points > 0).sort((a, b) => b.points - a.points);
    parts.push(`For ${d.hostname || d.url}, TrustLens calculated a risk score of ${d.score}/100 (${d.category} risk).`);
    if (issues.length) parts.push(`Main issues:\n${issues.slice(0, 5).map((i) => `• ${i.label}: ${i.detail}`).join('\n')}`);
    else parts.push('No risk indicators were triggered in our checks.');
    if (/safe|trust|use|should/i.test(question)) {
      parts.push(
        d.category === 'High'
          ? 'Recommendation: avoid entering personal or payment information on this site.'
          : d.category === 'Medium'
            ? 'Recommendation: be cautious - verify the domain is the official one before logging in or paying.'
            : 'Recommendation: no major red flags were found, but this does not guarantee the site is safe. Stay alert for unusual requests.'
      );
    }
    if (d.suggestions?.length) parts.push(`Tips:\n${d.suggestions.slice(0, 3).map((s) => `• ${s}`).join('\n')}`);
  } else if (context?.type === 'policy' && d) {
    const direct = policyDirectAnswer(question, d);
    if (direct) parts.push(direct);
    parts.push(`This privacy policy has a ${d.overallConcern} concern level (${d.concernScore}/100).`);
    if (d.dataCollected?.length) parts.push(`It mentions collecting: ${d.dataCollected.join(', ')}.`);
    if (d.concerns?.length) parts.push(`Concerns:\n${d.concerns.map((c) => `• ${c.text}`).join('\n')}`);
    if (d.positives?.length) parts.push(`Good practices:\n${d.positives.map((p) => `• ${p}`).join('\n')}`);
  }

  const topic = TOPICS.find(([regex]) => regex.test(question));
  if (topic) parts.push(topic[1]);

  if (parts.length === 0) {
    parts.push('I can explain website risk results and privacy policy findings. Run a website scan or a privacy policy analysis first, then ask things like "Is this site safe to use?" or "Does this policy sell my data?". You can also ask general questions about HTTPS, phishing, cookies or data deletion.');
  }
  return parts.join('\n\n');
}

export async function answerQuestion(question, context) {
  if (isAiEnabled()) {
    try {
      const prompt = `Analysis context:\n${contextToText(context)}\n\nUser question: ${question}`;
      const answer = await askGemini(prompt);
      return { answer, source: 'ai', model: getAiModel() };
    } catch (err) {
      console.error('AI request failed:', err.message);
      return {
        answer: ruleBasedAnswer(question, context),
        source: 'rule-based',
        note: `The AI service is currently unavailable (${err.message}). This answer was generated by TrustLens rules, not by AI.`,
      };
    }
  }
  return {
    answer: ruleBasedAnswer(question, context),
    source: 'rule-based',
    note: 'No AI API key is configured. This answer was generated by TrustLens rules, not by AI.',
  };
}

export async function summarizePolicyWithAi(policyText) {
  if (!isAiEnabled()) return null;
  try {
    const prompt = `Summarize this privacy policy for a normal user in 5-7 bullet points. Cover: data collected, third-party sharing, cookies/tracking, retention, user rights, and the biggest concerns.\n\n${policyText.slice(0, 15000)}`;
    return { text: await askGemini(prompt), model: getAiModel() };
  } catch (err) {
    console.error('AI summary failed:', err.message);
    return { error: `AI summary unavailable: ${err.message}` };
  }
}
