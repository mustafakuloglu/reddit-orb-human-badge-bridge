# Reddit Orb Human Badge Bridge

Static, secret-free World ID verification UI for the Reddit Orb Human Badge POC.

The Reddit Devvit WebView opens this page with a short-lived signed World request in the URL fragment. The fragment is never sent to GitHub Pages. This page renders the World connector as a QR code, polls World for the result, and returns the proof to the originating Devvit WebView with `postMessage`.

No Reddit username, RP signing key, or persistent user data is stored here.

## Development

```sh
npm install
npm run dev
npm run build
```

The production build is committed to `docs/` for GitHub Pages.
