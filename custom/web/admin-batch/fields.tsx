import { useId, type ReactElement, type ChangeEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import './translations';

export function TextField({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  min?: number;
  max?: number;
}): ReactElement {
  const id = useId();
  const handleChange = (event: ChangeEvent<HTMLInputElement>): void =>
    onChange(event.target.value);
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={handleChange}
        required={required}
        min={min}
        max={max}
        autoComplete="off"
      />
    </div>
  );
}
export function ChoiceField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}): ReactElement {
  const id = useId();
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <span className="block max-w-96 truncate" title={option.label}>
                {option.label}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
export function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}): ReactElement {
  const id = useId();
  const handleChange = (value: boolean | 'indeterminate'): void =>
    onChange(value === true);
  return (
    <Label htmlFor={id} className="flex items-start gap-2 break-words">
      <Checkbox
        className="mt-0.5"
        id={id}
        checked={checked}
        onCheckedChange={handleChange}
      />
      <span className="min-w-0 flex-1">{label}</span>
    </Label>
  );
}
