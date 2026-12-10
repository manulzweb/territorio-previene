import { CameraOutlined, StopOutlined } from '@ant-design/icons';
import { useNavigate } from '@tanstack/react-router';
import { Alert, Button, Input } from 'antd';
import { useState, type FormEvent } from 'react';
import { PageContainer } from '@/app/Shell';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { parsePropertyCode } from './qr';
import { useQrScanner } from './useQrScanner';
import styles from './ScanPage.module.css';

/** Field staff: scan the QR label of a property (camera) or type its code, then open that property's visit form. */
export default function ScanPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string>();

  const open = (raw: string) => {
    const property = parsePropertyCode(raw);
    if (!property) {
      setError('Ese código no corresponde a un inmueble de PrevIA. Intente de nuevo o escriba el código.');
      return false;
    }
    setError(undefined);
    void navigate({ to: '/field', search: { property } });
    return true;
  };

  const scanner = useQrScanner((text) => {
    open(text);
  });
  const scanning = scanner.state === 'scanning' || scanner.state === 'starting';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get('code');
    open(typeof code === 'string' ? code : '');
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Equipo de campo"
        title="Escanear inmueble"
        description="Apunte la cámara al código QR de la etiqueta del inmueble para abrir su formulario de visita. Si no puede escanearlo, escriba el código impreso."
      />
      <div className={styles.layout}>
        <Panel title="Cámara">
          <div className={styles.viewport} data-active={scanning}>
            <video ref={scanner.video} muted playsInline aria-label="Vista previa de la cámara" />
            {!scanning && <CameraOutlined className={styles.placeholder} aria-hidden />}
            {scanning && <span className={styles.reticle} aria-hidden />}
          </div>
          {scanner.state === 'denied' && (
            <Alert
              type="warning"
              showIcon
              title="No hay acceso a la cámara. Permítalo en el navegador o escriba el código del inmueble."
            />
          )}
          {scanner.state === 'unsupported' && (
            <Alert
              type="warning"
              showIcon
              title="Este navegador no permite usar la cámara aquí (requiere conexión segura). Escriba el código."
            />
          )}
          {scanning ? (
            <Button icon={<StopOutlined />} onClick={scanner.stop} block>
              Detener cámara
            </Button>
          ) : (
            <Button type="primary" icon={<CameraOutlined />} onClick={() => void scanner.start()} block>
              Activar cámara y escanear
            </Button>
          )}
        </Panel>
        <Panel title="Código manual">
          <form className={styles.manual} onSubmit={submit} aria-label="Ingresar código del inmueble">
            <label htmlFor="property-code">Código del inmueble</label>
            <Input
              id="property-code"
              name="code"
              placeholder="INM-00473"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={80}
              required
            />
            {error && <Alert type="error" showIcon title={error} role="alert" />}
            <Button htmlType="submit" type="primary" block>
              Abrir visita
            </Button>
          </form>
        </Panel>
      </div>
    </PageContainer>
  );
}
