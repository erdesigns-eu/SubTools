import { access, readFile as readTextFile, writeFile as writeTextFile } from 'fs/promises';
import { existsSync } from 'fs';
import { createInterface } from 'readline/promises';

/** Console banner displayed by the interactive CLI. */
export default `
███████╗██╗   ██╗██████╗ ████████╗ ██████╗  ██████╗ ██╗     ███████╗
██╔════╝██║   ██║██╔══██╗╚══██╔══╝██╔═══██╗██╔═══██╗██║     ██╔════╝
███████╗██║   ██║██████╔╝   ██║   ██║   ██║██║   ██║██║     ███████╗
╚════██║██║   ██║██╔══██╗   ██║   ██║   ██║██║   ██║██║     ╚════██║
███████║╚██████╔╝██████╔╝   ██║   ╚██████╔╝╚██████╔╝███████╗███████║
╚══════╝ ╚═════╝ ╚═════╝    ╚═╝    ╚═════╝  ╚═════╝ ╚══════╝╚══════╝`.trim();

/** Persisted application settings. API credentials are intentionally excluded. */
export interface Settings {
    /** Translation provider identifier. */
    translator?: string;
    /** Number of captions sent in each translation request. */
    batchSize?: number;
    /** Maximum number of translation requests in flight. */
    concurrentRequests?: number;
    /** Non-secret OpenAI preferences. */
    openai?: OpenAISettings;
    /** Legacy Google AI preferences. */
    googleai?: GoogleAISettings;
    /** Legacy DeepL preferences. */
    deepl?: DeepLSettings;
}
/** Non-secret OpenAI preferences stored locally. */
export interface OpenAISettings {
    /** Responses API model identifier. */
    model?: string;
}
/** Legacy Google AI preferences retained for settings-file compatibility. */
export interface GoogleAISettings {
    /** Google AI API credential. */
    apiKey: string;
    /** Google AI model identifier. */
    model: string;
}
/** Legacy DeepL preferences retained for settings-file compatibility. */
export interface DeepLSettings {
    /** DeepL API credential. */
    apiKey: string;
}
const settingsFilename = 'settings.json';
let rl: ReturnType<typeof createInterface> | undefined;

/** Prompts until input passes the optional validator. */
export async function askQuestion(query: string, validator?: (answer: string) => boolean, errorMessage?: string): Promise<string> {
    while (true) {
        rl ??= createInterface({ input: process.stdin, output: process.stdout });
        const answer = (await rl.question(query)).trim();
        if (!validator || validator(answer)) return answer;
        if (errorMessage) console.error(errorMessage);
    }
}
/** Closes the shared interactive input interface. */
export function closeRL(): void { rl?.close(); rl = undefined; }
/** Creates a case-insensitive validator accepting labels or their one-based menu positions. */
export function createValidator(valid: readonly string[]): (answer: string) => boolean {
    const accepted = new Set(valid.flatMap((value, index) => [value.toLowerCase(), String(index + 1)]));
    return answer => accepted.has(answer.toLowerCase());
}
/** Tests asynchronously whether a filesystem path exists. */
export async function fileExists(filename: string): Promise<boolean> { try { await access(filename); return true; } catch { return false; } }
/** Tests synchronously whether a filesystem path exists. */
export function fileExistsSync(filename: string): boolean { return existsSync(filename); }
/** Reads a UTF-8 text file. */
export function readFile(filename: string): Promise<string> { return readTextFile(filename, 'utf8'); }
/** Writes a UTF-8 text file. */
export function writeFile(filename: string, data: string): Promise<void> { return writeTextFile(filename, data, 'utf8'); }
/** Reads settings, returning defaults when the optional file is absent. */
export async function readSettings(): Promise<Settings> {
    try { return JSON.parse(await readFile(settingsFilename)) as Settings; }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
        throw new Error(`Could not read ${settingsFilename}. Ensure it contains valid JSON.`, { cause: error });
    }
}
/** Writes non-secret application settings. */
export function writeSettings(data: Settings): Promise<void> { return writeFile(settingsFilename, `${JSON.stringify(data, null, 2)}\n`); }
/** Clears the terminal and prints replacement text. */
export function clearTerminal(text: string): void { console.clear(); console.log(text); }
/** Returns the configured translation provider name. */
export async function getTranslator(): Promise<string> { return (await readSettings()).translator ?? 'openai'; }
/** Returns a validated translation batch size. */
export async function getBatchSize(): Promise<number> { const value = (await readSettings()).batchSize; return Number.isInteger(value) && value! > 0 ? value! : 10; }
/** Returns a validated maximum request concurrency. */
export async function getConcurrentRequests(): Promise<number> { const value = (await readSettings()).concurrentRequests; return Number.isInteger(value) && value! > 0 ? value! : 5; }
/** Returns provider settings, supplemented with environment configuration. */
export async function getTranslatorSettings(translator: string): Promise<Record<string, string | undefined>> {
    if (translator !== 'openai') return {};
    return { apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL ?? (await readSettings()).openai?.model ?? 'gpt-4o-mini' };
}
/** Formats a duration in seconds as `HH:MM:SS`. */
export function formatDuration(seconds: number): string { const value = Math.max(0, Math.floor(seconds)); return `${Math.floor(value / 3600).toString().padStart(2, '0')}:${Math.floor(value % 3600 / 60).toString().padStart(2, '0')}:${(value % 60).toString().padStart(2, '0')}`; }
