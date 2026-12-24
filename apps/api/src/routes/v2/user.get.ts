import { defineHandler, HTTPError } from 'nitro';

import { accountLabel } from '../../accounts/personal-address';
import { readTurboKey } from '../../accounts/turbo-user';

/** Who a key belongs to. `turbo login` prints the email address, or the name of someone who has none. */
export default defineHandler(async (event) => {
  const { key } = await readTurboKey(event);
  if (!key) {
    throw new HTTPError({ status: 401, message: 'Missing or invalid bearer token' });
  }
  const { id, name, email } = key.user ?? {
    id: key.organization,
    name: key.organizationName,
    email: key.organizationName,
  };
  const label = accountLabel(email);
  return { user: { id, username: name, name, email: label.includes('@') ? label : name } };
});
