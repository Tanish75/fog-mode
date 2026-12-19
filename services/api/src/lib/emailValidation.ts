const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'trashmail.com',
  'throwawaymail.com',
  'sharklasers.com',
  'getnada.com',
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeAndValidateEmail(raw: string): {
  valid: boolean;
  email: string;
  error?: string;
} {
  const email = raw.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 120) {
    return { valid: false, email, error: 'Enter a valid email address.' };
  }
  const domain = email.split('@')[1];
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      valid: false,
      email,
      error: 'Disposable email domains are not allowed for alerts.',
    };
  }
  return { valid: true, email };
}

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const head = local.slice(0, 1) || '*';
  return `${head}***@${domain}`;
}
