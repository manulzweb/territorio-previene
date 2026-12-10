import { Alert, Button, Form, Input, Modal, Popconfirm, Select, Table, Tag } from 'antd';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import styles from '@/features/admin/Operations.module.css';
import { OperationsSection } from '@/features/admin/OperationsSection';
import { ROLE_LABEL } from '@/lib/labels';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { type NewStaffUser, type StaffUser, useCreateUser, useSetUserActive, useUsers } from './api';

const STAFF_ROLES = ['admin', 'planner', 'field'] as const;

function NewUserDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [form] = Form.useForm<NewStaffUser>();
  const create = useCreateUser();
  const close = () => {
    form.resetFields();
    create.reset();
    onClose();
  };
  return (
    <Modal
      open={open}
      title="Nuevo usuario del equipo"
      onCancel={close}
      okText="Crear usuario"
      cancelText="Cancelar"
      confirmLoading={create.isPending}
      onOk={() => form.submit()}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ role: 'planner' }}
        onFinish={(values) => {
          const body: NewStaffUser = { ...values };
          if (!body.password) delete body.password;
          create.mutate(body, { onSuccess: close });
        }}
      >
        <Form.Item
          label="Correo"
          name="email"
          rules={[{ required: true, type: 'email', message: 'Escriba un correo válido' }]}
        >
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item label="Nombre" name="name">
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item label="Rol" name="role" rules={[{ required: true }]}>
          <Select options={STAFF_ROLES.map((role) => ({ value: role, label: ROLE_LABEL[role] }))} />
        </Form.Item>
        <Form.Item
          label="Contraseña inicial (opcional, mínimo 10 caracteres)"
          name="password"
          rules={[{ min: 10, message: 'Use al menos 10 caracteres' }]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        {create.error && <Alert type="error" showIcon title={create.error.message} />}
      </Form>
    </Modal>
  );
}

/** Admin: staff accounts. Deactivating is reversible; an admin cannot deactivate another admin. */
export default function UsersPage() {
  const users = useUsers();
  const setActive = useSetUserActive();
  const [creating, setCreating] = useState(false);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Administración · usuarios"
        title="Usuarios del equipo"
        description="Cree cuentas para administración, prevención y campo. Desactivar una cuenta cierra su acceso sin borrar su historial y se puede revertir."
        actions={
          <Button type="primary" onClick={() => setCreating(true)}>
            Nuevo usuario
          </Button>
        }
      />
      <OperationsSection title="Cuentas">
        <QueryBoundary query={users}>
          {(list) =>
            list.length ? (
              <Table<StaffUser>
                rowKey="id"
                size="small"
                pagination={false}
                scroll={{ x: 640 }}
                dataSource={list}
                columns={[
                  {
                    title: 'Usuario',
                    key: 'user',
                    render: (_, u) => (
                      <>
                        {u.name ?? u.email}
                        <span className={`${styles.code} ${styles.block}`}>{u.email}</span>
                      </>
                    ),
                  },
                  { title: 'Rol', dataIndex: 'role', render: (role: StaffUser['role']) => ROLE_LABEL[role] },
                  { title: 'Zona', dataIndex: 'zoneId', render: (zone: string | null) => zone ?? '—' },
                  {
                    title: 'Estado',
                    dataIndex: 'active',
                    render: (active: boolean) => (
                      <Tag color={active ? 'success' : 'default'}>{active ? 'Activo' : 'Desactivado'}</Tag>
                    ),
                  },
                  {
                    title: 'Acciones',
                    key: 'actions',
                    render: (_, u) =>
                      u.active ? (
                        <Popconfirm
                          title={`¿Desactivar a ${u.name ?? u.email}?`}
                          description="Perderá el acceso de inmediato."
                          okText="Desactivar"
                          cancelText="Cancelar"
                          disabled={u.role === 'admin'}
                          onConfirm={() => setActive.mutate({ userId: u.id, active: false })}
                        >
                          <Button
                            size="small"
                            danger
                            disabled={u.role === 'admin'}
                            title={
                              u.role === 'admin' ? 'Un admin no puede desactivar a otro admin' : undefined
                            }
                          >
                            Desactivar
                          </Button>
                        </Popconfirm>
                      ) : (
                        <Button
                          size="small"
                          loading={setActive.isPending}
                          onClick={() => setActive.mutate({ userId: u.id, active: true })}
                        >
                          Restaurar
                        </Button>
                      ),
                  },
                ]}
              />
            ) : (
              <EmptyState title="Aún no hay usuarios" />
            )
          }
        </QueryBoundary>
        {setActive.error && <Alert type="error" showIcon title={setActive.error.message} />}
      </OperationsSection>
      <NewUserDialog open={creating} onClose={() => setCreating(false)} />
    </PageContainer>
  );
}
