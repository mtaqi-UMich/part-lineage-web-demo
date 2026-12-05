import { useId, type ReactNode } from "react";

export function Section({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 className="pl-sec" id={id}>
      {children}
    </h2>
  );
}

export function Legend({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  return (
    <div className="pl-legend" style={style}>
      {children}
    </div>
  );
}

export function Swatch({ color, round = true }: { color: string; round?: boolean }) {
  return <span className="sw" style={{ background: color, borderRadius: round ? "50%" : 1 }} aria-hidden="true" />;
}

export function Caption({ children }: { children: ReactNode }) {
  return <p className="caption">{children}</p>;
}

export function Toggle(props: { label: string; checked: boolean; onChange: (v: boolean) => void; help?: string }) {
  const id = useId();
  return (
    <div className="toggle-row">
      <label htmlFor={id} className="toggle" title={props.help}>
        <input id={id} type="checkbox" role="switch" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
        <span className="track" aria-hidden="true">
          <span className="thumb" />
        </span>
        <span>{props.label}</span>
      </label>
      {props.help && <div className="help">{props.help}</div>}
    </div>
  );
}

export function Segmented<T extends string>(props: { label: string; value: T; options: T[]; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset className="field">
      <legend className="field-label">{props.label}</legend>
      <div className="segmented">
        {props.options.map((o) => (
          <label key={o} className={o === props.value ? "on" : ""}>
            <input type="radio" name={name} value={o} checked={o === props.value} onChange={() => props.onChange(o)} />
            {o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Slider(props: { label: string; min: number; max: number; value: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {props.label} <span className="mono val">{props.value}</span>
      </label>
      <input
        id={id}
        type="range"
        min={props.min}
        max={props.max}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
      <div className="range-ends mono">
        <span>{props.min}</span>
        <span>{props.max}</span>
      </div>
    </div>
  );
}

export function Select<T extends string>(props: {
  label: string;
  value: T;
  options: T[];
  format?: (v: T) => string;
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {props.label}
      </label>
      <select id={id} value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
        {props.options.map((o) => (
          <option key={o} value={o}>
            {props.format ? props.format(o) : o}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Metric(props: { label: string; value: string; delta?: string; good?: boolean }) {
  return (
    <div className="metric">
      <div className="metric-label">{props.label}</div>
      <div className="metric-value">{props.value}</div>
      {props.delta && (
        <div className={`metric-delta ${props.good ? "good" : "bad"}`}>
          <span aria-hidden="true">{props.good ? "▼" : "▲"}</span> {props.delta}
        </div>
      )}
    </div>
  );
}

export function Expander(props: { title: ReactNode; open: boolean; onToggle: (open: boolean) => void; children: ReactNode }) {
  return (
    <details className="expander" open={props.open} onToggle={(e) => {
      const o = (e.currentTarget as HTMLDetailsElement).open;
      if (o !== props.open) props.onToggle(o);
    }}>
      <summary>{props.title}</summary>
      {props.open && <div className="expander-body">{props.children}</div>}
    </details>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="muted">{children}</p>;
}
