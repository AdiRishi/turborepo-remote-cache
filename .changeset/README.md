# Changesets

This repository uses [Changesets](https://github.com/changesets/changesets) to version packages and create release tags.

To describe a change for the next release, run `pnpm changeset` from the repository root. Choose the affected packages and the version bump for each. Describe what changes for users and include any upgrade steps.

Commit the generated Markdown file with the change. The release workflow combines pending changesets into a pull request that updates versions and changelogs. When that pull request merges, the workflow tags the releases.

See the [Changesets FAQ](https://github.com/changesets/changesets/blob/main/docs/common-questions.md) for help choosing a version bump or managing pending changesets.
