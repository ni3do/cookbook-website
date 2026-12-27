# The Kyburz Table

This repository owns recipes, photos and edition settings for `https://recipes.kyburz.dev`. For recipe work, follow [the recipe guide](README.md#add-a-recipe). Only add content approved for the public site.

Open PRs against `main`. The **Jarvis release** check validates and builds the edition. Merge only after review and a successful check. After merge verify the changed page publicly. Deployment is automatic.

Change app behavior in `ni3do/cookbook-engine`, not here. Leave `ni3do/k-lab`, generated release revisions and server access to the hosting operator. If CI fails, fix the edition or report an engine problem. If CI succeeds but the site has not updated, report the PR and Actions run to Simon.
