export const campaignChannels = [
  { source: 'whatsapp', medium: 'messaging', label: 'WhatsApp 分享' },
  { source: 'outreach_email', medium: 'email', label: '开发邮件' },
  { source: 'linkedin', medium: 'social', label: 'LinkedIn' },
  { source: 'facebook', medium: 'social', label: 'Facebook' }
] as const;

export function campaignTag(value: unknown) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(value) ? value : '';
}
