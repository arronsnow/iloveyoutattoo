# Publication guidelines

Use project-specific names and describe the actual change. Keep branch names, commit subjects and bodies, pull requests, comments, documentation, filenames and public metadata free of tool credits, drafting-service links, session identifiers, personal workspace paths and promotional badges. Preserve accurate human authorship, required notices and third-party licenses.

Before every push, inspect the full outgoing change, author and committer fields, trailers, branch name, image metadata and rendered pages. Confirm that only intentional project files are present. Use a normal project branch such as `studio-updates` or `site/photo-library`. If a service adds an unwanted visible attribution, stop before pushing. Never rewrite shared history to change attribution.

Run `git diff --check`, the Worker tests and the Firebase tests. Install the publishing check on each clone with `git config --local core.hooksPath .githooks` or chain it from an existing hook. Set `studio.excludedPattern` in the clone’s private Git configuration to the project’s case-insensitive extended regular expression for excluded service names, links, bylines and work paths. Keep the exclusion list outside the repository. The installed hook stops a push if the pattern is absent or invalid. It checks branch names, commit metadata, paths and text in each outgoing commit, including content removed in later commits.

Inspect binary metadata and rendered pages separately. Local hooks do not run on web edits or direct API updates. For those, check the candidate tree and commit metadata before moving the branch. Review changes on a separate branch before release.

The read-only Publication review workflow checks pushes and same-repository pull requests on branches that include it. It reads the private `STUDIO_PUBLICATION_PATTERN` setting, scans outgoing snapshots and flags a failed review without echoing matched text. Check the workflow result before merging. Inspect fork submissions locally. A hosted check runs after a push and cannot prevent the initial upload. The local hook is the first check.

Published studio content belongs in Studio Manager. Keep account details, credentials, financial records, private client requests, and local configuration outside the website and repository.
