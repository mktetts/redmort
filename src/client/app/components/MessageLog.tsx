import type { LogMessage } from "../useGameSession";

export function MessageLog({ messages }: { messages: LogMessage[] }) {
  return (
    <section className="panel log" aria-label="Adventure log">
      <h2 className="panel-title">Adventure Log</h2>
      {messages.length === 0 ? (
        <p className="muted">Your deeds will be recorded here.</p>
      ) : (
        <ul className="log-list">
          {messages.map(m => (
            <li key={m.id} className={`tone-${m.tone}`}>
              {m.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
