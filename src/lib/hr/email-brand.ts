/**
 * Shared branded HTML header and footer for outgoing and internal Dexta Africa HR emails.
 */
export function resolveEmailAssetOrigin(requestOrigin?: string | null): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NODE_ENV !== "production" ? requestOrigin : null) ||
    "https://admin.dextaafrica.com";
  return configured.replace(/\/+$/, "");
}

export function renderDextaEmailHeader(params: {
  origin: string;
  eyebrow: string;
  title: string;
}): string {
  const logoUrl = `${params.origin.replace(/\/+$/, "")}/images/dexta-logo-light.png`;
  return `
    <div style="background: #18181b; color: #ffffff; padding: 22px 26px; border-bottom: 4px solid #ed2618;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="vertical-align: middle;">
            <img src="${logoUrl}" alt="Dexta Africa Limited" height="32" style="display: block; height: 32px; width: auto; border: 0; margin-bottom: 12px;" />
            <p style="margin: 0; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #f87171; font-weight: 800;">${params.eyebrow}</p>
            <h1 style="margin: 6px 0 0; font-size: 20px; font-weight: 800; color: #ffffff;">${params.title}</h1>
          </td>
        </tr>
      </table>
    </div>
  `;
}

export function renderDextaEmailFooter(officeAddress?: string): string {
  const addr =
    officeAddress ||
    "Flat 6a, Block 28, Road 14, Lekki Peninsula Scheme II, Ajah, Lagos State";
  return `
    <div style="background: #fafafa; border-top: 1px solid #e4e4e7; padding: 14px 26px; font-size: 11px; color: #71717a; line-height: 1.5;">
      <strong style="color: #18181b;">Dexta Africa Limited</strong> • ${addr}<br/>
      Automated HR &amp; Encrypted Vault Notification • NDPA 2023 Compliant
    </div>
  `;
}
