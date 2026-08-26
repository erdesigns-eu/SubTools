import { EventEmitter } from 'events';
import { formatDuration } from './common.js';
import type { SRTCaption } from './srtParser.js';

/** Configuration for subtitle batching and translation. */
export interface SRTTranslatorParams {
    /** Maximum number of captions in one provider request. */
    batchSize?: number;
    /** Maximum number of provider requests in flight. */
    concurrentRequests?: number;
    /** Language translated from. */
    sourceLanguage?: string;
    /** Language translated to. */
    targetLanguage?: string;
    /** Provider function invoked for each caption batch. */
    translateMethod: SRTTranslateMethod;
}
/** The minimal caption passed to translation providers. */
export type SRTTranslateCaption = Pick<SRTCaption, 'id' | 'text'>;
/** A provider function that translates one ordered caption batch. */
export type SRTTranslateMethod = (captions: readonly SRTTranslateCaption[], sourceLanguage: string, targetLanguage: string) => Promise<SRTTranslateCaption[]>;

/** Translates captions in bounded concurrent batches and preserves their original order and timing. */
export default class SRTTranslator extends EventEmitter {
    /** Maximum number of captions per provider request. */
    private readonly batchSize: number;
    /** Maximum number of provider requests in flight. */
    private readonly concurrentRequests: number;
    /** Language translated from. */
    private readonly sourceLanguage: string;
    /** Language translated to. */
    private readonly targetLanguage: string;
    /** Provider function used to translate each batch. */
    private readonly translateMethod: SRTTranslateMethod;

    /** Creates a translator and validates its batching limits. */
    public constructor(params: SRTTranslatorParams) {
        super();
        this.batchSize = params.batchSize ?? 500;
        this.concurrentRequests = params.concurrentRequests ?? 10;
        if (!Number.isInteger(this.batchSize) || this.batchSize < 1) throw new RangeError('batchSize must be a positive integer.');
        if (!Number.isInteger(this.concurrentRequests) || this.concurrentRequests < 1) throw new RangeError('concurrentRequests must be a positive integer.');
        this.sourceLanguage = params.sourceLanguage ?? 'en';
        this.targetLanguage = params.targetLanguage ?? 'nl';
        this.translateMethod = params.translateMethod;
    }

    /** Translates all captions, retaining original text if a provider omits it after one retry. */
    public async translate(captions: readonly SRTCaption[]): Promise<SRTCaption[]> {
        const batches: SRTTranslateCaption[][] = [];
        for (let index = 0; index < captions.length; index += this.batchSize) {
            batches.push(captions.slice(index, index + this.batchSize).map(({ id, text }) => ({ id, text })));
        }
        const started = Date.now();
        this.emit('start', { captions: captions.length, batches: batches.length });
        const results = new Map<string, string>();
        let next = 0;
        const worker = async (): Promise<void> => {
            while (next < batches.length) {
                const batch = batches[next++]!;
                const first = await this.translateMethod(batch, this.sourceLanguage, this.targetLanguage);
                for (const item of first) results.set(item.id, item.text);
                const missing = batch.filter(({ id }) => !results.has(id));
                if (missing.length) {
                    const retry = await this.translateMethod(missing, this.sourceLanguage, this.targetLanguage);
                    for (const item of retry) results.set(item.id, item.text);
                }
            }
        };
        await Promise.all(Array.from({ length: Math.min(this.concurrentRequests, batches.length) }, worker));
        const missingIds = captions.filter(({ id }) => !results.has(id)).map(({ id }) => id);
        if (missingIds.length) this.emit('error', `Translation omitted caption IDs: ${missingIds.join(', ')}`);
        const durationMs = Date.now() - started;
        this.emit('finish', { durationMs, durationFormatted: formatDuration(durationMs / 1000) });
        return captions.map(caption => ({ ...caption, text: results.get(caption.id) ?? caption.text }));
    }
}
