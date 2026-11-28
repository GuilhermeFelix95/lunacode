/* global process */
// Answers every message from the panel with a counter. Wait for luna.init before sending.
let ready = false;
let n = 0;
const send = (method, params) => process.parentPort.postMessage({ jsonrpc: '2.0', method, params });

process.parentPort.on('message', ({ data }) => {
  if (data.method === 'luna.init') ready = true;
  if (data.method === 'panel.message' && ready) {
    n += 1;
    send('panel.post', { panelId: data.params.panelId, data: { count: n } });
  }
});
