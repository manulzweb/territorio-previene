import { Segmented as AntSegmented } from 'antd';

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return <AntSegmented value={value} onChange={onChange} options={options} aria-label={label} />;
}
