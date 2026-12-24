# Reporting a security or privacy issue

Use the repository's **Security → Report a vulnerability** option if available. If it is unavailable, ask the maintainer for a private contact channel without posting reproduction steps or affected user data. For an urgent exposure, revoke the affected credential first.

Include the affected release, approximate UTC time, expected behavior and a minimal reproduction with invented accounts. Keep private keys, bearer tokens, login callbacks, invite links, transcripts, browser cookies, resumes and real reports out of screenshots, issues and pull requests.

## Which data goes where

| Boundary | What to check |
| --- | --- |
| Guest browser | Optional guest practice history stays in local storage until import or removal. Check the account before importing on a shared device. |
| Signed-in practice | D1 stores learner identity, session digests and opted-in study records. Verify ownership server-side on every request for records or PDFs. |
| Assigned interviews | Account deletion leaves the organizer's assigned record intact. The completion page requires the matching session proof and email for linking. |
| Voice and tutoring | Submitted content goes to the providers required by the selected feature. Avoid personal details in examples. Hide private windows before display sharing. |
| Public screenshots | Use synthetic responses. Do not include signed URLs, visible tabs, browser profiles or operator dashboards containing learner data. |

## Checks before merging

Use test identities and local SQLite fixtures for the authorization suite. Verify that the second account cannot retrieve the first account's report or clear its progress. Test individual session logout separately from sign-out everywhere. Verify that an invalid Google state or nonce leaves no learner session.

Keep server keys in Worker or Space secret storage. Frontend variables are visible in browser bundles. Do not supply production credentials to pull request workflows.

## If a secret is exposed

Rotate the affected secret at its provider, update only the services that consume it and check for misuse. Invalidate affected sessions or links according to the incident. Preserve a redacted timeline and share remediation privately with the maintainer. Deleting the visible copy alone does not revoke access.
