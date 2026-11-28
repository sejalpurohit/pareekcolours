import { Minus, Plus } from 'lucide-react';

type QuantityStepperProps = {
  value: number;
  onChange: (quantity: number) => void;
};

export function QuantityStepper({ value, onChange }: QuantityStepperProps) {
  return <div className="stepper">
    <button type="button" aria-label="Fewer packs" disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>
      <Minus size={16} />
    </button>
    <input
      aria-label="Number of packs"
      type="number"
      min="1"
      max="100000"
      step="1"
      value={Number.isNaN(value) ? '' : value}
      onChange={event => onChange(event.target.value === '' ? NaN : Number(event.target.value))}
    />
    <button type="button" aria-label="More packs" disabled={value >= 100000} onClick={() => onChange(Math.min(100000, (Number.isFinite(value) ? value : 0) + 1))}>
      <Plus size={16} />
    </button>
  </div>;
}
