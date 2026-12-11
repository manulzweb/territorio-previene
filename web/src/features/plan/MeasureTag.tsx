import { Tag } from 'antd';
import type { Measure } from '@/lib/api/types';
import { MEASURE_LABEL } from '@/lib/labels';
import styles from './Planning.module.css';

export function MeasureTag({ measure }: { measure: Measure }) {
  return (
    <Tag className={styles.measureTag} data-measure={measure}>
      {MEASURE_LABEL[measure]}
    </Tag>
  );
}
