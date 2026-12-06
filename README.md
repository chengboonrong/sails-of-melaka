# Sails of Melaka

Static site data and logic. No dependencies or build step.

Edit `site-data.js` to post an update: add an object to `SITE.updates` with
`date` (`YYYY-MM-DD`), `title` and `body`. Use a real calendar date. Updates
appear newest first; invalid dates are skipped and text is HTML-escaped.

Add HTTPS URLs to `SITE.links`: `beta`, `appStore`, `googlePlay`, `discord`,
`x` or `youtube`. Whitespace is trimmed; other protocols are ignored. Store
links take priority over the beta link. With neither, “Beta coming soon” links
to the first available Discord, X or YouTube channel, or stays plain text.
Empty follow links are hidden.

Set `SITE.trailer` to an 11-character YouTube video ID or an HTTPS YouTube
watch, embed or youtu.be URL. Leave it empty to hide the trailer.

Run tests with Node 26:

```sh
node --test tests/*.test.mjs
```

The plan's `node --test tests/` command fails to discover the directory on
Node 26.3.1; the glob above selects the test files explicitly.
