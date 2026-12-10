import type { ReactNode } from 'react';
import { Brand } from '@/app/Shell';
import styles from './AccessLayout.module.css';

export function AccessLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={styles.layout}>
      <div className={styles.identity}>
        <Brand tone="dark" />
      </div>
      <section className={styles.surface} aria-labelledby="access-title">
        <h1 id="access-title">{title}</h1>
        {children}
      </section>
    </main>
  );
}
