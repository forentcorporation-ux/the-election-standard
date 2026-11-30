# The Election Standard: your article editor

This package keeps Cloudflare as your host and uses Pages CMS as your article editor.
It is prepared for https://theelectionstandard.com.

Your live website has NOT been changed. Keep it running while you set up and test this version.
This is a complete GitHub-ready project, not a replacement ZIP to drag directly into Cloudflare.

## 1. Download and extract

Download The-Election-Standard-Editor.zip and choose Extract All.
Inside are public, content, scripts, tests, requirements.txt, and .pages.yml.
Keep these files together. Do not upload the ZIP itself to GitHub.

## 2. Put the files on GitHub

Because this website contains thousands of election-data files, use GitHub Desktop instead of uploading files through the GitHub website.

1. Create a free account at https://github.com if needed.
2. Install GitHub Desktop from https://desktop.github.com and sign in.
3. In GitHub Desktop choose File > New repository.
4. Name it the-election-standard and choose a folder on your computer. Click Create repository.
5. Choose Repository > Show in Explorer (Show in Finder on Mac).
6. Copy ALL the extracted package contents INTO that repository folder. Copy the contents, not an extra enclosing folder. Include .pages.yml and .gitignore.
7. Return to GitHub Desktop. The website files should appear under Changes.
8. Enter a summary such as Add website and article editor, then click Commit to main.
9. Click Publish repository. Keeping the repository private is recommended so draft article text is private. Both Cloudflare Pages and Pages CMS can access a private repository after authorization.

Important: requirements.txt and .pages.yml must sit directly at the repository's top level, beside public and content.

## 3. Create a NEW Cloudflare Pages project

Keep your existing direct-upload project. Do not delete it.

1. Sign into https://dash.cloudflare.com.
2. Open Workers & Pages.
3. Choose Create application > Pages > Connect to Git (wording may vary slightly).
4. Connect GitHub. Grant access to the-election-standard repository.
5. Select that repository and begin setup.
6. Enter these exact settings:

| Setting | Value |
| --- | --- |
| Project name | election-standard-editor (or another available name) |
| Production branch | main |
| Framework preset | None |
| Build command | python3 -m pip install -r requirements.txt && python3 scripts/build.py |
| Build output directory | dist |
| Root directory | Leave blank |

7. Click Save and Deploy. Wait for a successful build.
8. Open the temporary pages.dev website Cloudflare provides. Check the maps, homepage, and News page.

The maps use the bundled data. Publishing an article does not fetch or update election returns.

## 4. Connect the editor

1. Open https://app.pagescms.org.
2. Sign in with the SAME GitHub account.
3. If prompted, install/authorize the Pages CMS GitHub app for your repository.
4. Open the-election-standard and choose the main branch.
5. You should see Articles and the media library. The .pages.yml file configures these automatically.
6. Open an existing article. Confirm its title, cover, and text are visible.

If you see a configuration prompt instead of Articles, check that .pages.yml is at the top level of your GitHub repository, not inside an extra folder.

## 5. Test your first article

1. In Articles, choose New entry.
2. Enter a title and URL name. Example URL name: washington-election-guide.
3. Keep Publication status set to draft while writing.
4. Choose a publication date, category, and article type.
5. Add a short summary, upload a cover image, and describe the image in the accessibility field.
6. Write the article using the visual text editor. Use Heading 2 for main sections; these become the on-page contents links.
7. Add image credits, sources, a takeaway, and an optional related map link as useful.
8. Save the draft. It is stored in GitHub but excluded from public article pages, listings, search, RSS, and sitemap.
9. When ready, set Publication status to published and save.
10. Watch the new Cloudflare project build. After it succeeds, check its temporary URL. The article should appear in News, site search, the sitemap, RSS, and (if among the three newest) the homepage.

Existing articles remain available. Use JPG, PNG, or WebP cover photos you have permission to publish; landscape images work best. Existing original SVG illustrations are included in the media library.

## 6. Move your domain after testing

When the replacement site and editor work:

1. In the OLD Cloudflare Pages project, remove theelectionstandard.com from Custom domains. If www is attached too, handle it as well.
2. In the NEW project, open Custom domains > Set up a custom domain and enter theelectionstandard.com.
3. Follow Cloudflare's instructions to update/confirm the domain's DNS record and wait for the domain to become active. There may be a brief interruption during this switch.
4. If you use www.theelectionstandard.com, attach it too and redirect it to your preferred non-www address.
5. Open https://theelectionstandard.com and test the maps and an article.
6. Open https://theelectionstandard.com/sitemap.xml. Its links should use your real domain.
7. In Google Search Console submit sitemap.xml, or the full sitemap URL if requested.

Do not delete the old project until the new custom domain works. You can keep the old project as a fallback. You do not need a different domain or another Cloudflare account.

## Your everyday publishing routine

Open Pages CMS > Articles > New entry > write > upload cover > set status to published > Save.
Cloudflare then rebuilds and publishes the website. This may take a few minutes.
You do NOT upload another ZIP for each article.

To revise: edit the existing article and save. For a substantive revision, add the Updated date.
To unpublish: change status to draft and save. The next successful build removes that article's public page and discovery entries. Search engines may take longer to remove their cached listing.
A future publication date is a displayed date, NOT a scheduler. Leave the article as draft until ready to release it.
Keep URL names unchanged after publishing; changing one requires a redirect for old links.
Drafts are not rendered, but uploaded media files are publicly served. Do not upload confidential materials.

## If a publication fails

Open the new Cloudflare project > Deployments > the failed deployment > build log.
The error identifies the article and missing or invalid field. Common causes:

- URL name uses spaces, capitals, or duplicates an existing article.
- A published article is missing text, a summary, date, cover, or image description.
- The selected cover image was deleted.
- A related button has text but no link (or vice versa).
- An internal link points to a page or image that does not exist.

Fix the field in Pages CMS and save again. Cloudflare keeps serving the last successful deployment if a build fails.

## What has been verified

- All 10 existing articles migrate to individual editable Markdown files.
- The full build validates 28 HTML pages and local asset links.
- A temporary article was published, found in listings/search/feed/sitemap, then unpublished and verified absent.
- Rich text, uploaded cover images, and unsafe HTML filtering were checked.
- Canonical URLs, sharing metadata, robots.txt, and sitemap use theelectionstandard.com.

Your GitHub, Pages CMS, and Cloudflare accounts still need to be connected by you; this download does not sign in or deploy automatically.

## Reference documentation

- Cloudflare Git setup: https://developers.cloudflare.com/pages/get-started/git-integration/
- Pages CMS setup: https://pagescms.org/docs/quick-start/
- GitHub Desktop: https://docs.github.com/en/desktop
