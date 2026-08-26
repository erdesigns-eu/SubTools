import { ffmpegBinary, ffprobeBinary, runMediaCommand } from './ffmpeg.js';

/** Metadata for one embedded subtitle stream. */
export interface SRTEntry {
    /** Language tag reported by ffprobe, or `und` when absent. */
    language: string;
    /** Optional human-readable stream title. */
    title?: string;
    /** Conventional filename extension for the stream codec. */
    extension: string;
    /** Absolute input stream index used by ffmpeg mapping. */
    index: number;
}
/** Minimal ffprobe stream shape consumed by SubTools. */
interface ProbeStream {
    /** Absolute stream index. */
    index?: number;
    /** ffmpeg codec identifier. */
    codec_name?: string;
    /** Media stream category. */
    codec_type?: string;
    /** Optional stream metadata. */
    tags?: ProbeStreamTags;
}
/** Stream metadata fields used by subtitle discovery. */
interface ProbeStreamTags {
    /** Optional ISO language tag. */
    language?: string;
    /** Optional human-readable stream title. */
    title?: string;
}
/** Minimal ffprobe JSON document consumed by SubTools. */
interface ProbeOutput {
    /** Discovered media streams. */
    streams?: ProbeStream[];
}
const CODEC_EXTENSIONS: Readonly<Record<string, string>> = { subrip: 'srt', srt: 'srt', webvtt: 'vtt', ass: 'ass', ssa: 'ssa', mov_text: 'srt', microdvd: 'sub', sami: 'smi', realtext: 'rt', hdmv_pgs_subtitle: 'sup', dvd_subtitle: 'sub', text: 'txt' };

/** Inspects and extracts subtitle streams through external ffprobe and ffmpeg binaries. */
export default class SRTExtractor {
    /** Creates an extractor for a video file. */
    public constructor(private readonly videoFile: string) {}

    /** Lists subtitle streams; `srtOnly` restricts results to text that is already SubRip. */
    public async listSubtitles(srtOnly = false): Promise<SRTEntry[]> {
        const output = await runMediaCommand(ffprobeBinary(), ['-v', 'error', '-show_streams', '-of', 'json', this.videoFile]);
        let metadata: ProbeOutput;
        try { metadata = JSON.parse(output) as ProbeOutput; } catch (error) { throw new Error('ffprobe returned malformed JSON.', { cause: error }); }
        return (metadata.streams ?? []).filter(stream => stream.codec_type === 'subtitle' && (!srtOnly || stream.codec_name === 'subrip')).map(stream => {
            if (stream.index === undefined) throw new Error('ffprobe returned a subtitle stream without an index.');
            const entry: SRTEntry = { language: stream.tags?.language || 'und', extension: CODEC_EXTENSIONS[stream.codec_name ?? ''] ?? 'bin', index: stream.index };
            if (stream.tags?.title) entry.title = stream.tags.title;
            return entry;
        });
    }

    /** Extracts the selected absolute stream index and converts it to SubRip text. */
    public async extractSubtitle(streamIndex: number): Promise<string> {
        if (!Number.isInteger(streamIndex) || streamIndex < 0) throw new RangeError('Subtitle stream index must be a non-negative integer.');
        return runMediaCommand(ffmpegBinary(), ['-v', 'error', '-i', this.videoFile, '-map', `0:${streamIndex}`, '-f', 'srt', 'pipe:1']);
    }
}
