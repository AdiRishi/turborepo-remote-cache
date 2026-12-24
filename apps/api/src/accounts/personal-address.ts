/**
 * Better Auth needs a unique address for everyone, and matches people by it. People on a personal server get one
 * that can't be anyone else's, because a GitHub address can pass to another account.
 */
const PASSKEY_HOST = 'passkey.invalid';
const GITHUB_HOST = 'github.invalid';
const GITHUB_ADDRESS = /^\d+\.(?<login>.+)@github\.invalid$/u;

export const passkeyAddress = (id: string) => `${id}@${PASSKEY_HOST}`;

/** Holds the username too, which people can change. GitHub's own ID for them never does. */
export const githubAddress = (id: number | string, login: string) =>
  `${id}.${login}@${GITHUB_HOST}`;

export const isPersonalAddress = (email: string) =>
  email.endsWith(`@${PASSKEY_HOST}`) || email.endsWith(`@${GITHUB_HOST}`);

/** What the dashboard shows next to someone's name, to tell people apart. */
export const accountLabel = (email: string) => {
  const login = GITHUB_ADDRESS.exec(email)?.groups?.login;
  if (login !== undefined) {
    return `@${login}`;
  }
  return email.endsWith(`@${PASSKEY_HOST}`) ? 'Passkey' : email;
};
