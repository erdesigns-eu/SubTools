# SubTools

SubTools is a small, cross-platform TypeScript command-line utility for working with SubRip subtitles. It can parse and translate `.srt` files, inspect and extract embedded subtitle streams, and mux translated subtitles into MKV or MP4 video files. The runtime code uses only APIs shared by modern Node.js and ERD-TSVM and has no production npm dependencies.

## Status and features

The interactive **Single** workflow is usable and maintained. It supports:

- strict, formatting-preserving SRT parsing and serialization;
- batched OpenAI translation with bounded concurrency;
- subtitle discovery and extraction with `ffprobe` and `ffmpeg`;
- lossless audio/video stream copying while adding subtitles to MKV or MP4; and
- configurable translation batch size and concurrency.

Multi-file processing remains a planned feature. Google AI, DeepL, and Google Translate appear in the legacy settings menu but are not implemented translation providers.

## Prerequisites

- Node.js 22 or newer (Node.js 24 LTS is recommended), or a compatible ERD-TSVM build.
- `ffmpeg` and `ffprobe` on `PATH` for video operations. Alternatively set `FFMPEG_PATH` and `FFPROBE_PATH` to executable paths.
- An OpenAI API key for translation.

## Installation

```sh
git clone https://github.com/erdesigns-eu/SubTools.git
cd SubTools
npm install
npm run build
```

This project is private package metadata and is not intended to be published to npm.

## Configuration

Set OpenAI credentials in the environment; the OpenAI API key is never stored by SubTools:

```sh
# macOS/Linux
export OPENAI_API_KEY="your-api-key"
export OPENAI_MODEL="gpt-4o-mini" # optional

# PowerShell
$env:OPENAI_API_KEY="your-api-key"
$env:OPENAI_MODEL="gpt-4o-mini" # optional
```

The Settings menu writes preferences to the ignored `settings.json` file. OpenAI settings are non-secret; legacy settings for providers that are not yet implemented may still contain their provider keys. Environment variables supported by working features are `OPENAI_API_KEY`, `OPENAI_MODEL`, `FFMPEG_PATH`, and `FFPROBE_PATH`.

## Usage

Start the interactive CLI:

```sh
npm start
```

Choose **Single**, then:

- **Translate** to translate an SRT file and write `<name>.<language>.srt`;
- **Extract** to select an embedded subtitle stream;
- **Merge** to add an SRT file and create `<video>_new.<extension>`; or
- **All** to extract, translate, and merge in one workflow.

Paths containing spaces are supported. Existing media streams are copied rather than re-encoded.

## Development

```sh
npm run check   # strict TypeScript type-check
npm run build   # clean and compile to dist/
npm test        # build and run Node's built-in tests
```

## Known limitations

- Multi-file mode and non-OpenAI translation providers are not implemented.
- Image-based subtitle codecs cannot be meaningfully converted to SRT without OCR.
- Container and codec combinations vary; test generated media before replacing originals. SubTools always writes a suffixed output and does not overwrite the input.
- OpenAI and real media integration require external services/binaries and are not exercised by unit tests.

## License

[The Unlicense](LICENSE).
