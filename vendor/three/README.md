# three.js 0.188.0 (MIT)

`three.js` here is a minified subset of [three](https://www.npmjs.com/package/three) 0.188.0, self-hosted so the
app still has no build step and makes no third-party request for its graphics. To rebuild it (for example to
export another class), list the classes in an `entry.js` as `export { … } from 'three'`, then:

```bash
npm i three@0.188.0 esbuild
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=inline --outfile=three.js
```
