import { defineHandler, HTTPError } from 'nitro';
import * as v from 'valibot';

import { readServerOverview, setBlocked } from '../../../../accounts/organizations';
import { accountsOf, viewerOf } from '../../../../accounts/request';
import { readJsonBody } from '../../../../utils/http';

const Blocked = v.object({ blocked: v.boolean() });

export default defineHandler(async (event) => {
  const { blocked } = await readJsonBody(event, Blocked);
  const accounts = accountsOf(event);
  const { people } = await readServerOverview(accounts);
  const person = people.find(({ id }) => id === event.context.params?.person);
  if (!person) {
    throw new HTTPError({ status: 404, message: 'This person is not on the server' });
  }
  if (blocked && person.id === viewerOf(event).id) {
    throw new HTTPError({ status: 400, message: "You can't block yourself" });
  }
  if (blocked && person.serverAdmin && accounts.config.kind === 'company') {
    throw new HTTPError({
      status: 400,
      message: 'Remove this person from ADMIN_EMAILS before you block them',
    });
  }
  await setBlocked(accounts.db, viewerOf(event).name, person, blocked);
  return new Response(null, { status: 204 });
});
