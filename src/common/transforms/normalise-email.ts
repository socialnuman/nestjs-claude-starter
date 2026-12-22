/** Trim + lowercase, so emails compare case-insensitively everywhere. */
export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/** For `@Transform(normaliseEmailTransform)` on DTO email fields. */
export const normaliseEmailTransform = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? normaliseEmail(value) : value;
