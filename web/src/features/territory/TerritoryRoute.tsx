import { getRouteApi } from '@tanstack/react-router';
import { TerritoryPage } from './TerritoryPage';

const plannerApi = getRouteApi('/planner/territory');
const fieldApi = getRouteApi('/field/map');

export function PlannerTerritoryRoute() {
  const search = plannerApi.useSearch();
  const navigate = plannerApi.useNavigate();
  const { session } = getRouteApi('/planner').useRouteContext();
  return (
    <TerritoryPage
      search={search}
      onSearchChange={(s) => void navigate({ search: s, replace: true })}
      canSimulate={session.role === 'planner' || session.role === 'admin'}
    />
  );
}

export function FieldTerritoryRoute() {
  const search = fieldApi.useSearch();
  const navigate = fieldApi.useNavigate();
  return (
    <TerritoryPage
      search={search}
      onSearchChange={(s) => void navigate({ search: s, replace: true })}
      canSimulate={false}
    />
  );
}
