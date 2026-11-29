# Message queue and "send now"

While an agent is working, the composer stays usable.

- Press Enter (or the send button) while the agent is busy and the message goes into a **queue** shown above the text box, instead of being blocked.
- When the turn ends, the first queued message is sent automatically, then the next, in order.
- **Send now** on an item stops the current turn (same as the Stop button) and sends that message next, ahead of the others.
- The remove button drops an item from the queue.
- Slash commands (`/luna-app-browser`, plugin commands) are queued with their expansion, so they behave the same when sent later.

The queue lives in memory only. It is not written to Luna's layout file and is lost when the session or the app closes. If a turn ends with an error, the queue is kept and nothing is sent automatically.
