import { Modal } from 'antd';
import type { ReactNode } from 'react';
import styles from './shared.module.css';

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Modal
      open={open}
      title={title}
      onCancel={onClose}
      destroyOnHidden
      width={512}
      footer={footer ? <div className={styles.dialogActions}>{footer}</div> : null}
    >
      {children}
    </Modal>
  );
}
