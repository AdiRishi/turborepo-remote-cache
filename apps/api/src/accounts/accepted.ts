import type { AccountsConfig } from '../utils/config';

import { isAllowedEmail } from './address';
import { isPersonalAddress } from './personal-address';

/** Whether the server still accepts how someone signs in. Their sessions and keys stop working when it doesn't. */
export const isAccepted = (config: AccountsConfig, email: string) =>
  config.kind === 'company'
    ? !isPersonalAddress(email) && isAllowedEmail(config, email)
    : isPersonalAddress(email);
