/* global document, parent, window */
// The page cannot reach Luna or the network; it only talks to its plugin through the parent.
document.getElementById('go').onclick = () => parent.postMessage({ hello: true }, '*');
window.addEventListener('message', (e) => {
  if (e.data.type === 'luna.theme') {
    // Luna sends its colours, radius and fonts on load and whenever the theme changes.
    for (const [k, v] of Object.entries(e.data.tokens)) {
      document.documentElement.style.setProperty(k, v);
    }
    return;
  }
  document.getElementById('out').textContent = 'Plugin answered: ' + e.data.count;
});
