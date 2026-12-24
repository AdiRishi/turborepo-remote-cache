import type { AccountsConfig } from '../utils/config';

export const isAllowedEmail = ({ allowedDomains }: AccountsConfig, email: string) =>
  allowedDomains.includes(email.slice(email.lastIndexOf('@') + 1).toLowerCase());
