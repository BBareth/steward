import { botStanding, P, permissionsFromNames } from '../discord/permissions.js';
import type { ChannelKind, GuildSnapshot } from '../discord/types.js';

/**
 * Channel access presets, expanded into plain permission overwrites. They
 * exist so an agent can say "private to staff" or "read-only announcements"
 * in one line instead of reasoning about bitfields.
 */

export interface AccessPreset {
  private?: boolean;
  /** Who can see a private channel. Role refs. */
  visible_to?: string[];
  read_only?: boolean;
  /** Who can still post in a read-only channel. Role refs. */
  writers?: string[];
}

export interface OverwriteSpec {
  /** A role ref ("everyone", a key, or a raw id) or a member id. */
  target: string;
  type: 'role' | 'member';
  allow: bigint;
  deny: bigint;
}

const VOICE_KINDS = new Set<ChannelKind>(['voice', 'stage']);

export const SEND_BITS =
  P.SendMessages | P.SendMessagesInThreads | P.CreatePublicThreads | P.CreatePrivateThreads;
export const VOICE_SPEAK_BITS = P.Speak | P.Stream;

export function expandAccess(access: AccessPreset, kind: ChannelKind): OverwriteSpec[] {
  const byTarget = new Map<string, OverwriteSpec>();
  const add = (target: string, allow: bigint, deny: bigint) => {
    const cur = byTarget.get(target) ?? { target, type: 'role' as const, allow: 0n, deny: 0n };
    cur.allow |= allow;
    cur.deny |= deny;
    byTarget.set(target, cur);
  };
  const voice = VOICE_KINDS.has(kind);
  if (access.private) {
    add('everyone', 0n, P.ViewChannel);
    for (const role of access.visible_to ?? []) add(role, P.ViewChannel | (voice ? P.Connect : 0n), 0n);
  }
  if (access.read_only) {
    add('everyone', 0n, voice ? VOICE_SPEAK_BITS : SEND_BITS);
    for (const role of access.writers ?? []) {
      add(role, (voice ? VOICE_SPEAK_BITS : SEND_BITS) | (access.private ? P.ViewChannel : 0n), 0n);
    }
  }
  return [...byTarget.values()];
}

/** Combine overwrite lists. Later entries for the same target replace earlier ones. */
export function mergeOverwrites(...lists: OverwriteSpec[][]): OverwriteSpec[] {
  const out = new Map<string, OverwriteSpec>();
  for (const list of lists) for (const o of list) out.set(`${o.type}:${o.target}`, { ...o });
  return [...out.values()];
}

/** Who an overwrite applies to, as Discord identifies it. */
export interface OverwriteTarget {
  id: string;
  type: 'role' | 'member';
}

/** The role (or member) overwrite that represents the bot in a channel. */
export function botOverwriteTarget(snapshot: GuildSnapshot): OverwriteTarget {
  const bot = botStanding(snapshot);
  const botRole = snapshot.roles.find((r) => r.managed && r.tags?.botId === bot.userId);
  return botRole ? { id: botRole.id, type: 'role' } : { id: bot.userId, type: 'member' };
}

/**
 * A bot without Administrator that hides a channel from @everyone hides it
 * from itself too, and then cannot manage it. Return the overwrites with an
 * explicit way in for the bot: its own role (or itself) gets what it needs to
 * manage and use the channel, including Connect on voice and stage channels,
 * and any deny of those bits is cleared. Pure: the input is not modified.
 *
 * Blueprint plans and the channel tools name targets differently, so the
 * caller says how to recognise @everyone and the bot's target in its list.
 */
export function withBotAccess<T extends { allow: bigint; deny: bigint }>(
  snapshot: GuildSnapshot,
  kind: ChannelKind,
  overwrites: readonly T[],
  targets: {
    isEveryone: (o: T) => boolean;
    isTarget: (o: T, target: OverwriteTarget) => boolean;
    create: (target: OverwriteTarget) => T;
  },
): T[] {
  const list = overwrites.map((o) => ({ ...o }));
  const bot = botStanding(snapshot);
  if (bot.isAdmin) return list;
  const everyone = list.find(targets.isEveryone);
  if (!everyone || (everyone.deny & P.ViewChannel) === 0n) return list;
  const target = botOverwriteTarget(snapshot);
  const wanted =
    (P.ViewChannel |
      P.ManageChannels |
      P.ManageRoles |
      P.ReadMessageHistory |
      P.SendMessages |
      P.EmbedLinks |
      (VOICE_KINDS.has(kind) ? P.Connect : 0n)) &
    bot.permissions;
  const existing = list.find((o) => targets.isTarget(o, target));
  if (existing) {
    existing.allow |= wanted;
    existing.deny &= ~wanted;
    return list;
  }
  const created = targets.create(target);
  created.allow |= wanted;
  return [...list, created];
}

/**
 * Order overwrites for separate PUT requests. A bot without Administrator
 * must send its own access first: a deny of @everyone View Channel sent first
 * would hide the channel from the bot and the next PUT would get a 403. Then
 * come restrictive overwrites (so a channel is never briefly more open than
 * either state), then the rest. Administrator bots keep the old order: hiding
 * a channel cannot lock them out.
 */
export function orderOverwrites<T extends { allow: bigint; deny: bigint }>(
  snapshot: GuildSnapshot,
  overwrites: readonly T[],
  targets: { isTarget: (o: T, target: OverwriteTarget) => boolean },
): T[] {
  const restrictiveFirst = (list: readonly T[]) =>
    [...list].sort((a, b) => Number(b.deny !== 0n) - Number(a.deny !== 0n));
  if (botStanding(snapshot).isAdmin) return restrictiveFirst(overwrites);
  const botTarget = botOverwriteTarget(snapshot);
  const rank = (o: T) => (targets.isTarget(o, botTarget) ? 0 : o.deny !== 0n ? 1 : 2);
  return [...overwrites].sort((a, b) => rank(a) - rank(b));
}

export function overwriteFromNames(
  target: string,
  type: 'role' | 'member',
  allow: readonly string[],
  deny: readonly string[],
): OverwriteSpec {
  return { target, type, allow: permissionsFromNames(allow), deny: permissionsFromNames(deny) };
}
