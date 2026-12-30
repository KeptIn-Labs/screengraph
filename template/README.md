# Screen flows of My app

The screens of the app and the ways between them, in the [screengraph](https://github.com/KeptIn-Labs/screengraph) format. A coding agent maintains the files; its instructions are in [AGENTS.md](AGENTS.md).

## See the map

Requires Node.js 22 or newer and [Git LFS](https://git-lfs.com), which stores the images.

```bash
git lfs install
git lfs pull
npm install
npm run check
```

Then open `dist/index.html` in a browser. To see the map of a pull request, download the artifact `viewer` from the run of its Check workflow.

`npm run check` runs `validate`, `lint` and a strict build. Each finding says what to fix.

## Extend it

Give a coding agent access to this repository and to the code of the app, and ask it to document a flow, for example: "Document the onboarding flow."

Commit `package-lock.json` as well, so that everybody uses the same version of the tools.

## Publish the viewer

> **Warning:** on most GitHub plans, the GitHub Pages site of a private repository is public. Anybody with the address can see every screenshot. Only GitHub Enterprise Cloud can limit who may open the site.

The workflow "Publish to GitHub Pages" runs only when you start it:

1. In the repository on GitHub, open **Settings > Pages** and set **Source** to **GitHub Actions**. For a private repository this needs a paid plan.
2. Open **Actions > Publish to GitHub Pages** and select **Run workflow**.

The address of the site is shown in the finished run. Run the workflow again to publish a newer version.
