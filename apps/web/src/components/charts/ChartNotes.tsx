/** 図の下に並べる短い注記（除いた対象、表示していないカテゴリ、単位など）。無ければ何も出さない。 */
export function ChartNotes({ notes }: { notes: readonly string[] }) {
  if (!notes.length) return null;
  return (
    <div className="metrics-chart-footer chart-notes">
      {notes.map((note) => (
        <span key={note} className="chart-note">
          {note}
        </span>
      ))}
    </div>
  );
}
