import { spawn } from 'child_process';

/** Runs an external media command and returns its standard output. */
export function runMediaCommand(command: string, args: readonly string[]): Promise<string> {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        const stdout: Buffer[] = [];
        const stderr: Buffer[] = [];
        child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
        child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
        child.once('error', error => reject(new Error(`Could not start ${command}: ${error.message}`, { cause: error })));
        child.once('close', (code, signal) => {
            if (code === 0) resolve(Buffer.concat(stdout).toString('utf8'));
            else reject(new Error(`${command} failed (${signal ? `signal ${signal}` : `exit ${code}`}): ${Buffer.concat(stderr).toString('utf8').trim()}`));
        });
    });
}

/** Returns the configured ffmpeg executable name or path. */
export function ffmpegBinary(): string { return process.env.FFMPEG_PATH || 'ffmpeg'; }
/** Returns the configured ffprobe executable name or path. */
export function ffprobeBinary(): string { return process.env.FFPROBE_PATH || 'ffprobe'; }
