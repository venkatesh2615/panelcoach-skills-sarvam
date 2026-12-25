# Five-day public release

The private repository is the production source. Each public PR identifies the feature it imports and the private revision that supplied it. The percentages below are milestones for feature coverage.

| Day | Target by end of day | Public release |
| --- | --- | --- |
| 1 | About 30% | Import scenario generation, learner entry, the interview-to-tutor handoff and their browser checks. |
| 2 | About 60% | Import Google reviewer permissions, masked audit screens and the shared guest admin workspace. |
| 3 | About 90% | Import contextual Skill Studio, regional personas, live tutor rooms and their D1 migration. |
| 4 | All product changes | Reconcile frontend, Worker, agent, migrations and tests against the private production revision. Include fixes found during live verification. |
| 5 | Submission | Refresh the README, architecture diagrams, installation guide and screenshots. Record both release SHAs, compare product trees and open the live learner and judge entry points. |

Use reviewable feature commits and PRs against main. Keep credentials, development databases and local deployment state out of both release trees.
