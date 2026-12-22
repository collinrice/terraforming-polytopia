# Rustbloom

A turn-based terraforming game for iPhone, inspired by the feel of Polytopia. Grow cities, choose technologies and move a handful of units to bring a dead planet to life in 30 turns, while a toxic blight grows toward everything you build. Every tile it will take is marked a turn ahead.

It is a Progressive Web App made of plain static files. There is no build step, and it works offline once loaded.

## Put it on your iPhone

1. Make the repository public: **Settings > General > Danger Zone > Change visibility**.
2. Turn on Pages: **Settings > Pages > Deploy from a branch**, choose the branch and **/ (root)**, then save.
3. After a minute or two, open `https://<owner>.github.io/<repo>/` in Safari.
4. Tap **Share**, then **Add to Home Screen**.

An installed copy picks up a new release the next time it is opened online.

## Prototype

`proto/` is a separate, deliberately plain test of a new direction built around one number, Warmth. Open it at `/proto/`. Its rules are in `proto/rules.js`, and `node proto/balance.js` compares four styles of play.

## Develop

```
npm start          # serve at http://localhost:8080
npm test           # rules tests, including full games played by a bot
npm run balance    # bot results for each difficulty
npm run stamp      # run before committing: tells installed copies about the release
```

| File | What it does |
| --- | --- |
| `js/rules.js` | All game rules, map generation and tuning numbers. No rendering, and no randomness after the map is made |
| `js/view.js` | 3D scene, camera and animation |
| `js/models.js` | Every model, built from simple shapes in code |
| `js/main.js` | Interface, touch input, saving and the tutorial |
| `js/audio.js` | Synthesised sound and music |
| `tools/bot.js` | The average player used for balancing |

`vendor/three.js` is a trimmed bundle of [three.js](https://threejs.org) 0.188.0 (MIT). The typeface is Fredoka (SIL Open Font License). Rustbloom is not affiliated with Midjiwan or Polytopia.
