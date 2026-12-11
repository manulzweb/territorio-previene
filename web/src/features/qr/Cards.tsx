import { LogoMark } from '@/brand/Logo';
import { formatDateTime } from '@/config/format';
import { cx } from '@/ui/cx';
import type { InvitationCard } from './api';
import styles from './Cards.module.css';
import { svgDataUrl } from './qr';

/** Printable family invitation card. The QR only encodes the one-time link; the card shows no personal data. */
export function FamilyInvitationCard({ card }: { card: InvitationCard }) {
  return (
    <article className={styles.card} aria-label={`Tarjeta de invitación ${card.householdId}`}>
      <img src={svgDataUrl(card.qrSvg)} alt={`Código QR de la invitación del hogar ${card.householdId}`} />
      <div>
        <p className={styles.brand}>
          <LogoMark size={20} /> PrevIA · Territorio Previene
        </p>
        <h3>Active su ficha familiar</h3>
        <p>
          Abra la cámara de su celular y apunte al código. Podrá ver el nivel de riesgo de su vivienda y qué
          hacer.
        </p>
        <p className={styles.fine}>
          {[card.neighborhood, card.approxAddress].filter(Boolean).join(' · ') || `Hogar ${card.householdId}`}
        </p>
        <p className={styles.fine}>
          Vence el {formatDateTime(card.expiresAt)} · Un solo uso. No comparta este código.
        </p>
      </div>
    </article>
  );
}

export function InvitationSheet({ cards, preview }: { cards: InvitationCard[]; preview?: boolean }) {
  return (
    <div className={cx(styles.sheet, preview && styles.previewSheet)}>
      {cards.map((card) => (
        <FamilyInvitationCard key={card.id} card={card} />
      ))}
    </div>
  );
}

export interface PropertyLabelData {
  propertyId: string;
  neighborhood: string;
  qr: string;
}

/** Sticker for the property: the QR opens its visit form for field staff. */
export function PropertyLabel({ label }: { label: PropertyLabelData }) {
  return (
    <article
      className={cx(styles.card, styles.label)}
      aria-label={`Etiqueta del inmueble ${label.propertyId}`}
    >
      <img src={label.qr} alt={`Código QR del inmueble ${label.propertyId}`} />
      <div>
        <p className={cx(styles.brand, styles.code)}>
          <LogoMark size={20} /> {label.propertyId}
        </p>
        <p className={styles.fine}>{label.neighborhood} · Uso del equipo de campo</p>
      </div>
    </article>
  );
}

export function LabelSheet({ labels, preview }: { labels: PropertyLabelData[]; preview?: boolean }) {
  return (
    <div className={cx(styles.sheet, preview ? styles.previewSheet : styles.labelSheet)}>
      {labels.map((label) => (
        <PropertyLabel key={label.propertyId} label={label} />
      ))}
    </div>
  );
}
