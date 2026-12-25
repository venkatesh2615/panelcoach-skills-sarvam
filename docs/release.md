# Release checklist

Use this checklist to review a PanelCoach change and decide whether it needs a deployment. CI runs verification checks. Cloudflare and Hugging Face deployments are separate release steps.

## Prepare a change

1. Reproduce the behavior with synthetic input and record the commit you tested.
2. Keep the PR focused on the behavior under review. Check the diff for personal data, local paths, environment files and unrelated work.
3. Start a topic branch from the current public main. Describe the user impact, tests, limitations and rollback in the PR.
4. Run the relevant local checks in the README. Check the GitHub Actions results for the exact PR head. A queued or disabled workflow does not establish a pass.

## Choose the release scope

| Change | Check | Deployment decision |
| --- | --- | --- |
| Docs or test infrastructure | Verify links, commands and synthetic examples | No production deployment |
| Browser UI | Build using the lockfile and test both keyboard and touch layouts | Publish the reviewed Pages output only after approval |
| Worker or D1 | Test account isolation and schema compatibility on a local copy | Back up data before a reviewed migration and retain the prior Worker version |
| Interview agent | Test partial answers, repeat, clarification, intervention and hand-back | Avoid restarting the agent during an active session |

## Verify a separately authorized deployment

Record the deployed revision, previous release identifiers and UTC time. Check the actual public URL in a fresh browser. Confirm the HTML references available JS and CSS before running the viewport suite. Use a disposable test account for login, report ownership and cross-device persistence. A text fixture cannot demonstrate microphone behavior. Record live provider checks separately with the approved budget.

If health checks regress, pause rollout and restore the affected service to the previous compatible release. Preserve recent learner writes. Review database recovery separately. Recheck the failing path before marking the incident resolved.

## Evidence to retain

Keep the PR URL, tested commit, platform versions, checks run, failures and fixes, and any remaining manual verification in the release log. Publish only synthetic screenshots. Never include credentials, personal reports or join links.
