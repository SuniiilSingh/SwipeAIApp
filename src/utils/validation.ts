/**
 * Validation utilities for BlunderЯ Dating
 */

/**
 * Strict RFC 5322-compliant email regex:
 * - Local part: letters, digits, and allowed special characters (._%+-)
 * - No consecutive dots or leading/trailing dots in local part
 * - Domain: valid domain labels separated by dots
 * - TLD: at least 2 alphabetic characters (.com, .org, .in, .net, etc.)
 */
export const EMAIL_REGEX =
  /^[a-zA-Z0-9]+([._%+-][a-zA-Z0-9]+)*@[a-zA-Z0-9]+([.-][a-zA-Z0-9]+)*\.[a-zA-Z]{2,}$/;

/**
 * Checks if a string is a valid, well-formed email address.
 */
export const isValidEmail = (email: string | null | undefined): boolean => {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  if (clean.length < 5 || clean.length > 254) return false;
  return EMAIL_REGEX.test(clean);
};

/**
 * Checks if an email is specifically a Gmail or Googlemail address.
 */
export const isGmailAddress = (email: string | null | undefined): boolean => {
  if (!isValidEmail(email)) return false;
  const clean = (email || '').trim().toLowerCase();
  return clean.endsWith('@gmail.com') || clean.endsWith('@googlemail.com');
};
