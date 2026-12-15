# Publication guidelines

Use project-specific names and describe the actual change. Keep branch names, commit subjects and bodies, pull requests, comments, documentation, filenames and public metadata free of tool credits, drafting-service links, session identifiers, personal workspace paths and promotional badges. Preserve accurate human authorship, required notices and third-party licenses.

Before every push, inspect the full outgoing change, author and committer fields, trailers, branch name, image metadata and rendered pages. Confirm that only intentional project files are present. Use a normal project branch such as `studio-updates` or `site/photo-library`. If a service adds an unwanted visible attribution, stop before pushing. Never rewrite shared history to change attribution.

Run `git diff --check`, the Worker tests and the Firebase tests. Install the optional local publishing check on a new clone with `git config --local core.hooksPath .githooks` if no other hooks are required. The check also reads a local `studio.excludedPattern` regular expression for project-specific exclusions. Keep private exclusion lists outside the repository. Review a change on a separate branch before release.

Published studio content belongs in Studio Manager. Keep account details, credentials, financial records, private client requests, and local configuration outside the website and repository.
