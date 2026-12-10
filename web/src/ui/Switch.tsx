import { Switch as AntSwitch } from 'antd';

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return <AntSwitch checked={checked} onChange={onChange} aria-label={label} disabled={disabled} />;
}
