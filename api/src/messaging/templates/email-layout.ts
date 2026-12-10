import { BRAND, LEVEL_COPY, type RiskLevel } from "../risk-copy.js";

/**
 * MJML source of the alert email, one variant per risk level.
 * Compiled at build time by `npm run templates:build` into `email.generated.ts`, so MJML is a dev dependency only.
 * `{{name}}` placeholders are filled at send time by the renderer, which HTML-escapes every value.
 * The block between `<!--simulation-notice-->` markers is removed when the provider is not simulated.
 */
export const EMAIL_PLACEHOLDERS = ["zoneName", "link", "sentAt", "messageId"] as const;
export type EmailPlaceholder = (typeof EMAIL_PLACEHOLDERS)[number];

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildEmailMjml(level: RiskLevel): string {
  const copy = LEVEL_COPY[level];
  const actions = copy.actions
    .map((action, index) => `
          <tr>
            <td style="width:32px;vertical-align:top;padding:0 0 12px 0;">
              <div style="width:24px;height:24px;line-height:24px;border-radius:12px;background:${copy.color};color:${copy.onColor};text-align:center;font-weight:700;font-size:13px;">${index + 1}</div>
            </td>
            <td style="vertical-align:top;padding:2px 0 12px 0;font-size:15px;line-height:22px;color:${BRAND.text};">${escapeXml(action)}</td>
          </tr>`)
    .join("");

  return `<mjml lang="es">
  <mj-head>
    <mj-title>${escapeXml(copy.subject)}</mj-title>
    <mj-preview>${escapeXml(copy.intro)}</mj-preview>
    <mj-attributes>
      <mj-all font-family="'Segoe UI', Roboto, Helvetica, Arial, sans-serif" />
      <mj-text color="${BRAND.text}" font-size="15px" line-height="22px" padding="0 24px" />
      <mj-section padding="0" />
    </mj-attributes>
    <mj-style inline="inline">
      .link a { color: ${BRAND.primary}; }
    </mj-style>
    <mj-breakpoint width="480px" />
  </mj-head>
  <mj-body background-color="${BRAND.background}" width="600px">
    <mj-raw><!--simulation-notice--></mj-raw>
    <mj-section background-color="#FFFBE6" padding="8px 0">
      <mj-column>
        <mj-text align="center" font-size="12px" line-height="16px" color="#614700">
          <strong>PRUEBA · Mensaje simulado.</strong> No se envió a ninguna persona real.
        </mj-text>
      </mj-column>
    </mj-section>
    <mj-raw><!--/simulation-notice--></mj-raw>

    <mj-section background-color="${BRAND.primary}" padding="20px 0" border-radius="8px 8px 0 0">
      <mj-column>
        <mj-text color="#FFFFFF" font-size="24px" line-height="28px" font-weight="700">${BRAND.name}</mj-text>
        <mj-text color="#C9D6E3" font-size="12px" line-height="16px" padding-top="2px">Prevención del riesgo en tu territorio · {{sentAt}}</mj-text>
      </mj-column>
    </mj-section>

    <mj-section background-color="${copy.color}" padding="14px 0">
      <mj-column>
        <mj-text color="${copy.onColor}" font-size="13px" line-height="18px" font-weight="700" letter-spacing="1px">NIVEL DE RIESGO: ${escapeXml(copy.label.toUpperCase())}</mj-text>
      </mj-column>
    </mj-section>

    <mj-section background-color="#FFFFFF" padding="24px 0 8px 0">
      <mj-column>
        <mj-text font-size="22px" line-height="28px" font-weight="700" padding-bottom="8px">${escapeXml(copy.headline)}</mj-text>
        <mj-text color="${BRAND.muted}" font-size="13px" padding-bottom="16px">Zona: <strong>{{zoneName}}</strong></mj-text>
        <mj-text padding-bottom="20px">${escapeXml(copy.intro)}</mj-text>
      </mj-column>
    </mj-section>

    <mj-section background-color="#FFFFFF" padding="0 0 8px 0">
      <mj-column background-color="${copy.tint}" border-left="4px solid ${copy.color}" padding="16px 0">
        <mj-text font-size="13px" font-weight="700" padding-bottom="12px" text-transform="uppercase" letter-spacing="0.5px">Qué hacer ahora</mj-text>
        <mj-text>
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;">${actions}
          </table>
        </mj-text>
      </mj-column>
    </mj-section>

    <mj-section background-color="#FFFFFF" padding="16px 0 24px 0">
      <mj-column>
        <mj-button href="{{link}}" background-color="${BRAND.primary}" color="#FFFFFF" font-size="15px" font-weight="700" border-radius="6px" inner-padding="14px 28px">Ver recomendaciones para mi vivienda</mj-button>
        <mj-text align="center" color="${BRAND.muted}" font-size="13px">En una emergencia llama a la <strong>línea 123</strong>.</mj-text>
      </mj-column>
    </mj-section>

    <mj-section background-color="#EEF2F6" padding="16px 0" border-radius="0 0 8px 8px">
      <mj-column>
        <mj-text color="${BRAND.muted}" font-size="11px" line-height="16px">
          Recibes este mensaje porque autorizaste avisos preventivos de ${BRAND.name} (Ley 1581 de 2012).
          Puedes retirar tu autorización en cualquier momento desde <span class="link"><a href="{{link}}">tu perfil familiar</a></span>.
          Mensaje automático, no respondas a este correo. Ref. {{messageId}}
        </mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;
}
