import { afterEach, describe, expect, test } from 'vitest';
import YAML from 'yaml';
import { validateBlueprint } from '../src/blueprint/validate.js';
import type { TestEnv } from './helpers/env.js';
import { makeEnv } from './helpers/env.js';

/**
 * steward's records (self-role allowlist, role panels) can outlive the roles
 * and channels they point at when those are deleted in Discord. The export
 * must still produce a blueprint that its own validator accepts.
 */

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

type Exported = {
  self_roles?: { roles: string[]; panels: Array<{ options: Array<{ role: string }> }> };
};

async function exported(e: TestEnv) {
  const out = await e.service.export({
    guildId: e.guildId,
    format: 'yaml',
    includeIds: false,
    recordMappings: false,
  });
  return { text: out.text, blueprint: YAML.parse(out.text) as Exported, notes: out.notes };
}

function panel(e: TestEnv, key: string, channelId: string, roleIds: string[]) {
  e.store.upsertPanel({
    id: `pnl_${key}`,
    guildId: e.guildId,
    key,
    channelId,
    messageId: null,
    title: key,
    description: null,
    mode: 'multiple',
    options: roleIds.map((roleId, i) => ({ roleId, label: `Option ${i + 1}` })),
  });
}

describe('export with records that point at deleted roles and channels', () => {
  test('a deleted panel role is dropped from the panel and the allowlist, and the blueprint validates', async () => {
    env = makeEnv();
    const kept = env.adapter.addRole({ name: 'Studio News' });
    const gone = env.adapter.addRole({ name: 'Game Updates' });
    const channel = env.adapter.addChannel({ name: 'roles' });
    env.store.addSelfRole(env.guildId, kept.id);
    env.store.addSelfRole(env.guildId, gone.id);
    panel(env, 'pick', channel.id, [kept.id, gone.id]);
    env.adapter.roles.delete(gone.id);

    const { text, blueprint, notes } = await exported(env);
    expect(validateBlueprint(text).errors).toEqual([]);
    expect(blueprint.self_roles!.roles).toEqual(['studio-news']);
    expect(blueprint.self_roles!.panels[0]!.options.map((o: { role: string }) => o.role)).toEqual([
      'studio-news',
    ]);
    expect(text).not.toContain(gone.id);
    expect(notes.join('\n')).toMatch(
      new RegExp(`self-assignable role\\(s\\) deleted in Discord were left out: ${gone.id}`),
    );
    expect(notes.join('\n')).toMatch(
      /role panel "pick": option\(s\) for role\(s\) deleted in Discord were left out/,
    );
  });

  test('a panel whose channel was deleted is left out with a note', async () => {
    env = makeEnv();
    const role = env.adapter.addRole({ name: 'Events' });
    const channel = env.adapter.addChannel({ name: 'roles' });
    env.store.addSelfRole(env.guildId, role.id);
    panel(env, 'pick', channel.id, [role.id]);
    env.adapter.channels.delete(channel.id);

    const { text, blueprint, notes } = await exported(env);
    expect(validateBlueprint(text).errors).toEqual([]);
    expect(blueprint.self_roles).toEqual({ roles: ['events'], panels: [] });
    expect(notes.join('\n')).toMatch(/role panel "pick" was left out: its channel \d+ no longer exists/);
  });

  test('a panel whose every role was deleted is left out', async () => {
    env = makeEnv();
    const role = env.adapter.addRole({ name: 'Events' });
    const channel = env.adapter.addChannel({ name: 'roles' });
    env.store.addSelfRole(env.guildId, role.id);
    panel(env, 'pick', channel.id, [role.id]);
    env.adapter.roles.delete(role.id);

    const { text, blueprint, notes } = await exported(env);
    expect(validateBlueprint(text).errors).toEqual([]);
    expect(blueprint.self_roles).toBeUndefined();
    expect(notes.join('\n')).toMatch(
      /role panel "pick" was left out: every role it offered has been deleted/,
    );
  });
});
