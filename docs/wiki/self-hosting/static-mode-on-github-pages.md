---
title: Your own copy on GitHub Pages
description: Publish the DBTableSketch app and its docs on your own GitHub Pages site, from a fork of the repository, or build the site on your computer.
---

This site, with the app at `/app/`, is a static site: plain files that run in
the browser, with no server behind them. You can publish your own copy on
GitHub Pages from a fork of the repository. Diagrams stay in each visitor's
browser, as they do here.

## What you need

- A GitHub account.
- The [GitHub CLI](https://cli.github.com/) (`gh`), signed in, for the
  commands below. Every step can also be done on github.com.

Check that the GitHub CLI is signed in, and find your user name:

```sh
gh auth status
gh api user --jq .login
```

In the commands below, put your user name in place of `YOUR-NAME`.

## Publish with GitHub Pages

1. **Fork the repository.** Keep its name, `dbtablesketch`: the site is
   built for the address `/dbtablesketch/`.

   ```sh
   gh repo fork shibbirweb/dbtablesketch --clone=false --default-branch-only
   ```

2. **Turn on Actions in your fork.** A fork starts with its workflows off.
   Open the **Actions** tab of your fork on github.com and click **I
   understand my workflows, go ahead and enable them**.

3. **Publish Pages from Actions.** In your fork, open **Settings > Pages**
   and set **Source** to **GitHub Actions**, or run:

   ```sh
   gh api --method POST repos/YOUR-NAME/dbtablesketch/pages -f build_type=workflow
   ```

4. **Let `develop` deploy.** Open **Settings > Environments >
   github-pages**. Under **Deployment branches and tags**, make sure
   `develop` is allowed; add it if the list names other branches only.

5. **Run the Website workflow** on `develop`, then watch it. It builds the
   website and the app, tests them under `/dbtablesketch/`, deploys them and
   tests the published site.

   ```sh
   gh workflow run website.yml --repo YOUR-NAME/dbtablesketch --ref develop
   gh run list --repo YOUR-NAME/dbtablesketch --workflow website.yml --limit 1
   gh run watch RUN-ID --repo YOUR-NAME/dbtablesketch
   ```

   `gh run list` shows the run's ID; put it in place of `RUN-ID`.

6. **Open your site** at `https://YOUR-NAME.github.io/dbtablesketch/`, and
   the app at `https://YOUR-NAME.github.io/dbtablesketch/app/`. To check
   from the command line:

   ```sh
   curl -sI https://YOUR-NAME.github.io/dbtablesketch/app/
   ```

   The first line of the answer ends in `200`.

The fork's other workflows (the checks and the release workflows) may run
too. Only the Website workflow is needed for the site; you can turn the
others off in the **Actions** tab.

## Update your copy

Bring your fork up to date with the main repository, then run the Website
workflow again (step 5):

```sh
gh repo sync YOUR-NAME/dbtablesketch
gh workflow run website.yml --repo YOUR-NAME/dbtablesketch --ref develop
```

## Build it on your computer

To build the same site without GitHub Actions, you need
[Git](https://git-scm.com/) and [Bun](https://bun.sh/):

```sh
git clone https://github.com/shibbirweb/dbtablesketch.git
cd dbtablesketch
bun install --frozen-lockfile
PAGES_BASE_PATH=/dbtablesketch bun scripts/build-pages-site.ts
bun website/scripts/serve-pages-site.ts website/out 4174 /dbtablesketch
```

The last command serves the site the way GitHub Pages does, at
`http://127.0.0.1:4174/dbtablesketch/`; stop it with Ctrl+C. The built site
is in `website/out`. To publish it on another static host, set
`PAGES_BASE_PATH` to the path the site will live under (leave it empty for
the root of a domain), build again and upload that folder. Links straight
into the app, such as a bookmarked diagram, need a host that answers unknown
paths with the site's `404.html`, as GitHub Pages does.
