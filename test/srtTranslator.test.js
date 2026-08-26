import assert from 'node:assert/strict';
import { it } from 'node:test';
import SRTTranslator from '../dist/lib/srtTranslator.js';

it('batches translations, retries omissions, and preserves source order and timing', async () => {
    const calls = [];
    const translator = new SRTTranslator({ batchSize: 2, concurrentRequests: 2, translateMethod: async captions => {
        calls.push(captions.map(item => item.id));
        if (captions.length === 2 && captions[0]?.id === '1') return [{ id: '2', text: 'T2' }];
        return captions.map(item => ({ id: item.id, text: `T${item.id}` }));
    }});
    const captions = [1, 2, 3].map(value => ({ id: String(value), startTime: `00:00:0${value},000`, startSeconds: value, endTime: `00:00:0${value + 1},000`, endSeconds: value + 1, text: `S${value}` }));
    const result = await translator.translate(captions);
    assert.deepEqual(result.map(item => item.text), ['T1', 'T2', 'T3']);
    assert.deepEqual(result.map(item => item.startTime), captions.map(item => item.startTime));
    assert.ok(calls.some(call => call.length === 1 && call[0] === '1'));
});
