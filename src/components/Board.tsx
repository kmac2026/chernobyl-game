const COLS = "ABCDEFGHIJKLM".split("");
const ROWS = Array.from({ length: 13 }, (_, i) => i + 1);

function coord(colIdx: number, rowIdx: number) {
  return `${COLS[colIdx]}${ROWS[rowIdx]}`;
}

export default function Board() {
  return (
    <div style={{ display: "inline-block" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `40px repeat(13, 40px)`,
          gridTemplateRows: `40px repeat(13, 40px)`,
          gap: 2,
          userSelect: "none",
        }}
      >
        <div />

        {COLS.map((c) => (
          <div
            key={`col-${c}`}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 12,
              opacity: 0.8,
            }}
          >
            {c}
          </div>
        ))}

        {ROWS.map((r, rowIdx) => (
          <Row key={`row-${r}`} r={r} rowIdx={rowIdx} />
        ))}
      </div>
    </div>
  );
}

function Row({ r, rowIdx }: { r: number; rowIdx: number }) {
  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 12,
          opacity: 0.8,
        }}
      >
        {r}
      </div>

      {COLS.map((_, colIdx) => (
        <Cell key={coord(colIdx, rowIdx)} id={coord(colIdx, rowIdx)} />
      ))}
    </>
  );
}

function Cell({ id }: { id: string }) {
  return (
    <div
      title={id}
      style={{
        width: 40,
        height: 40,
        borderRadius: 6,
        border: "1px solid rgba(0,0,0,0.15)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 10,
        opacity: 0.7,
      }}
    >
      {id}
    </div>
  );
}
