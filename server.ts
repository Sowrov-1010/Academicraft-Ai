import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '5mb' }));

// --- Gemini Interactions API Client (Server-Side Only) ---
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// --- Rate Limiting Middleware (NFR-3) ---
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function rateLimiter(maxPerMin: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const key = `${req.path}:${ip}`;
    const entry = rateBucket.get(key);
    if (!entry || now > entry.resetAt) {
      rateBucket.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (entry.count >= maxPerMin) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before retrying.' });
    }
    entry.count += 1;
    return next();
  };
}

// --- Phone OTP Challenge Store (3-Minute Expiry, NFR-3) ---
const OTP_TTL_MS = 3 * 60 * 1000;
const JWT_SECRET = process.env.OTP_JWT_SECRET || crypto.randomBytes(32).toString('hex');

interface OtpRecord {
  hash: string;
  expiresAt: number;
  attempts: number;
}
const otpStore = new Map<string, OtpRecord>();

function hashOtp(phone: string, code: string): string {
  return crypto.createHmac('sha256', JWT_SECRET).update(`${phone}:${code}`).digest('hex');
}

function signSessionJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 86400 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function normalizePhone(raw: string): string {
  return raw.replace(/[^\d+]/g, '').trim();
}

// --- Health Check ---
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'AcademiCraft AI', timestamp: new Date().toISOString() });
});

// --- Module 1: Phone OTP Auth (FR-1.2 & NFR-3) ---
app.post('/api/auth/otp/send', rateLimiter(8), async (req, res) => {
  try {
    const phone = normalizePhone(String(req.body?.phone || ''));
    if (!/^\+?[1-9]\d{6,14}$/.test(phone)) {
      return res.status(400).json({ error: 'Enter a valid international phone number (e.g., +8801712345678).' });
    }

    const code = String(crypto.randomInt(100000, 999999));
    otpStore.set(phone, {
      hash: hashOtp(phone, code),
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
    });

    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioFrom = process.env.TWILIO_FROM_NUMBER;

    if (twilioSid && twilioToken && twilioFrom) {
      const params = new URLSearchParams({
        To: phone,
        From: twilioFrom,
        Body: `Your AcademiCraft AI verification code is ${code}. Expires in 3 minutes.`,
      });
      const twRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      if (!twRes.ok) {
        const errText = await twRes.text();
        return res.status(502).json({ error: `SMS gateway error: ${errText}` });
      }
      return res.json({ sent: true, expiresInSeconds: 180, channel: 'sms' });
    }

    // When no external SMS gateway is configured, return sandbox preview OTP so 3-minute verification can be tested
    return res.json({
      sent: true,
      expiresInSeconds: 180,
      channel: 'sandbox_preview',
      sandboxCode: code,
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send OTP' });
  }
});

app.post('/api/auth/otp/verify', rateLimiter(12), (req, res) => {
  const phone = normalizePhone(String(req.body?.phone || ''));
  const code = String(req.body?.code || '').trim();
  const displayName = String(req.body?.displayName || '').trim() || `Student ${phone.slice(-4)}`;

  if (!phone || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Provide a valid phone number and 6-digit OTP code.' });
  }

  const record = otpStore.get(phone);
  if (!record) {
    return res.status(400).json({ error: 'No active OTP challenge found for this number. Request a new code.' });
  }
  if (Date.now() > record.expiresAt) {
    otpStore.delete(phone);
    return res.status(400).json({ error: 'OTP code expired after 3 minutes. Please request a new code.' });
  }
  if (record.attempts >= 5) {
    otpStore.delete(phone);
    return res.status(429).json({ error: 'Too many invalid attempts. Request a new OTP code.' });
  }

  record.attempts += 1;
  if (hashOtp(phone, code) !== record.hash) {
    return res.status(401).json({ error: 'Incorrect 6-digit verification code.' });
  }

  otpStore.delete(phone);
  const uid = 'otp_' + crypto.createHash('sha256').update(phone).digest('hex').slice(0, 20);
  const token = signSessionJwt({ uid, phone, displayName, authProvider: 'phone_otp' });

  return res.json({
    verified: true,
    token,
    user: { uid, phoneNumber: phone, displayName, authProvider: 'phone_otp' },
  });
});

// --- Module 2 & 3: Metadata Auto-Inference (FR-2.1, FR-3.2) ---
app.post('/api/ai/infer-metadata', rateLimiter(20), async (req, res) => {
  try {
    const topic = String(req.body?.topic || '').trim();
    const category = req.body?.category === 'lab_report' ? 'lab_report' : 'assignment';
    if (!topic) {
      return res.status(400).json({ error: 'Provide a topic or brief description to auto-populate fields.' });
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You are an academic curriculum architect. Given a student prompt or topic, infer formal university metadata and discipline theme. Return strict JSON matching the schema.',
      input: `Task category: ${category === 'lab_report' ? 'University Lab Report' : 'University Assignment'}. Topic/Prompt: "${topic}".`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Formal academic title for the cover page.' },
            courseName: { type: 'string', description: 'University course title.' },
            courseCode: { type: 'string', description: 'Standard course code such as CSE-312 or PHY-201.' },
            experimentNo: { type: 'string', description: 'Experiment number if lab report (e.g. Experiment No. 04), otherwise empty string.' },
            department: { type: 'string', description: 'Academic department name.' },
            coverTheme: {
              type: 'string',
              enum: ['tech_cs', 'natural_sciences', 'business_corp', 'classic_academic'],
              description: 'Best discipline cover layout theme.',
            },
            suggestedSections: {
              type: 'array',
              items: { type: 'string' },
              description: 'Recommended ordered section titles for this specific topic.',
            },
          },
          required: ['title', 'courseName', 'courseCode', 'experimentNo', 'department', 'coverTheme', 'suggestedSections'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    return res.json({ data: parsed, tokensEstimated: Math.ceil(raw.length / 3) + 180 });
  } catch (err) {
    console.error('infer-metadata error:', err);
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Metadata inference failed.' });
  }
});

// --- Module 4: Section-Based AI Drafting (FR-4.1, FR-4.3, REQ-12) ---
app.post('/api/ai/draft-section', rateLimiter(30), async (req, res) => {
  try {
    const {
      sectionTitle,
      documentTitle,
      courseName,
      category,
      burstinessLevel = 65,
      existingOutline = [],
      customPrompt = '',
    } = req.body || {};

    if (!sectionTitle || !documentTitle) {
      return res.status(400).json({ error: 'Section title and document title are required.' });
    }

    const ai = getGeminiClient();
    const variationGuidance =
      burstinessLevel >= 75
        ? 'Employ high sentence-length burstiness: mix concise analytical statements with nuanced, multi-clause academic sentences and varied academic transitions to maximize human-like lexical diversity.'
        : burstinessLevel >= 40
        ? 'Employ balanced academic prose with natural sentence variation and clear disciplinary terminology.'
        : 'Employ crisp, uniform, standardized technical prose suitable for formal laboratory manuals.';

    const isMathHeavy =
      /theory|formula|calculation|observation|analysis|methodology|proof|algorithm|circuit|equation|concept/i.test(
        String(sectionTitle)
      );

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction: `You are a senior university researcher drafting a single section of a formal ${
        category === 'lab_report' ? 'University Lab Report' : 'Academic Assignment'
      }.
Write rich, authoritative, publication-ready academic prose in Markdown (without repeating the top-level section title as an H1).
${variationGuidance}
${
  isMathHeavy
    ? 'Include relevant mathematical or scientific equations using standard LaTeX delimiters: inline $...$ and block $$...$$ (compatible with KaTeX). Include structured Markdown tables or numbered steps where appropriate for lab data or methodology.'
    : 'Use clear subsections (###) or structured bullet points where helpful.'
}
Target 220 to 360 words of substantive, non-generic content directly grounded in the topic.`,
      input: `Document Title: "${documentTitle}"
Course: "${courseName || 'University Course'}"
Full Section Outline: ${Array.isArray(existingOutline) ? existingOutline.join(' -> ') : sectionTitle}
Target Section to Draft: "${sectionTitle}"
${customPrompt ? `Additional Author Instructions: ${customPrompt}` : ''}`,
      generation_config: { thinking_level: 'low' },
    });

    const content = interaction.output_text?.trim();
    if (!content) {
      return res.status(502).json({ error: 'Gemini returned an empty section draft.' });
    }

    const tokensEstimated = Math.ceil((content.length + String(documentTitle).length) / 3.5) + 120;
    return res.json({ content, tokensEstimated });
  } catch (err) {
    console.error('draft-section error:', err);
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Section drafting failed.' });
  }
});

// --- Module 5: Tone & Style Rewriter & Anti-Plagiarism Adjuster (FR-5.4, REQ-12) ---
app.post('/api/ai/rewrite-text', rateLimiter(30), async (req, res) => {
  try {
    const { text, action, burstinessLevel = 70 } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text selection is required for rewriting.' });
    }

    const actionPrompts: Record<string, string> = {
      formal: 'Elevate the tone to rigorous peer-reviewed academic register. Replace colloquialisms with precise scholarly terminology while preserving all equations ($...$ / $$...$$) and factual meaning.',
      expand: 'Expand and deepen the analytical detail of this passage by ~60%, adding theoretical grounding, mechanisms, or formal implications while keeping any LaTeX math intact.',
      rephrase: 'Rephrase this passage cleanly with fresh syntactic structure and clearer flow without changing its core academic claims or LaTeX formulas.',
      anti_plagiarism: `Perform an Anti-Plagiarism Lexical & Structural Variation pass (Burstiness Intensity: ${burstinessLevel}/100). Substantially restructure sentence cadence—alternating short declarative insights with complex analytical clauses—and replace predictable phrasing with authentic domain-specific synonyms while keeping all LaTeX formulas and technical accuracy intact.`,
    };

    const instruction = actionPrompts[String(action)] || actionPrompts.rephrase;
    const ai = getGeminiClient();

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction: `${instruction} Return ONLY the rewritten Markdown text without commentary or quotation marks.`,
      input: text,
      generation_config: { thinking_level: 'low' },
    });

    const rewritten = interaction.output_text?.trim();
    if (!rewritten) {
      return res.status(502).json({ error: 'Rewriter returned empty output.' });
    }

    return res.json({
      rewritten,
      tokensEstimated: Math.ceil((text.length + rewritten.length) / 3.5) + 60,
    });
  } catch (err) {
    console.error('rewrite-text error:', err);
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Rewrite failed.' });
  }
});

// --- Module 4: Automated Citation & Bibliography Generator (FR-4.4, REQ-10) ---
app.post('/api/ai/citations', rateLimiter(20), async (req, res) => {
  try {
    const { title, courseName, style = 'IEEE', topics = [] } = req.body || {};
    if (!title) {
      return res.status(400).json({ error: 'Document title is required to generate citations.' });
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction: `You are an academic research librarian. Generate 5 realistic, domain-accurate scholarly references (textbooks, IEEE/ACM/Elsevier/Nature papers, or authoritative standards) strictly formatted in ${style} citation style.`,
      input: `Paper Title: "${title}". Course: "${courseName || 'General Studies'}". Covered Sections: ${
        Array.isArray(topics) ? topics.join(', ') : ''
      }.`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            references: {
              type: 'array',
              items: { type: 'string' },
              description: `5 formatted ${style} bibliography entries.`,
            },
          },
          required: ['references'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{"references":[]}';
    const parsed = JSON.parse(raw);
    return res.json({
      references: Array.isArray(parsed.references) ? parsed.references : [],
      tokensEstimated: Math.ceil(raw.length / 3) + 120,
    });
  } catch (err) {
    console.error('citations error:', err);
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Citation generation failed.' });
  }
});

// --- Module 4: Automated Image & Diagram Fetching (FR-4.2: Wikimedia Commons + SVG Technical Diagram) ---
app.post('/api/media/fetch-visual', rateLimiter(25), async (req, res) => {
  try {
    const { topic, sectionTitle, preferDiagram = false } = req.body || {};
    const queryText = `${sectionTitle || ''} ${topic || ''}`.trim();
    if (!queryText) {
      return res.status(400).json({ error: 'Topic or section title is required.' });
    }

    // 1. Try Wikimedia Commons API when photo/open-source reference is preferred
    if (!preferDiagram) {
      try {
        const searchTerm = String(topic || sectionTitle).slice(0, 80);
        const wikiUrl =
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
          `&gsrnamespace=6&gsrsearch=${encodeURIComponent(searchTerm)}&gsrlimit=6` +
          `&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=800&format=json&origin=*`;

        const wikiRes = await fetch(wikiUrl, {
          headers: { 'User-Agent': 'AcademiCraftAI/1.0 (https://academicraft.local)' },
          signal: AbortSignal.timeout(4500),
        });

        if (wikiRes.ok) {
          const wikiJson = (await wikiRes.json()) as {
            query?: {
              pages?: Record<
                string,
                {
                  title?: string;
                  imageinfo?: Array<{
                    thumburl?: string;
                    url?: string;
                    mime?: string;
                    extmetadata?: {
                      Artist?: { value?: string };
                      LicenseShortName?: { value?: string };
                    };
                  }>;
                }
              >;
            };
          };
          const pages = Object.values(wikiJson?.query?.pages || {});
          for (const page of pages) {
            const info = page.imageinfo?.[0];
            if (
              info?.thumburl &&
              info.mime &&
              ['image/jpeg', 'image/png', 'image/svg+xml'].includes(info.mime)
            ) {
              const license = info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons';
              const cleanTitle = (page.title || '').replace(/^File:/, '').replace(/\.[^.]+$/, '');
              return res.json({
                source: 'wikimedia',
                imageUrl: info.thumburl,
                caption: cleanTitle || `Figure: ${sectionTitle}`,
                attribution: `Source: Wikimedia Commons (${license})`,
                tokensEstimated: 0,
              });
            }
          }
        }
      } catch {
        // Fall through cleanly to AI schematic diagram generation
      }
    }

    // 2. Generate crisp academic vector SVG diagram via Gemini
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction: `You are a scientific illustrator. Create a clean, publication-grade vector SVG diagram (viewBox="0 0 720 340") illustrating the requested academic concept or experimental setup.
Rules:
- Use crisp white background (#ffffff), slate ink strokes (#0f172a), cobalt accents (#1d4ed8), muted slate fills (#f1f5f9), and legible sans-serif labels (font-family="sans-serif", font-size="12" or "14").
- Include clean boxes, directional arrows, labeled components, or axes/curves appropriate for a university textbook figure.
- Ensure NO overlapping text and NO external URLs or scripts inside the SVG.
- Return valid JSON with svgMarkup, caption, and figureType.`,
      input: `Create a technical academic diagram for Section: "${sectionTitle}" in Document: "${topic}".`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            svgMarkup: {
              type: 'string',
              description: 'Complete valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 340">...</svg> string.',
            },
            caption: { type: 'string', description: 'Concise academic figure caption.' },
          },
          required: ['svgMarkup', 'caption'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    const svg = String(parsed.svgMarkup || '').trim();
    if (!svg.startsWith('<svg')) {
      return res.status(502).json({ error: 'Diagram generator produced invalid SVG.' });
    }

    // Strip any potential script tags defensively
    const safeSvg = svg.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`;

    return res.json({
      source: 'ai_diagram',
      imageUrl: dataUrl,
      caption: parsed.caption || `Schematic diagram: ${sectionTitle}`,
      attribution: 'Generated Academic Schematic',
      tokensEstimated: Math.ceil(raw.length / 3.5) + 120,
    });
  } catch (err) {
    console.error('fetch-visual error:', err);
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Visual generation failed.' });
  }
});

// --- Vite Middleware (Dev) or Static Bundle (Prod) ---
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AcademiCraft AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
