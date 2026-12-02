export default function Spinner({ text }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" />
      {text && <span>{text}</span>}
    </div>
  );
}
