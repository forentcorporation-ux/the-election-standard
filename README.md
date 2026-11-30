# The Election Standard

Start with **START-HERE.md** for step-by-step GitHub Desktop, Cloudflare, and Pages CMS instructions.

- Editable articles: `content/articles/*.md`
- Editor configuration: `.pages.yml`
- Uploaded images: `public/uploads/`
- Bundled maps and site assets: `public/`
- Site domain/contact: `content/site.json`
- Generated deployment: `dist/` (not tracked)

## Build

Python 3.12 is recommended.

```sh
python3 -m pip install -r requirements.txt
python3 scripts/build.py
```

Cloudflare Pages: preset **None**, production branch **main**, output **dist**, build command:

```sh
python3 -m pip install -r requirements.txt && python3 scripts/build.py
```

Optional `SITE_URL` environment variable overrides the configured origin. Use only an HTTPS origin, with no path. Default: https://theelectionstandard.com.

The build copies the bundled assets, loads published Markdown, generates the homepage/news/articles, applies shared navigation/policies, and rebuilds search, RSS, sitemap, canonical URLs and article metadata. It does not download fresh election data. Drafts default to unpublished; dates do not schedule publication.

`public` is the versioned base asset folder. Do not edit generated files inside `dist`. `content/news.json` is a generated cache and must not be edited. Uploads are public assets even when used by a draft.

Run the publishing integration check:

```sh
python3 tests/check-publishing.py
```

The test creates a temporary article and image, checks draft/publish/unpublish behavior through real builds, and cleans up. Run it only in a working copy without an article named editor-check.md.

## Preserve existing URLs

Article URLs keep their existing `news-SLUG.html` form. Do not change a published slug without adding a redirect. Private GitHub repositories are recommended for editorial drafts. This project has no visitor login or public upload endpoint.

This is a CMS-ready export of the site. Hosted GitHub/Cloudflare/Pages CMS account setup and domain switching are not performed by this package.
