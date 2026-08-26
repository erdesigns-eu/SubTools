/** A parsed SubRip caption with its original identifier and normalized timestamps. */
export interface SRTCaption {
    /** Caption identifier exactly as supplied. */
    id: string;
    /** Normalized start timestamp. */
    startTime: string;
    /** Start time expressed in seconds. */
    startSeconds: number;
    /** Normalized end timestamp. */
    endTime: string;
    /** End time expressed in seconds. */
    endSeconds: number;
    /** Caption payload, including internal line breaks and markup. */
    text: string;
}

const TIMESTAMP = /^(\d{1,}):(\d{2}):(\d{2})[,.](\d{1,3})$/;
const TIMING_LINE = /^\s*(\d{1,}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,}:\d{2}:\d{2}[,.]\d{1,3})(?:\s+.*)?$/;

/** Converts a valid SubRip timestamp to seconds. */
export function timestampToSeconds(timestamp: string): number {
    const match = TIMESTAMP.exec(timestamp);
    if (!match) throw new Error(`Invalid SRT timestamp: "${timestamp}"`);
    const [, hoursText, minutesText, secondsText, millisecondsText] = match;
    const hours = Number(hoursText);
    const minutes = Number(minutesText);
    const seconds = Number(secondsText);
    if (minutes > 59 || seconds > 59) throw new Error(`Invalid SRT timestamp: "${timestamp}"`);
    const milliseconds = Number(millisecondsText!.padEnd(3, '0'));
    return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000;
}

/** Normalizes a valid SubRip timestamp to `HH:MM:SS,mmm`. */
export function formatTimestamp(timestamp: string): string {
    const match = TIMESTAMP.exec(timestamp);
    if (!match) throw new Error(`Invalid SRT timestamp: "${timestamp}"`);
    timestampToSeconds(timestamp);
    return `${match[1]!.padStart(2, '0')}:${match[2]}:${match[3]},${match[4]!.padEnd(3, '0')}`;
}

/** Parses and serializes SubRip subtitle data without changing caption order. */
export default class SRTParser {
    /** Creates a parser that uses the selected newline sequence when serializing. */
    public constructor(private readonly EOL: string = '\n') {}

    /** Parses SRT data and rejects malformed caption blocks instead of silently dropping them. */
    public parse(data: string): SRTCaption[] {
        const normalized = data.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
        if (!normalized) return [];
        const blocks = normalized.split(/\n{2,}/);
        const captions = blocks.map((block, blockIndex) => {
            const lines = block.split('\n');
            if (lines.length < 3) throw new Error(`Malformed SRT block ${blockIndex + 1}: expected an ID, timing line, and text.`);
            const id = lines[0]!.trim();
            const timing = TIMING_LINE.exec(lines[1]!);
            if (!id || !timing) throw new Error(`Malformed SRT block ${blockIndex + 1}: invalid ID or timing line.`);
            const startTime = formatTimestamp(timing[1]!);
            const endTime = formatTimestamp(timing[2]!);
            const startSeconds = timestampToSeconds(startTime);
            const endSeconds = timestampToSeconds(endTime);
            if (endSeconds < startSeconds) throw new Error(`Malformed SRT block ${blockIndex + 1}: end time precedes start time.`);
            return { id, startTime, startSeconds, endTime, endSeconds, text: lines.slice(2).join('\n') };
        });
        const identifiers = new Set<string>();
        for (const caption of captions) {
            if (identifiers.has(caption.id)) throw new Error(`Malformed SRT: duplicate caption ID "${caption.id}".`);
            identifiers.add(caption.id);
        }
        return captions;
    }

    /** Serializes captions while preserving identifiers, timing, order, and multiline text. */
    public stringify(captions: readonly SRTCaption[]): string {
        return captions.map(({ id, startTime, endTime, text }) =>
            `${id}${this.EOL}${startTime} --> ${endTime}${this.EOL}${text.replace(/\r\n?|\n/g, this.EOL)}`
        ).join(this.EOL + this.EOL) + (captions.length ? this.EOL + this.EOL : '');
    }
}
