type StepperProps = {
  value: number;
  onChange: (delta: 1 | -1) => void;
  canDec: boolean;
  canInc: boolean;
  label: string;
};

export default function Stepper({ value, onChange, canDec, canInc, label }: StepperProps) {
  return (
    <span className="step">
      <button type="button" aria-label={`Decrease ${label}`} disabled={!canDec} onClick={() => onChange(-1)}>
        −
      </button>
      <span>{value}</span>
      <button type="button" aria-label={`Increase ${label}`} disabled={!canInc} onClick={() => onChange(1)}>
        +
      </button>
    </span>
  );
}
