import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import SRTParser, { formatTimestamp, timestampToSeconds } from '../dist/lib/srtParser.js';

describe('SRTParser', () => {
    it('parses BOM, CRLF, dot timestamps, cue settings, and multiline formatting', () => {
        const captions = new SRTParser().parse('\uFEFF1\r\n0:00:01.5 --> 00:00:03,050 position:50%\r\n<i>Hello</i>\r\nworld\r\n\r\n2\r\n00:01:00,000 --> 00:01:01,000\r\nNext');
        assert.equal(captions.length, 2);
        assert.deepEqual(captions[0], { id: '1', startTime: '00:00:01,500', startSeconds: 1.5, endTime: '00:00:03,050', endSeconds: 3.05, text: '<i>Hello</i>\nworld' });
        assert.equal(captions[1]?.text, 'Next');
    });

    it('round-trips caption order, timing, and all line breaks', () => {
        const parser = new SRTParser('\r\n');
        const input = '10\n00:00:01,000 --> 00:00:02,000\nline 1\nline 2';
        assert.equal(parser.stringify(parser.parse(input)), '10\r\n00:00:01,000 --> 00:00:02,000\r\nline 1\r\nline 2\r\n\r\n');
    });

    it('rejects malformed blocks and reversed time ranges', () => {
        assert.throws(() => new SRTParser().parse('1\nnot timing\ntext'), /Malformed SRT block 1/);
        assert.throws(() => new SRTParser().parse('1\n00:00:02,000 --> 00:00:01,000\ntext'), /precedes/);
        assert.throws(() => new SRTParser().parse('1\n00:00:01,000 --> 00:00:02,000\none\n\n1\n00:00:03,000 --> 00:00:04,000\ntwo'), /duplicate caption ID/);
    });

    it('parses and formats timestamps precisely', () => {
        assert.equal(timestampToSeconds('12:34:56,789'), 45296.789);
        assert.equal(formatTimestamp('1:02:03.4'), '01:02:03,400');
        assert.throws(() => timestampToSeconds('00:99:00,000'), /Invalid/);
    });
});
