# MultiPort VI

An independent tracker for public community projects exploring multiplayer for Grand Theft Auto VI. The site is a static GitHub Pages app with searchable project cards, status filters, milestone progress, and source links.

The directory includes TeK's source-backed multiplayer demonstration, reported on November 26, 2026. Its build is private, so the listing describes the demonstrated two-player synchronization milestone without implying that the public can join. It also tracks Onionleek's GTA 6 Online emulator test: the post's video shows two player characters in the same world, while the account reports repeated crashes every 2–3 minutes. Add or update listings only when public sources support their descriptions, statuses, and milestone claims. The older `data/tracker.json` contains the separate PC-port tracker archive; it is not used to populate this multiplayer directory.

## Public project listings

Edit [`data/projects.json`](data/projects.json) and add entries to its `projects` array:

```json
{
  "id": "project-id",
  "name": "Project name",
  "description": "A concise, source-backed description of the public work.",
  "category": "Framework",
  "status": "research",
  "milestone": "two-player-sync",
  "evidence": "https://example.org/demo",
  "platforms": ["PC"],
  "updatedAt": "2026-11-27T00:00:00Z",
  "links": {
    "source": "https://example.org/project",
    "community": "https://example.org/community"
  }
}
```

`category` is a short project type such as `Framework`, `Game mode`, `Roleplay`, `Tools`, `Community`, or `Other`. Supported statuses are `concept`, `research`, `development`, `testing`, `released`, and `paused`. The source link is required and must use HTTPS. The optional community link should point to a relevant public community.

`milestone` records the furthest completed step on the shared progress ladder. Milestones are cumulative: a project should only be credited for a step after the earlier steps are complete. A public HTTPS `evidence` link is required for every step beyond `planning`.

| Milestone | Progress |
|---|---:|
| `planning` — no demonstrated multiplayer milestone yet | 0% |
| `technical-plan` — public technical plan | 5% |
| `two-player-sync` — two players connect and synchronize | 20% |
| `shared-world` — shared world state or interaction works | 35% |
| `ten-player` — 10+ simultaneous players in one session | 50% |
| `playable-loop` — a repeatable core multiplayer activity works | 65% |
| `public-playtest` — anyone can join a public test | 80% |
| `stable-public` — public sessions stay usable through sustained testing | 90% |
| `release` — documented public release | 100% |

The overview highlights the furthest tracked milestone. Each project card shows its current step, percentage, and evidence link. These are milestone-completion indicators, not estimates of total development time or guarantees about project quality.

Project bubbles sit above the overall progress bar at each project's current milestone. Hover or keyboard-focus a bubble to see its milestone, status, description, and source evidence.

The latest-project-updates bar below the progress ladder is generated from these same listings, ordered by `updatedAt` and linked to each project's source. Keep that date current when refreshing an entry; no updates are shown until verified projects are listed.

## Pinned message

Edit [`data/pinned-message.json`](data/pinned-message.json) to update the hero's pinned item. Use `"format": "message"` (or omit `format`) with an author, badge, short avatar initials, title, paragraphs, and optional HTTPS or in-page link; message content is rendered as text. Use `"format": "tweet"` with an `https://x.com/<account>/status/<id>` or `https://twitter.com/<account>/status/<id>` `tweetUrl` to embed a post using X's official widget. If X widgets are unavailable, the card keeps a direct link to the post. The card stays to the right of the hero copy at all viewport widths.

## Fluxer community setup

[`scripts/fluxer-setup.mjs`](scripts/fluxer-setup.mjs) can create the suggested roles and START HERE, COMMUNITY, DEVELOPMENT, VOICE, and VIP categories and channels. It is safe to rerun: matching roles, categories, and channels are kept, existing channels are not moved, and nothing is deleted.

The script creates these roles with no server-wide permissions:

| Role | Channel access |
|---|---|
| Member | Can read `welcome-and-rules` and `announcements`; cannot post there |
| Developer | `development-chat`, `help-and-collaboration`, and the Development voice channel |
| Tester | `playtest-coordination` and the Development voice channel |
| VIP / Supporter | `vip-lounge`, `vip-updates`, and `vip-voice` |
| Moderator | Development/playtest channels only; no moderation powers and no VIP-channel access |

Other public channels remain open for conversation. In `welcome-and-rules` and `announcements`, everyone can view and read history, but only Moderator can post. Existing matching roles are reused only when they have no server-wide permissions; the script refuses to alter or use a matching role with permissions. The script does not assign roles to members. Assign Member, Developer, Tester, and Moderator roles yourself in Fluxer. After confirming a supporter payment, manually assign or remove VIP / Supporter; the script does not connect to a payment provider or verify payments. VIP access only gates these Fluxer channels and does not guarantee access to any game build.

1. Create a Fluxer bot, add it to your community, and grant it **Manage Channels** and **Manage Roles**. The API may require the bot's supported elevated/MFA authorization for channel and role operations.
2. Find your server's numeric guild ID in Fluxer and set the following environment variables in PowerShell. Keep the bot token private and do not commit it:

   ```powershell
   $env:FLUXER_GUILD_ID = "your-numeric-guild-id"
   $env:FLUXER_BOT_TOKEN = "your-bot-token"
   ```

3. Preview the proposed layout without API credentials:

   ```powershell
   node scripts/fluxer-setup.mjs --print-plan
   ```

4. Run a read-only API dry run to see existing roles and channels, and anything that would be created:

   ```powershell
   node scripts/fluxer-setup.mjs
   ```

5. Create missing roles, categories, and channels:

   ```powershell
   node scripts/fluxer-setup.mjs --apply
   ```

For servers where the earlier script already created channels, run the following to apply the read-only rules to `welcome-and-rules` and `announcements`, and role gates to the restricted channels:

```powershell
node scripts/fluxer-setup.mjs --apply --configure-access
```

`--configure-access` replaces the permission-overwrite list on each matching, script-managed channel with the planned read-only or restricted role rules. Review those channels first: custom overwrites on them will be replaced. The script does not change permissions on other public channels or categories that already exist, and it does not move or delete channels. Newly created managed channels receive their access rules during creation. If a matching managed channel exists outside its planned category, it is left unchanged for you to review manually.

The script discovers the API endpoint from the instance's `/.well-known/fluxer` document. For a self-hosted instance, set `FLUXER_INSTANCE_ORIGIN` to its HTTPS origin. Ensure the bot is allowed to create/manage roles and channels on your server; Fluxer may additionally require elevated/MFA authorization.

If Fluxer rate-limits a request, the script waits for the server-provided retry time and retries it. If the retry limit is reached, wait briefly and rerun the same command; it will keep the resources already created and continue with the missing ones.

## Deploy

1. Push the repository to GitHub.
2. In **Settings → Pages**, choose **GitHub Actions** as the source.
3. Push to the `main` branch or run **Deploy site** from the Actions tab.

The workflow publishes the static page and its assets. No API keys, trackers, or scheduled data collection are required.

## Local preview

Run the included PowerShell static server from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8080
```

Then open http://localhost:8080. Fetching `data/projects.json` requires a local HTTP server; opening `index.html` directly as a file will not work.

## Disclaimer

Fan-made and unofficial. Not affiliated with Rockstar Games or Take-Two Interactive. Grand Theft Auto and related marks belong to their respective owners. Community projects are independently maintained; inclusion is not an endorsement, and public claims can change.
