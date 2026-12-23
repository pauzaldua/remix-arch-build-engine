/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Nano Banana 3 over the Gemini API (generativelanguage.googleapis.com).
// The API key stays strictly on this server and is never sent to the browser.
import { AsyncLocalStorage } from 'node:async_hooks';
import { ALL_ASPECTS } from '../shared/presets.ts';
import { getGeminiApiKey, redactApiKey, resolveAllowedModel } from './security.ts';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
export const DEFAULT_MODEL = 'gemini-nano-banana-3';

export const ALLOWED_IMAGE_MODELS: ReadonlySet<string> = new Set([
  'gemini-nano-banana-3',
  'gemini-3.1-flash-image-preview',
  'gemini-3-pro-image-preview',
  'gemini-2.5-flash-image',
]);

const ALLOWED_ASPECTS: ReadonlySet<string> = new Set(ALL_ASPECTS);
const ALLOWED_SIZES: ReadonlySet<string> = new Set(['1K', '2K']);

export const getModel = (requested?: unknown): string =>
  resolveAllowedModel(requested, ALLOWED_IMAGE_MODELS, DEFAULT_MODEL);

export interface GenerateRequest {
  prompt: string;
  images?: { data: string; mimeType?: string }[]; // base64, no data: prefix
  aspectRatio?: string;
  imageSize?: string; // "1K" | "2K"
  model?: string;
  textOnlyOk?: boolean;
}

export interface GenerateResult {
  image: string | null; // base64
  mimeType: string | null;
  text: string;
  ms: number;
  model: string;
}

export interface GeminiError extends Error {
  status?: number;
  retryAfter?: string;
  reason?: string;
}

/** The request that is waiting for this call: when the browser cancels it, the call to the model is aborted too. */
export const callCtx = new AsyncLocalStorage<{ signal: AbortSignal }>();

export async function generate(req: GenerateRequest, tries = 3): Promise<GenerateResult> {
  for (let i = 1; ; i++) {
    try {
      return await generateOnce(req);
    } catch (err: unknown) {
      const e = err as GeminiError;
      const msg = String(e?.message || e);
      if (callCtx.getStore()?.signal.aborted) {
        throw Object.assign(new Error('Cancelled'), { status: 499 });
      }
      const retryable =
        e?.status === 429 ||
        (typeof e?.status === 'number' && e.status >= 500) ||
        /input token count exceeds|HTTP 5\d\d|HTTP 429|Network error|No image in response/i.test(msg);
      if (!retryable || i >= tries) {
        throw e;
      }
      console.warn(`[abe] retry ${i}/${tries - 1}: ${msg.slice(0, 120)}`);
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}

async function generateOnce(req: GenerateRequest): Promise<GenerateResult> {
  const key = getGeminiApiKey();
  if (!key) {
    throw Object.assign(new Error('Gemini API key is not configured on the server.'), {
      status: 500,
    });
  }

  const model = getModel(req.model);
  const aspectRatio =
    typeof req.aspectRatio === 'string' && ALLOWED_ASPECTS.has(req.aspectRatio)
      ? req.aspectRatio
      : '1:1';
  const imageSize =
    typeof req.imageSize === 'string' && ALLOWED_SIZES.has(req.imageSize) ? req.imageSize : '2K';

  const parts: Array<Record<string, unknown>> = [{ text: req.prompt }];
  for (const img of req.images || []) {
    parts.push({
      inline_data: {
        mime_type: img.mimeType || 'image/png',
        data: img.data,
      },
    });
  }

  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE', 'TEXT'],
      imageConfig: { aspectRatio, imageSize },
    },
  };

  const t0 = Date.now();
  let res: Response;
  const ctxSignal = callCtx.getStore()?.signal;
  const signal = ctxSignal
    ? AbortSignal.any([AbortSignal.timeout(300_000), ctxSignal])
    : AbortSignal.timeout(300_000);

  try {
    res = await fetch(
      `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify(body),
        redirect: 'error',
        signal,
      },
    );
  } catch (err: unknown) {
    const safeMsg = redactApiKey(err, key);
    throw Object.assign(new Error(`Network error reaching Gemini API: ${safeMsg}`), {
      status: 500,
    });
  }

  const ms = Date.now() - t0;
  const raw = await res.text();
  if (!res.ok) {
    const detail = redactApiKey(shortError(raw), key);
    const retryAfter = res.headers.get('retry-after') || undefined;
    throw Object.assign(new Error(`HTTP ${res.status} from ${model}: ${detail}`), {
      status: res.status,
      retryAfter,
    });
  }

  let payload: {
    candidates?: Array<{
      finishReason?: string;
      content?: {
        parts?: Array<{
          thought?: boolean;
          text?: string;
          inlineData?: { data?: string; mimeType?: string };
          inline_data?: { data?: string; mime_type?: string };
        }>;
      };
    }>;
    promptFeedback?: { blockReason?: string };
  };
  try {
    payload = JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Invalid JSON response from Gemini API.'), {
      status: 500,
    });
  }

  const texts: string[] = [];
  let image: string | null = null;
  let mimeType: string | null = null;
  for (const cand of payload.candidates || []) {
    for (const part of cand.content?.parts || []) {
      if (part.thought) continue;
      const blob = part.inlineData || part.inline_data;
      if (blob?.data && !image) {
        image = blob.data;
        mimeType =
          ('mimeType' in blob ? blob.mimeType : undefined) ||
          ('mime_type' in blob ? blob.mime_type : undefined) ||
          'image/png';
      } else if (part.text) {
        texts.push(part.text);
      }
    }
  }

  if (!image && !(req.textOnlyOk && texts.length)) {
    const reason = payload.promptFeedback?.blockReason || payload.candidates?.[0]?.finishReason;
    const blocked = /PROHIBITED|SAFETY|BLOCKLIST|SPII|IMAGE_SAFETY|RECITATION/i.test(
      String(reason),
    );
    const msg = blocked
      ? `Blocked by the model's safety filter (${reason}). Try generating again, rewording the prompt, or adjusting the reference image.`
      : `No image in response (reason: ${reason || 'unknown'}).`;
    throw Object.assign(new Error(`${msg} ${texts.join(' ').slice(0, 300)}`.trim()), {
      status: 500,
      reason: String(reason || ''),
    });
  }

  return { image, mimeType, text: texts.join('\n'), ms, model };
}

function shortError(text: string): string {
  const msg = text.match(/"message":\s*"([^"]+)"/);
  const reason = text.match(/"reason":\s*"([^"]+)"/);
  if (!msg) return text.slice(0, 240);
  return `${reason ? `${reason[1]}: ` : ''}${msg[1].slice(0, 200)}`;
}
