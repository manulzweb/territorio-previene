import { Button, Select, Space } from 'antd';
import { useMemo } from 'react';
import { hazard } from '@/theme/tokens';
import { risk, RISK_LEVELS } from '@/theme/tokens';
import { useInmuebles } from '../queries/inmuebles';
import type { TerritorioSearch } from '../model/filters';

const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, 'es'));

export function FilterBar({
  value,
  onChange,
}: {
  value: TerritorioSearch;
  onChange: (v: TerritorioSearch) => void;
}) {
  const all = useInmuebles({});
  const opts = useMemo(() => {
    const f = all.data?.features ?? [];
    return {
      localidad: uniq(f.map((x) => x.properties.localidad)),
      barrio: uniq(
        f
          .filter((x) => !value.localidad || x.properties.localidad === value.localidad)
          .map((x) => x.properties.barrio),
      ),
      zona: uniq(f.map((x) => x.properties.id_zona)),
    };
  }, [all.data, value.localidad]);
  const set = (k: keyof TerritorioSearch) => (v: string | undefined) =>
    onChange({ ...value, [k]: v, sel: undefined });
  const mk = (xs: string[]) => xs.map((x) => ({ value: x, label: x }));
  const common = { allowClear: true, size: 'middle' as const, style: { minWidth: 150 }, showSearch: true };
  const hasFilters = Boolean(value.localidad || value.barrio || value.zona || value.amenaza || value.nivel);
  return (
    <Space wrap size={8} role="search" aria-label="Filtros del territorio">
      <Select
        {...common}
        aria-label="Localidad"
        placeholder="Localidad"
        value={value.localidad}
        options={mk(opts.localidad)}
        onChange={set('localidad')}
      />
      <Select
        {...common}
        aria-label="Barrio"
        placeholder="Barrio"
        value={value.barrio}
        options={mk(opts.barrio)}
        onChange={set('barrio')}
      />
      <Select
        {...common}
        aria-label="Zona"
        placeholder="Zona"
        style={{ minWidth: 110 }}
        value={value.zona}
        options={mk(opts.zona)}
        onChange={set('zona')}
      />
      <Select
        {...common}
        aria-label="Amenaza"
        placeholder="Amenaza"
        value={value.amenaza}
        options={Object.entries(hazard).map(([k, v]) => ({ value: k, label: v.label }))}
        onChange={set('amenaza')}
      />
      <Select
        {...common}
        aria-label="Nivel de riesgo"
        placeholder="Nivel"
        style={{ minWidth: 120 }}
        value={value.nivel}
        options={RISK_LEVELS.map((l) => ({ value: l, label: risk[l].label }))}
        onChange={set('nivel')}
      />
      {hasFilters && <Button onClick={() => onChange({ sel: value.sel })}>Limpiar filtros</Button>}
    </Space>
  );
}
