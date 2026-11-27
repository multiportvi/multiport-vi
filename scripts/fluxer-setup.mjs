const DEFAULT_INSTANCE_ORIGIN = 'https://fluxer.com';
const MAX_RATE_LIMIT_RETRIES = 5;
const APPLY = process.argv.includes('--apply');
const PRINT_PLAN = process.argv.includes('--print-plan');
const CONFIGURE_ACCESS = process.argv.includes('--configure-access');

const permissions = {
  viewChannel: 1n << 10n,
  sendMessages: 1n << 11n,
  readMessageHistory: 1n << 16n,
  connect: 1n << 20n,
  speak: 1n << 21n,
};
const textChannelAccess = permissions.viewChannel
  | permissions.sendMessages
  | permissions.readMessageHistory;
const voiceChannelAccess = permissions.viewChannel
  | permissions.connect
  | permissions.speak;

const roles = [
  { name: 'Member' },
  { name: 'Developer' },
  { name: 'Tester' },
  { name: 'VIP / Supporter' },
  { name: 'Moderator' },
];

const categories = [
  {
    name: 'START HERE',
    channels: [
        { name: 'welcome-and-rules', type: 0, topic: 'Read this first: what the community is for, how to participate, and the server rules.', readOnlyRoles: ['Member'], writerRoles: ['Moderator'] },
        { name: 'announcements', type: 5, topic: 'Official tracker updates, community news, and playtest announcements.', readOnlyRoles: ['Member'], writerRoles: ['Moderator'] },
      { name: 'introductions', type: 0, topic: 'Introduce yourself and share what brings you to the GTA VI multiplayer community.' },
    ],
  },
  {
    name: 'COMMUNITY',
    channels: [
      { name: 'general', type: 0, topic: 'General conversation about GTA VI multiplayer and the community.' },
      { name: 'project-showcase', type: 0, topic: 'Share community projects with a short description and links to public sources or evidence.' },
      { name: 'ideas-and-feedback', type: 0, topic: 'Suggest improvements and share constructive feedback about the tracker and community.' },
      { name: 'off-topic', type: 0, topic: 'Conversation that does not fit the GTA VI multiplayer project channels.' },
    ],
  },
  {
    name: 'DEVELOPMENT',
    channels: [
      { name: 'development-chat', type: 0, topic: 'Technical discussion about networking, synchronization, tools, and multiplayer development.', accessRoles: ['Developer', 'Moderator'] },
      { name: 'help-and-collaboration', type: 0, topic: 'Ask for help or find people interested in contributing to community projects.', accessRoles: ['Developer', 'Moderator'] },
      { name: 'playtest-coordination', type: 0, topic: 'Coordinate authorized playtests, share instructions, and collect feedback.', accessRoles: ['Tester', 'Moderator'] },
    ],
  },
  {
    name: 'VOICE',
    channels: [
      { name: 'General', type: 2 },
      { name: 'Development', type: 2, accessRoles: ['Developer', 'Tester', 'Moderator'] },
    ],
  },
  {
    name: 'VIP',
    private: true,
    channels: [
      { name: 'vip-lounge', type: 0, topic: 'A private lounge for manually assigned VIP / Supporter members.', accessRoles: ['VIP / Supporter'] },
      { name: 'vip-updates', type: 5, topic: 'Private updates for manually assigned VIP / Supporter members.', accessRoles: ['VIP / Supporter'] },
      { name: 'vip-voice', type: 2, accessRoles: ['VIP / Supporter'] },
    ],
  },
];

function printPlan() {
  console.log('Roles (created with no server-wide permissions):');
  for (const role of roles) console.log(`  @ ${role.name}`);
  for (const category of categories) {
    console.log(`\n${category.name} (category)`);
    for (const channel of category.channels) {
      const kind = channel.type === 2 ? 'voice' : channel.type === 5 ? 'announcement' : 'text';
      const access = channel.accessRoles?.join(', ') || 'everyone';
      const readOnly = channel.readOnlyRoles
        ? `; read-only for ${channel.readOnlyRoles.join(', ')}, posting by ${channel.writerRoles.join(', ')}`
        : '';
      console.log(`  # ${channel.name} (${kind}; ${access}${readOnly})`);
    }
  }
  console.log('\nModerator has access to development/playtest channels only; it has no moderation permissions.');
}

function requireConfig() {
  const guildId = process.env.FLUXER_GUILD_ID?.trim();
  const botToken = process.env.FLUXER_BOT_TOKEN?.trim();
  const instanceOrigin = process.env.FLUXER_INSTANCE_ORIGIN?.trim() || DEFAULT_INSTANCE_ORIGIN;

  if (!guildId || !/^\d+$/.test(guildId)) {
    throw new Error('Set FLUXER_GUILD_ID to the numeric ID of your Fluxer server.');
  }
  if (!botToken) {
    throw new Error('Set FLUXER_BOT_TOKEN to your bot token. Do not put it in this script or commit it.');
  }

  const origin = new URL(instanceOrigin);
  if (origin.protocol !== 'https:' || origin.username || origin.password) {
    throw new Error('FLUXER_INSTANCE_ORIGIN must be an HTTPS origin without credentials.');
  }

  return { guildId, botToken, origin: origin.origin };
}

async function requestJson(url, options = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, options);
    const body = await response.text();
    let data;
    try {
      data = body ? JSON.parse(body) : null;
    } catch {
      if (response.status !== 429) {
        throw new Error(`Fluxer returned a non-JSON response (HTTP ${response.status}).`);
      }
    }

    if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
      const retryAfter = response.headers.get('retry-after')
        || response.headers.get('x-ratelimit-reset-after');
      const retryAfterSeconds = Number(retryAfter);
      const retryAfterDate = retryAfter && Number.isNaN(retryAfterSeconds)
        ? Date.parse(retryAfter)
        : NaN;
      const bodyRetryAfter = Number(data?.retry_after);
      const waitMs = retryAfter !== null && Number.isFinite(retryAfterSeconds)
        ? Math.max(0, retryAfterSeconds * 1000)
        : Number.isFinite(retryAfterDate)
          ? Math.max(0, retryAfterDate - Date.now())
          : Number.isFinite(bodyRetryAfter) && bodyRetryAfter > 0
            ? bodyRetryAfter * 1000
            : Math.min(1000 * (2 ** attempt), 30000);
      const waitSeconds = Math.ceil(waitMs / 1000);
      console.warn(`Fluxer rate limited this request; retrying in ${waitSeconds} second${waitSeconds === 1 ? '' : 's'} (${attempt + 1}/${MAX_RATE_LIMIT_RETRIES}).`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }

    if (!response.ok) {
      const detail = data?.message || data?.code || response.statusText;
      const resumeHint = response.status === 429
        ? ' Rerun the same command later; already-created resources will be kept.'
        : '';
      throw new Error(`Fluxer API request failed (HTTP ${response.status}): ${detail}.${resumeHint}`);
    }
    return data;
  }
}

async function discoverApiBase(origin) {
  const discovery = await requestJson(`${origin}/.well-known/fluxer`);
  const apiBase = discovery?.endpoints?.api_public;
  if (typeof apiBase !== 'string') {
    throw new Error('Fluxer instance discovery did not provide endpoints.api_public.');
  }
  const url = new URL(apiBase);
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Fluxer discovery returned an invalid public API URL.');
  }
  return url.href.replace(/\/+$/, '');
}

function overwrite(id, allow, deny = 0n) {
  return {
    id,
    type: 0,
    allow: allow.toString(),
    deny: deny.toString(),
  };
}

function accessOverwrites(guildId, channel, roleIds) {
  const allowedPermissions = channel.type === 2 ? voiceChannelAccess : textChannelAccess;
  if (channel.readOnlyRoles) {
    const readPermissions = permissions.viewChannel | permissions.readMessageHistory;
    return [
      overwrite(guildId, readPermissions, permissions.sendMessages),
      ...channel.readOnlyRoles.map((name) => overwrite(roleIds.get(name), readPermissions)),
      ...channel.writerRoles.map((name) => overwrite(roleIds.get(name), textChannelAccess)),
    ];
  }
  return [
    overwrite(guildId, 0n, permissions.viewChannel),
    ...channel.accessRoles.map((name) => overwrite(roleIds.get(name), allowedPermissions)),
  ];
}

function normalizeOverwrites(overwrites) {
  return [...overwrites]
    .map(({ id, type, allow, deny }) => ({
      id: String(id),
      type: Number(type),
      allow: String(allow),
      deny: String(deny),
    }))
    .sort((a, b) => a.type - b.type || a.id.localeCompare(b.id));
}

function sameOverwrites(current, desired) {
  if (!Array.isArray(current)) return false;
  return JSON.stringify(normalizeOverwrites(current)) === JSON.stringify(normalizeOverwrites(desired));
}

async function main() {
  if (PRINT_PLAN) {
    printPlan();
    return;
  }

  if (CONFIGURE_ACCESS && !APPLY) {
    throw new Error('--configure-access requires --apply because it changes existing channel permissions.');
  }

  const { guildId, botToken, origin } = requireConfig();
  const apiBase = await discoverApiBase(origin);
  const channelsUrl = `${apiBase}/v1/guilds/${guildId}/channels`;
  const rolesUrl = `${apiBase}/v1/guilds/${guildId}/roles`;
  const headers = {
    Authorization: `Bot ${botToken}`,
    'Content-Type': 'application/json',
    'X-Audit-Log-Reason': 'Set up MultiPort community roles and channels',
  };
  const [existingChannels, existingRoles] = await Promise.all([
    requestJson(channelsUrl, { headers }),
    requestJson(rolesUrl, { headers }),
  ]);
  if (!Array.isArray(existingChannels)) {
    throw new Error('Fluxer returned an invalid guild channel list.');
  }
  if (!Array.isArray(existingRoles)) {
    throw new Error('Fluxer returned an invalid guild role list.');
  }

  const roleIds = new Map();
  for (const role of roles) {
    const existingRole = existingRoles.find((item) => item.name === role.name);
    if (existingRole) {
      if (existingRole.id == null || String(existingRole.permissions ?? '0') !== '0') {
        throw new Error(`The existing "${role.name}" role has server-wide permissions or an invalid ID. Set its permissions to none or rename it before continuing.`);
      }
      roleIds.set(role.name, String(existingRole.id));
      console.log(`Keeping existing role: ${role.name}`);
    } else if (APPLY) {
      const createdRole = await requestJson(rolesUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: role.name, permissions: '0' }),
      });
      if (!createdRole?.id) {
        throw new Error(`Fluxer created "${role.name}" but returned no role ID.`);
      }
      roleIds.set(role.name, String(createdRole.id));
      console.log(`Created role: ${role.name}`);
    } else {
      console.log(`Would create role: ${role.name}`);
    }
  }

  if (!APPLY) {
    console.log('Dry run only. No roles, channels, or permissions were changed.');
    console.log('Existing channels:', existingChannels.map((channel) => channel.name).join(', ') || '(none)');
    console.log('Run with --apply to create missing roles and channels.');
    console.log('Existing restricted channels need --apply --configure-access to apply their role gates.');
  }

  for (const category of categories) {
    let categoryChannel = existingChannels.find((channel) => channel.type === 4
      && channel.name.toLocaleLowerCase() === category.name.toLocaleLowerCase());

    if (!categoryChannel && APPLY) {
      const categoryPayload = { name: category.name, type: 4 };
      if (category.private) {
        categoryPayload.permission_overwrites = [
          overwrite(guildId, 0n, permissions.viewChannel),
        ];
      }
      categoryChannel = await requestJson(channelsUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(categoryPayload),
      });
      existingChannels.push(categoryChannel);
      console.log(`Created category: ${category.name}`);
    } else if (!categoryChannel) {
      console.log(`Would create category: ${category.name}`);
      categoryChannel = { id: null };
    } else {
      console.log(`Keeping existing category: ${category.name}`);
    }

    for (const channel of category.channels) {
      const matchingChannels = existingChannels.filter((existing) => existing.type === channel.type
        && existing.name.toLocaleLowerCase() === channel.name.toLocaleLowerCase());
      const inCategory = matchingChannels.find((existing) => existing.parent_id === categoryChannel.id);
      if (inCategory) {
        if ((channel.accessRoles || channel.readOnlyRoles) && CONFIGURE_ACCESS) {
          const desiredOverwrites = accessOverwrites(guildId, channel, roleIds);
          if (sameOverwrites(inCategory.permission_overwrites, desiredOverwrites)) {
            console.log(`Keeping existing channel access: ${channel.name}`);
          } else {
            await requestJson(`${apiBase}/v1/channels/${inCategory.id}`, {
              method: 'PATCH',
              headers,
              body: JSON.stringify({ permission_overwrites: desiredOverwrites }),
            });
            console.log(`Configured restricted access: ${channel.name}`);
          }
        } else if ((channel.accessRoles || channel.readOnlyRoles) && APPLY) {
          console.log(`Keeping existing channel without changing access: ${channel.name} (use --configure-access to apply role gates)`);
        } else {
          console.log(`Keeping existing channel: ${channel.name}`);
        }
        continue;
      }

      if (matchingChannels.length) {
        const hasAccessRules = channel.accessRoles || channel.readOnlyRoles;
        console.log(`Keeping existing channel outside ${category.name}: ${channel.name}${hasAccessRules ? ' (access was not changed)' : ''}`);
        continue;
      }

      if (!APPLY) {
        const access = channel.accessRoles
          ? `; restricted to ${channel.accessRoles.join(', ')}`
          : channel.readOnlyRoles
            ? `; read-only for ${channel.readOnlyRoles.join(', ')}, posting by ${channel.writerRoles.join(', ')}`
            : '';
        console.log(`Would create ${channel.type === 2 ? 'voice' : 'text'} channel: ${channel.name}${access}`);
        continue;
      }

      const payload = {
        name: channel.name,
        type: channel.type,
        parent_id: categoryChannel.id,
      };
      if (channel.topic) payload.topic = channel.topic;
      if (channel.accessRoles || channel.readOnlyRoles) {
        payload.permission_overwrites = accessOverwrites(guildId, channel, roleIds);
      }
      const created = await requestJson(channelsUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      existingChannels.push(created);
      console.log(`Created channel: ${channel.name}`);
    }
  }

  if (APPLY) console.log('Community role and channel setup complete.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
