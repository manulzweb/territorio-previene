import {
  AlertOutlined,
  AuditOutlined,
  FilePdfOutlined,
  TeamOutlined,
  BarChartOutlined,
  CompassOutlined,
  DatabaseOutlined,
  ExperimentOutlined,
  NotificationOutlined,
  LogoutOutlined,
  MenuOutlined,
  ProfileOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { Alert, Button, Layout, Menu, Space, Tag, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { ROLE_LABEL } from '@/features/auth/roles';
import { sessionQuery, signOut } from '@/features/auth/session';
import { env } from '@/config/env';
import type { Rol } from '@/shared/api/types';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { useConfig } from './config';

function ModeBanner() {
  const { appMode } = useConfig();
  return appMode === 'simulation' ? (
    <Alert
      className="no-print"
      banner
      type="warning"
      showIcon={false}
      title="Modo simulación: datos sintéticos del reto y notificaciones simuladas."
      style={{ textAlign: 'center' }}
    />
  ) : (
    <Alert
      className="no-print"
      banner
      type="error"
      showIcon={false}
      title="Modo producción: datos reales. Las acciones quedan auditadas."
      style={{ textAlign: 'center' }}
    />
  );
}

function UserBar({ rol, email }: { rol?: Rol; email?: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return (
    <Space>
      {rol && <Tag color="blue">{ROLE_LABEL[rol]}</Tag>}
      {email && <Typography.Text style={{ color: '#fff' }}>{email}</Typography.Text>}
      {rol ? (
        <Button
          ghost
          size="small"
          icon={<LogoutOutlined />}
          onClick={async () => {
            await signOut(env.VITE_API_BASE_URL);
            qc.setQueryData(sessionQuery.queryKey, null);
            await qc.invalidateQueries();
            await navigate({ to: '/login' });
          }}
        >
          Salir
        </Button>
      ) : (
        <Link to="/login">
          <Button ghost size="small">
            Ingresar
          </Button>
        </Link>
      )}
    </Space>
  );
}

const STAFF_MENU = {
  planificador: [
    { key: '/planificador/territorio', icon: <CompassOutlined />, label: 'Territorio' },
    { key: '/planificador/plan', icon: <ProfileOutlined />, label: 'Plan de prevención' },
    { key: '/planificador/simulacion', icon: <ExperimentOutlined />, label: 'Simulación' },
    { key: '/planificador/indicadores', icon: <BarChartOutlined />, label: 'Indicadores' },
    {
      key: '/planificador/comunicaciones',
      icon: <NotificationOutlined />,
      label: 'Comunicaciones y alertas',
    },
    { key: '/planificador/field-team', icon: <TeamOutlined />, label: 'Equipo de campo' },
    { key: '/planificador/reports', icon: <FilePdfOutlined />, label: 'Reportes PDF' },
  ],
  admin: [
    { key: '/admin', icon: <DatabaseOutlined />, label: 'Calidad de datos' },
    { key: '/planificador/territorio', icon: <CompassOutlined />, label: 'Territorio (lectura)' },
    { key: '/planificador/plan', icon: <ProfileOutlined />, label: 'Plan (lectura)' },
    { key: '/planificador/indicadores', icon: <BarChartOutlined />, label: 'Indicadores' },
    {
      key: '/planificador/comunicaciones',
      icon: <NotificationOutlined />,
      label: 'Comunicaciones (lectura)',
    },
    { key: '/admin/audit', icon: <AuditOutlined />, label: 'Bitácora de auditoría' },
    { key: '/planificador/reports', icon: <FilePdfOutlined />, label: 'Reportes PDF' },
  ],
} as const;

function Brand() {
  return (
    <Typography.Text strong style={{ color: '#fff', fontSize: 16 }}>
      PrevIA
    </Typography.Text>
  );
}

/** Shell de planificador y admin: Sider colapsable; colapsado por defecto en la vista de mapa. */
export function StaffShell({ rol, email }: { rol: Rol; email?: string }) {
  const { pathname } = useLocation();
  const onMap = pathname.endsWith('/territorio');
  const [collapsed, setCollapsed] = useState<boolean | undefined>(undefined);
  const isCollapsed = collapsed ?? onMap;
  const items = rol === 'admin' ? STAFF_MENU.admin : STAFF_MENU.planificador;
  return (
    <Layout style={{ height: '100%' }}>
      <ModeBanner />
      <Layout>
        <Layout.Sider
          className="no-print"
          collapsible
          collapsed={isCollapsed}
          onCollapse={setCollapsed}
          collapsedWidth={56}
          width={216}
          aria-label="Navegación principal"
        >
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[
              items
                .map((i) => i.key)
                .filter((k) => pathname === k || pathname.startsWith(`${k}/`))
                .sort((a, b) => b.length - a.length)[0] ?? '',
            ]}
            items={items.map((i) => ({ key: i.key, icon: i.icon, label: <Link to={i.key}>{i.label}</Link> }))}
          />
        </Layout.Sider>
        <Layout>
          <Layout.Header
            className="no-print"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Brand />
            <UserBar rol={rol} email={email} />
          </Layout.Header>
          <Layout.Content
            style={{ position: 'relative', overflow: 'auto', background: 'var(--pv-background)' }}
          >
            <ErrorBoundary scope="staff">
              <Outlet />
            </ErrorBoundary>
          </Layout.Content>
        </Layout>
      </Layout>
    </Layout>
  );
}

/** Shell simple (campo, familia, público): cabecera sin Sider. */
export function SimpleShell({ rol, email, nav }: { rol?: Rol; email?: string; nav?: ReactNode }) {
  return (
    <Layout style={{ height: '100%' }}>
      <ModeBanner />
      <Layout.Header
        className="no-print"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
      >
        <Space size="large">
          <Brand />
          {nav}
        </Space>
        <UserBar rol={rol} email={email} />
      </Layout.Header>
      <Layout.Content style={{ position: 'relative', overflow: 'auto', background: 'var(--pv-background)' }}>
        <ErrorBoundary scope="simple">
          <Outlet />
        </ErrorBoundary>
      </Layout.Content>
    </Layout>
  );
}

export const FIELD_NAV = (
  <Space size="middle">
    <Link to="/campo" style={{ color: '#fff' }}>
      <UnorderedListOutlined /> Visitas
    </Link>
    <Link to="/campo/mapa" style={{ color: '#fff' }}>
      <AlertOutlined /> Mapa
    </Link>
  </Space>
);
export { MenuOutlined };
