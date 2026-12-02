# HackoonDev projects

The homepage lists the games and links to their press kits. Each project page has its own visual theme, fact sheet, trailer, screenshots, and full-size artwork links.

Open [the homepage](index.html) in a browser. To serve the site locally, run this from the repository root and open the [local preview](http://127.0.0.1:8780/).

```sh
python -m http.server 8780
```

Project pages prefer the main Steam trailer and fall back to a trailer on the linked Steam demo. The player works on the published site, in the local HTTP preview, and when opening the HTML file directly. Steam HLS streams use the bundled [HLS.js 1.7.4](https://github.com/video-dev/hls.js/releases/tag/v1.7.4) when the browser needs it.

## Editing

- Edit `data/developer.json` for the developer bio, portrait, header avatar, social links, and copyright year.
- Edit `data/projects.json` for store-page publication order, screenshot layouts, Steam Library Logo links and visible bounds, build details, game descriptions, press kit genres, demo links, and public YouTube trailer IDs.
- Edit `data/press-artwork.json` for each game's public Steam artwork, native image dimensions, and smaller preview files where available.
- Edit `data/pt-BR.json` for Brazilian Portuguese labels and project copy. The build uses Steam's Brazilian Portuguese short descriptions when they're available. The language switch saves the preference in the browser and carries it between pages in the local file preview.
- Edit `assets/hub.css` for the homepage and `assets/project.css` for the individual game themes.

Regenerate the pages using the saved catalog.

```sh
node scripts/build.mjs
```

To refresh the known games from Steam and regenerate the pages together, run the refresh command. The snapshot supplies titles, short descriptions, release details, genres, platforms, demo IDs, screenshots, trailers, and Steam tags. It also supplies the homepage’s portrait library capsules and the project pages’ store capsules and Library Hero backgrounds.

```sh
node scripts/build.mjs --refresh-steam
```

The refresh also updates the screenshot and artwork ZIPs under `assets/downloads/` using Python 3. To rebuild just the archives from the saved data, run `python scripts/build-press-downloads.py` on Windows or `python3 scripts/build-press-downloads.py` on Linux.

The Steam widget beneath each project capsule loads on request in the selected language. The galleries use Steam thumbnails at regular sizes and full-size Steam images on wide or high-density displays. Font licenses are in `assets/fonts/`.

Social brand icons are from [Simple Icons](https://github.com/simple-icons/simple-icons/tree/16.39.0).

## GitHub Pages

Set **Settings → Pages → Source** to **GitHub Actions**. The included **Publish GitHub Pages** workflow refreshes Steam data and deploys the generated site daily, on pushes to `main`, or when run manually from the Actions tab. GitHub can pause schedules after 60 days of inactivity in a public repository. [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
