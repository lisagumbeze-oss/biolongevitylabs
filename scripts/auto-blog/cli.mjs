#!/usr/bin/env node
import { ROOT_DIR } from "./lib/config.mjs";
import { runPlanner } from "./lib/planner.mjs";
import { runGenerator } from "./lib/generator.mjs";
import { checkDeadManAlert, runPublisher, unpublishPost } from "./lib/publisher.mjs";
import { runAllChecks } from "./lib/checks.mjs";

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const [k, inlineVal] = token.slice(2).split("=");
      if (inlineVal !== undefined) {
        args[k] = inlineVal;
      } else if (argv[i + 1] && !argv[i + 1].startsWith("--")) {
        args[k] = argv[++i];
      } else {
        args[k] = true;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] || "plan";

  switch (command) {
    case "plan": {
      const res = runPlanner({ rootDir: ROOT_DIR, writeFiles: true });
      console.log(`Planner complete: ${res.scheduledCount} topics scheduled across 12 weeks (${res.topics.length} total in queue).`);
      if (res.needsRefresh.length > 0) {
        console.log(`Needs-refresh posts flagged: ${res.needsRefresh.length}`);
      }
      break;
    }

    case "generate": {
      const dryRun = Boolean(args["dry-run"] || args.dryRun);
      const count = Number.parseInt(args.count || "1", 10) || 1;
      const providerOverride = args.provider ? String(args.provider) : undefined;
      const verifyLiveUrls = Boolean(args["verify-urls"]);

      runPlanner({ rootDir: ROOT_DIR, writeFiles: !dryRun });
      const res = await runGenerator({
        rootDir: ROOT_DIR,
        count,
        dryRun,
        providerOverride,
        verifyLiveUrls,
      });

      console.log(
        `Generator finished (dryRun=${dryRun}): ${res.generated.length} passed all 10 quality gates, ${res.quarantined.length} quarantined.`
      );
      for (const item of res.generated) {
        console.log(`  ✓ ${item.post.slug} (${item.gateResult.metrics.wordCount} words) -> ${item.draftPath}`);
      }
      for (const q of res.quarantined) {
        console.warn(`  ✗ QUARANTINED ${q.topic.slug}: ${q.reason}`);
      }
      if (res.generated.length === 0 && res.quarantined.length > 0) {
        process.exitCode = 1;
      }
      break;
    }

    case "publish": {
      const dryRun = Boolean(args["dry-run"] || args.dryRun);
      const count = args.count ? Number.parseInt(args.count, 10) : undefined;
      const providerOverride = args.provider ? String(args.provider) : undefined;
      const ignoreConfigEnabled = Boolean(args.force);
      const verifyLiveUrls = Boolean(args["verify-urls"]);

      const res = await runPublisher({
        rootDir: ROOT_DIR,
        count,
        dryRun,
        providerOverride,
        ignoreConfigEnabled,
        verifyLiveUrls,
      });

      if (res.aborted) {
        console.log(`Publish skipped: ${res.reason}`);
        break;
      }
      if (res.awaitingApproval) {
        console.log(`Approval mode enabled: ${res.drafts.length} draft(s) prepared and waiting for review.`);
        break;
      }
      if (res.dryRun) {
        console.log(`Dry-run complete: ${res.drafts.length} draft(s) passed gates (not published).`);
        break;
      }
      console.log(`Published ${res.published.length} post(s), quarantined ${res.quarantined.length}.`);
      for (const p of res.published) {
        console.log(`  ✓ ${p.url} (reciprocal links added: ${p.reciprocalLinksAdded})`);
      }
      break;
    }

    case "unpublish": {
      const slug = args._[1];
      if (!slug) {
        console.error("Usage: node scripts/auto-blog/cli.mjs unpublish <slug> [--status=410|301] [--redirect=/research]");
        process.exit(1);
      }
      const status = Number.parseInt(args.status || "410", 10) || 410;
      const redirect = args.redirect ? String(args.redirect) : null;
      const res = unpublishPost(slug, { rootDir: ROOT_DIR, status, redirect });
      if (!res.found) {
        console.error(`Post "${slug}" not found in src/data/posts.json.`);
        process.exit(1);
      }
      console.log(`Unpublished "${slug}" (logged HTTP ${res.httpStatusDecision} decision in seo/unpublish-log.json).`);
      break;
    }

    case "deadman": {
      const status = checkDeadManAlert(ROOT_DIR);
      if (status.alert) {
        console.error(`DEAD-MAN ALERT: ${status.missedCount} scheduled post(s) missed publish window by >24h!`);
        process.exit(1);
      }
      console.log(`Dead-man check OK: ${status.reason || "No missed slots."}`);
      break;
    }

    case "check": {
      const res = await runAllChecks();
      for (const line of res.results) {
        console.log(line);
      }
      console.log("\nAll Auto Blog Engine verification checks passed.");
      break;
    }

    default:
      console.error(`Unknown command: ${command}`);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error("[auto-blog]", err);
  process.exit(1);
});
