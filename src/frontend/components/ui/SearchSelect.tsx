import { useId } from 'react';
import { ComboBox, Input as AriaInput, Button as AriaButton, Popover, ListBox, ListBoxItem } from 'react-aria-components';
import { ChevronDown } from 'lucide-react';

type SearchSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { id?: string; name: string }[];
  placeholder?: string;
};

export function SearchSelect({ label, value, onChange, options, placeholder = 'Search…' }: SearchSelectProps) {
  const id = useId();

  return <div className="field">
    <label id={id}>{label}</label>
    <ComboBox
      aria-labelledby={id}
      selectedKey={value || null}
      onSelectionChange={key => onChange(String(key || ''))}
      defaultItems={options.map(option => ({ id: option.name, name: option.name }))}
      menuTrigger="focus"
    >
      <div className="combobox">
        <AriaInput placeholder={placeholder} className="input" />
        <AriaButton aria-label={`Show ${label.toLowerCase()}`}><ChevronDown size={18} /></AriaButton>
      </div>
      <Popover className="select-popover">
        <ListBox<{ id: string; name: string }> className="select-list" renderEmptyState={() => 'No matches'}>
          {item => <ListBoxItem id={item.id} textValue={item.name} className="select-option">{item.name}</ListBoxItem>}
        </ListBox>
      </Popover>
    </ComboBox>
  </div>;
}
