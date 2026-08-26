import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import SRTOpenAI from '../dist/translators/srtOpenAI.js';

describe('SRTOpenAI', () => {
    it('uses the Responses API with a strict schema and restores source ordering', async () => {
        let requestBody;
        const fetchImplementation = async (_input, init) => {
            requestBody = JSON.parse(String(init?.body));
            return new Response(JSON.stringify({ output: [{ content: [{ text: '{"2":"Twee","1":"Een"}' }] }] }), { status: 200, headers: { 'content-type': 'application/json' } });
        };
        const translator = new SRTOpenAI({ apiKey: 'test-key', fetchImplementation });
        const result = await translator.translate([{ id: '1', text: 'One' }, { id: '2', text: 'Two' }], 'English', 'Dutch');
        assert.deepEqual(result, [{ id: '1', text: 'Een' }, { id: '2', text: 'Twee' }]);
        assert.equal(requestBody.text.format.type, 'json_schema');
        assert.deepEqual(requestBody.text.format.schema.required, ['1', '2']);
        assert.equal(requestBody.text.format.schema.additionalProperties, false);
    });

    it('reports API errors, retry information, refusals, and malformed translation JSON', async () => {
        const rateLimited = new SRTOpenAI({ apiKey: 'test-key', fetchImplementation: async () => new Response(JSON.stringify({ error: { message: 'slow down' } }), { status: 429, headers: { 'retry-after': '3' } }) });
        await assert.rejects(rateLimited.translate([{ id: '1', text: 'One' }], 'en', 'nl'), /429: slow down \(retry after 3s\)/);

        const refused = new SRTOpenAI({ apiKey: 'test-key', fetchImplementation: async () => new Response(JSON.stringify({ output: [{ content: [{ refusal: 'Not available' }] }] }), { status: 200 }) });
        await assert.rejects(refused.translate([{ id: '1', text: 'One' }], 'en', 'nl'), /refused.*Not available/i);

        const malformed = new SRTOpenAI({ apiKey: 'test-key', fetchImplementation: async () => new Response(JSON.stringify({ output_text: 'not json' }), { status: 200 }) });
        await assert.rejects(malformed.translate([{ id: '1', text: 'One' }], 'en', 'nl'), /malformed translation JSON/);
    });
});
