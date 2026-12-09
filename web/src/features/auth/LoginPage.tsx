import { Alert, Button, Form, Input, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { env } from '@/config/env';
import { sessionQuery, signIn } from './session';
import styles from './LoginPage.module.css';

export default function LoginPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  return (
    <main className={styles.root}>
      <div className={styles.box}>
        <Typography.Title level={3} style={{ marginTop: 0 }}>
          Ingresar a PrevIA
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          Acceso para personal autorizado y familias con invitación.
        </Typography.Paragraph>
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
        <Form
          layout="vertical"
          requiredMark={false}
          onFinish={async (v: { email: string; password: string }) => {
            setLoading(true);
            setError(undefined);
            try {
              await signIn(env.VITE_API_BASE_URL, v);
              await qc.invalidateQueries({ queryKey: sessionQuery.queryKey });
              await navigate({ to: '/' });
            } catch (e) {
              setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión.');
            } finally {
              setLoading(false);
            }
          }}
        >
          <Form.Item
            name="email"
            label="Correo electrónico"
            rules={[{ required: true, type: 'email', message: 'Ingrese un correo válido.' }]}
          >
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item
            name="password"
            label="Contraseña"
            rules={[{ required: true, message: 'Ingrese su contraseña.' }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={loading} block>
            Ingresar
          </Button>
        </Form>
        <Typography.Paragraph style={{ marginTop: 16, marginBottom: 0 }}>
          <a href="/publico">Consultar el mapa público sin iniciar sesión</a>
        </Typography.Paragraph>
      </div>
    </main>
  );
}
