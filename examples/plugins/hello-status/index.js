/* global process */
// Example Luna plugin (API v1). Talks JSON-RPC 2.0 to Luna through process.parentPort.
// Run by Luna in its own Node process; nothing here touches the renderer.
let clicks = 0;
let nextId = 1;

function send(method, params) {
  process.parentPort.postMessage({ jsonrpc: '2.0', id: nextId++, method, params });
}

function show() {
  send('statusBar.set', {
    id: 'hello',
    text: `Hello · ${clicks}`,
    tooltip: 'Click to count',
    clickable: true,
    icon: 'rocket',
  });
}

process.parentPort.on('message', ({ data }) => {
  if (data.method === 'luna.init') show();
  if (data.method === 'command.run' && data.params.id === 'reset') {
    clicks = 0;
    show();
  }
  if (data.method === 'statusBar.click' && data.params.id === 'hello') {
    clicks += 1;
    show();
  }
});
