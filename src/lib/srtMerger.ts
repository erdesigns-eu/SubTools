import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { basename, dirname, extname, join } from 'path';
import { ffmpegBinary, runMediaCommand } from './ffmpeg.js';
import getLanguageInfo from './languages.js';

/** A subtitle track to mux into a media container. */
export interface SRTMergeEntry {
    /** SubRip document to add. */
    content: string;
    /** Language code or name stored in stream metadata. */
    language: string;
    /** Zero-based subtitle-stream index in the output container. */
    index: number;
}

/** Muxes SubRip subtitles into video containers without re-encoding audio or video. */
export default class SRTMerger {
    /** Creates a merger for a video file and optional output filename suffix. */
    public constructor(private readonly videoFile: string, private readonly outputSuffix = '_new') {}

    /** Merges subtitle tracks and cleans temporary files on success or failure. */
    public async mergeSubtitles(subtitles: readonly SRTMergeEntry[]): Promise<void> {
        if (!subtitles.length) throw new Error('At least one subtitle is required.');
        const directory = await mkdtemp(join(tmpdir(), 'subtools-'));
        try {
            const files = await Promise.all(subtitles.map(async (subtitle, index) => {
                const file = join(directory, `${index}.srt`);
                await writeFile(file, subtitle.content, 'utf8');
                return { file, subtitle, language: getLanguageInfo(subtitle.language) };
            }));
            const extension = extname(this.videoFile);
            const output = join(dirname(this.videoFile), `${basename(this.videoFile, extension)}${this.outputSuffix}${extension}`);
            const args = ['-v', 'error', '-n', '-i', this.videoFile];
            for (const item of files) args.push('-i', item.file);
            args.push('-map', '0');
            for (let index = 0; index < files.length; index++) args.push('-map', `${index + 1}:0`);
            args.push('-c', 'copy');
            const indexes = new Set<number>();
            for (const subtitle of subtitles) {
                if (!Number.isInteger(subtitle.index) || subtitle.index < 0 || indexes.has(subtitle.index)) {
                    throw new Error('Subtitle output indexes must be unique non-negative integers.');
                }
                indexes.add(subtitle.index);
            }
            for (let index = 0; index < files.length; index++) {
                const item = files[index]!;
                const streamIndex = item.subtitle.index;
                args.push(`-c:s:${streamIndex}`, extension.toLowerCase() === '.mkv' ? 'subrip' : 'mov_text');
                args.push(`-metadata:s:s:${streamIndex}`, `language=${item.language?.threeLetterCode ?? item.subtitle.language}`);
                args.push(`-metadata:s:s:${streamIndex}`, `title=${item.language?.languageName ?? item.subtitle.language}`);
            }
            if (extension.toLowerCase() === '.mp4') args.push('-movflags', '+faststart');
            args.push(output);
            await runMediaCommand(ffmpegBinary(), args);
        } finally { await rm(directory, { recursive: true, force: true }); }
    }
}
