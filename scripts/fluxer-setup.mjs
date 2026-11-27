const DEFAULT_INSTANCE_ORIGIN = 'https://fluxer.com';
const APPLY = process.argv.includes('--apply');
const PRINT_PLAN = process.argv.includes('--print-plan');

const categories = [
  {
    name: 'START HERE',
    channels: [
      { name: 'welcome-and-rules', type: 0, topic: 'Read this first: what the community is for, how to participate, and the server rules.' },
      { name: 'announcements', type: 5, topic: 'Official tracker updates, community news, and playtest announcements.' },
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
      { name: 'development-chat', type: 0, topic: 'Technical discussion about networking, synchronization, tools, and multiplayer development.' },
      { name: 'help-and-collaboration', type: 0, topic: 'Ask for help or find people interested in contributing to community projects.' },
      { name: 'playtest-coordination', type: 0, topic: 'Coordinate authorized playtests, share instructions, and collect feedback.' },
    ],
  },
  {
    name: 'VOICE',
    channels: [
      { name: 'General', type: 2 },
      { name: 'Development', type: 2 },
    ],
  },
];

function printPlan() {
  for (const category of categories) {
    console.log(`\n${category.name} (category)`);
    for (const channel of category.channels) {
      const kind = channel.type === 2 ? 'voice' : channel.type === 5 ? 'announcement' : 'text';
      console.log(`  # ${channel.name} (${kind})`);
    }
  }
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
  const response = await fetch(url, options);
  const body = await response.text();
  let data;
  try {
    data = body ? JSON.parse(body) : null;
  } catch {
    throw new Error(`Fluxer returned a non-JSON response (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    const detail = data?.message || data?.code || response.statusText;
    throw new Error(`Fluxer API request failed (HTTP ${response.status}): ${detail}`);
  }
  return data;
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

async function main() {
  if (PRINT_PLAN) {
    printPlan();
    return;
  }

  const { guildId, botToken, origin } = requireConfig();
  const apiBase = await discoverApiBase(origin);
  const channelsUrl = `${apiBase}/v1/guilds/${guildId}/channels`;
  const headers = {
    Authorization: `Bot ${botToken}`,
    'Content-Type': 'application/json',
    'X-Audit-Log-Reason': 'Set up MultiPort community channels',
  };
  const existingChannels = await requestJson(channelsUrl, { headers });
  if (!Array.isArray(existingChannels)) {
    throw new Error('Fluxer returned an invalid guild channel list.');
  }

  if (!APPLY) {
    console.log('Dry run only. No channels were created.');
    console.log('Existing channels:', existingChannels.map((channel) => channel.name).join(', ') || '(none)');
    console.log('Run again with --apply to create any missing channels.');
  }

  for (const category of categories) {
    let categoryChannel = existingChannels.find((channel) => channel.type === 4
      && channel.name.toLocaleLowerCase() === category.name.toLocaleLowerCase());

    if (!categoryChannel && APPLY) {
      categoryChannel = await requestJson(channelsUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: category.name, type: 4 }),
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
        console.log(`Keeping existing channel: ${channel.name}`);
        continue;
      }

      if (matchingChannels.length) {
        console.log(`Keeping existing channel outside ${category.name}: ${channel.name}`);
        continue;
      }

      if (!APPLY) {
        console.log(`Would create ${channel.type === 2 ? 'voice' : 'text'} channel: ${channel.name}`);
        continue;
      }

      const payload = {
        name: channel.name,
        type: channel.type,
        parent_id: categoryChannel.id,
      };
      if (channel.topic) payload.topic = channel.topic;
      const created = await requestJson(channelsUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      existingChannels.push(created);
      console.log(`Created channel: ${channel.name}`);
    }
  }

  if (APPLY) console.log('Community channel setup complete.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
