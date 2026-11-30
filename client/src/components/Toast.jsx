// Stateless — parent passes a new `key` each time to replay the animation.
export default function Toast({ message }) {
  return (
    <div className="toast" role="status" aria-live="polite">
      {message}
    </div>
  );
}
