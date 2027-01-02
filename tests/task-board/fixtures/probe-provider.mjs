/** Loopback Responses provider. Its only outputs are fixture text and native collaboration calls. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';

const actors = ['A', 'B', 'C'];
const workerPrompt = actor => `NATIVE WORKER ${actor}`;
const hookPrefix = 'Team Board scheduling signal:';

function gate() {
  let open;
  const ready = new Promise(resolve => { open = resolve; });
  return { open, ready };
}

function writeResponse(response, serial, call) {
  const id = `fixture-${serial}`;
  const item = call.name
    ? { type: 'function_call', id, namespace: 'multi_agent_v1', name: call.name,
      call_id: id, arguments: JSON.stringify(call.args), status: 'completed' }
    : { type: 'message', id, role: 'assistant', status: 'completed',
      content: [{ type: 'output_text', text: call.text, annotations: [] }] };
  const complete = { id, status: 'completed', output: [item],
    usage: { input_tokens: 10, output_tokens: 10, total_tokens: 20 } };
  response.writeHead(200, { 'Content-Type': 'text/event-stream' });
  for (const event of [
    { type: 'response.output_item.done', output_index: 0, item },
    { type: 'response.completed', response: complete },
  ]) response.write(`data: ${JSON.stringify(event)}\n\n`);
  response.end();
}

function toolResult(body, serial) {
  return JSON.stringify(body.input.find(item => item.type === 'function_call_output' &&
    item.call_id === `fixture-${serial}`)?.output ?? '');
}

function agentId(body, serial) {
  const result = toolResult(body, serial).replaceAll('\\', '');
  const match = result.match(/"agent_id"\s*:\s*"([\da-f-]{36})"/i);
  assert.ok(match, `Missing native agent ID: ${result.slice(0, 500)}`);
  return match[1];
}

function userText(body) {
  return body.input.filter(item => item.role === 'user').map(item =>
    item.content.map(part => part.text).join(' ')).join('\n');
}

function developerSignalCount(body) {
  return body.input.filter(item => item.role === 'developer')
    .map(item => JSON.stringify(item.content).split(hookPrefix).length - 1)
    .reduce((total, count) => total + count, 0);
}

export async function startProvider({ arm, completedA, prepareB, bindB, mode }) {
  const trace = [];
  const failures = [];
  const workerStarted = Object.fromEntries(actors.map(actor => [actor, gate()]));
  const releaseA = gate();
  const releaseC = gate();
  let waiting = false;
  const handles = {};
  const calls = {};
  let sequence = 0;
  let parentStage = 0;
  let signals = 0;
  const record = (kind, fields = {}) => trace.push({ kind, at: Date.now(), ...fields });

  function spawn(actor, serial) {
    calls[actor] = serial;
    record('spawn', { actor });
    return { name: 'spawn_agent', args: { message: workerPrompt(actor), fork_context: false } };
  }

  function wait(targets) {
    return { name: 'wait_agent', args: { targets, timeout_ms: 20000 } };
  }

  async function parentReply(body, serial) {
    signals = Math.max(signals, developerSignalCount(body));
    switch (parentStage++) {
      case 0:
        return spawn('A', serial);
      case 1:
        handles.A = agentId(body, calls.A);
        return spawn('C', serial);
      case 2:
        handles.C = agentId(body, calls.C);
        await Promise.all([workerStarted.A.ready, workerStarted.C.ready]);
        await arm(handles);
        if (mode !== 'interrupt') releaseA.open();
        waiting = true;
        return wait([handles.A]);
      case 3:
        record('checkpoint', { signals });
        // Exercise duplicate delivery before the fixture Lead advances the Board revision.
        return wait([handles.A]);
      case 4:
        record('repeated-checkpoint', { signals });
        await completedA(handles);
        if (signals) return { name: 'close_agent', args: { target: handles.A } };
        releaseC.open();
        return wait([handles.C]);
      case 5:
        if (!signals) return { text: 'NATIVE MAIN COMPLETE' };
        await prepareB();
        return spawn('B', serial);
      case 6:
        handles.B = agentId(body, calls.B);
        await bindB(handles.B);
        await workerStarted.B.ready;
        return wait([handles.B]);
      case 7:
        releaseC.open();
        return wait([handles.C]);
      case 8:
        return { text: 'NATIVE MAIN COMPLETE' };
      default:
        throw new Error('Unexpected extra main model call');
    }
  }

  const server = createServer(async (request, response) => {
    try {
      assert.equal(request.method, 'POST');
      assert.equal(request.url, '/v1/responses');
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        assert.ok(size <= 1024 * 1024, 'Fixture request exceeds its size limit');
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const actor = actors.find(value => userText(body).includes(workerPrompt(value)));
      const serial = ++sequence;
      if (!actor) {
        writeResponse(response, serial, await parentReply(body, serial));
        return;
      }
      record('worker-start', { actor });
      workerStarted[actor].open();
      if (actor === 'A') await releaseA.ready;
      if (actor === 'C') await releaseC.ready;
      record('worker-reply', { actor });
      writeResponse(response, serial, { text: `NATIVE RESULT ${actor}` });
    } catch (error) {
      failures.push(error);
      response.writeHead(400);
      response.end('fixture request failed');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    trace, failures, isWaiting: () => waiting,
    url: `http://127.0.0.1:${server.address().port}/v1`,
    async close() {
      releaseA.open();
      releaseC.open();
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    },
  };
}
