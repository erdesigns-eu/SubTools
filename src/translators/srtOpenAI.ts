import type { SRTTranslateCaption, SRTTranslateMethod } from '../lib/srtTranslator.js';

/** Models shown by the interactive settings menu; `OPENAI_MODEL` may select another compatible model. */
export const openAIModels = ['gpt-4o-mini', 'gpt-4o'] as const;
/** A model identifier accepted by the OpenAI Responses API. */
export type OpenAIModel = string;
/** An OpenAI API key read from `OPENAI_API_KEY`. */
export type OpenAIApiKey = string;
/** Produces translation instructions for a language pair. */
export type OpenAITranslatePrompt = (sourceLanguage: string, targetLanguage: string) => string;
/** Configuration for the focused OpenAI subtitle translator. */
export interface SRTOpenAIParams {
    /** API credential; defaults to `OPENAI_API_KEY`. */
    apiKey?: OpenAIApiKey;
    /** Model identifier; defaults to `OPENAI_MODEL` or `gpt-4o-mini`. */
    model?: OpenAIModel;
    /** Optional replacement for the concise translation prompt. */
    prompt?: OpenAITranslatePrompt;
    /** Optional fetch implementation for compatible runtimes and tests. */
    fetchImplementation?: typeof fetch;
}

const defaultPrompt: OpenAITranslatePrompt = (source, target) => `Translate the values of the supplied JSON object from ${source} to ${target}. Preserve every key, markup, line break, tone, and meaning. Return only a valid JSON object with exactly the same keys.`;
/** Minimal Responses API payload consumed by the translator. */
interface ResponsesPayload {
    /** Convenience output field returned by some compatible runtimes. */
    output_text?: unknown;
    /** API error details. */
    error?: ResponsesError;
    /** Response items containing generated text or refusals. */
    output?: ResponsesOutput[];
}
/** Error object returned by the Responses API. */
interface ResponsesError {
    /** Human-readable API error message. */
    message?: unknown;
}
/** Generated Responses API output item. */
interface ResponsesOutput {
    /** Text or refusal content emitted for the item. */
    content?: ResponsesContent[];
}
/** Generated text or refusal within a response item. */
interface ResponsesContent {
    /** Generated output text. */
    text?: unknown;
    /** Model refusal message. */
    refusal?: unknown;
}

/** Translates caption batches with the OpenAI Responses API and validates its structured output. */
export default class SRTOpenAI {
    /** API credential sent in the Authorization header. */
    private readonly apiKey: string;
    /** Responses API model identifier. */
    private readonly model: string;
    /** Function that creates translation instructions. */
    private readonly prompt: OpenAITranslatePrompt;
    /** Fetch implementation, replaceable for deterministic tests. */
    private readonly request: typeof fetch;

    /** Creates a translator; credentials default to `OPENAI_API_KEY`. */
    public constructor(params: SRTOpenAIParams = {}) {
        this.apiKey = params.apiKey ?? process.env.OPENAI_API_KEY ?? '';
        if (!this.apiKey) throw new Error('OPENAI_API_KEY is required for OpenAI translation.');
        this.model = params.model ?? process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
        this.prompt = params.prompt ?? defaultPrompt;
        this.request = params.fetchImplementation ?? fetch;
    }

    /** Translates one caption batch and rejects missing, extra, or malformed values. */
    public translate: SRTTranslateMethod = async (captions, sourceLanguage, targetLanguage): Promise<SRTTranslateCaption[]> => {
        if (captions.length === 0) return [];
        const input = Object.fromEntries(captions.map(({ id, text }) => [id, text]));
        const properties = Object.fromEntries(captions.map(({ id }) => [id, { type: 'string' }]));
        let response: Response;
        try {
            response = await this.request('https://api.openai.com/v1/responses', {
                method: 'POST',
                headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
                body: JSON.stringify({
                    model: this.model,
                    instructions: this.prompt(sourceLanguage, targetLanguage),
                    input: JSON.stringify(input),
                    text: { format: { type: 'json_schema', name: 'subtitle_translations', strict: true, schema: { type: 'object', properties, required: captions.map(({ id }) => id), additionalProperties: false } } },
                }),
            });
        } catch (error) { throw new Error(`OpenAI request failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error }); }
        const retry = response.headers.get('retry-after');
        const raw = await response.text();
        let payload: ResponsesPayload;
        try { payload = JSON.parse(raw) as ResponsesPayload; } catch { throw new Error(`OpenAI returned a non-JSON response (HTTP ${response.status}).`); }
        if (!response.ok) {
            const message = typeof payload.error?.message === 'string' ? payload.error.message : response.statusText;
            throw new Error(`OpenAI API error ${response.status}: ${message}${retry ? ` (retry after ${retry}s)` : ''}`);
        }
        const text = typeof payload.output_text === 'string' ? payload.output_text : payload.output?.flatMap(item => item.content ?? []).find(item => typeof item.text === 'string')?.text;
        const refusal = payload.output?.flatMap(item => item.content ?? []).find(item => typeof item.refusal === 'string')?.refusal;
        if (typeof refusal === 'string') throw new Error(`OpenAI refused the translation request: ${refusal}`);
        if (typeof text !== 'string') throw new Error('OpenAI response did not contain output text.');
        let translated: unknown;
        try { translated = JSON.parse(text); } catch (error) { throw new Error('OpenAI returned malformed translation JSON.', { cause: error }); }
        if (!translated || typeof translated !== 'object' || Array.isArray(translated)) throw new Error('OpenAI translation output must be a JSON object.');
        const record = translated as Record<string, unknown>;
        const expected = new Set(captions.map(({ id }) => id));
        if (Object.keys(record).some(key => !expected.has(key))) throw new Error('OpenAI translation output contained unexpected caption IDs.');
        return captions.filter(({ id }) => typeof record[id] === 'string').map(({ id }) => ({ id, text: record[id] as string }));
    };
}
