import type { CompanyConfig, PersonalConfig } from '../utils/config';
import type { Database } from '../utils/stats';
import type { Accounts } from './accounts';

// Servers without accounts never load Better Auth, and only personal ones load what passkeys need.
const loadCompanyAuth = async (config: CompanyConfig, db: Database) =>
  (await import('./company')).createCompanyAuth(config, db);
const loadPersonalAuth = async (config: PersonalConfig, db: Database) =>
  (await import('./personal')).createPersonalAuth(config, db);

/** Keeps one instance per isolate, because starting one can read the provider's settings over the network. */
const keepOne = <TConfig, TAuth>(load: (config: TConfig, db: Database) => Promise<TAuth>) => {
  let kept: { key: string; auth: Promise<TAuth> } | undefined;
  return (config: TConfig, db: Database) => {
    const key = JSON.stringify(config);
    if (kept?.key !== key) {
      kept = { key, auth: load(config, db) };
    }
    return kept.auth;
  };
};

export const useCompanyAuth = keepOne(loadCompanyAuth);
export const usePersonalAuth = keepOne(loadPersonalAuth);

export const useAuth = ({ config, db }: Accounts) =>
  config.kind === 'company' ? useCompanyAuth(config, db) : usePersonalAuth(config, db);
