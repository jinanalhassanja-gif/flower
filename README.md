# Flower

A 3D dahlia made only of the words "I love you" in 117 languages. Words gather out of the dark, form a bud above still water, and open into full bloom in about 27 seconds. There is no petal, leaf or stem model: take the words away and nothing is left.

## Open it

Double-click `docs/index.html`. It is one self-contained file and works offline.

- **Drag** to look around and **scroll** or pinch to zoom, once the flower has opened
- **R** or **double-click** to watch it grow again
- Add `?t=21` to the address to freeze one moment (in seconds)

To put it online, go to the repository's **Settings → Pages**, choose *Deploy from a branch*, and pick the `/docs` folder.

## Change it

```bash
npm install
npm run dev      # live preview
npm run build    # rebuilds docs/index.html
```

| To change | Edit |
|---|---|
| Colours, number and size of petals, leaves | `src/flower.js` |
| Petal shape and how it opens, light, water | `src/shaders.js` |
| Timing and camera moves | `growAt` and `SHOTS` in `src/main.js` |
| The phrases | `src/phrases.json` |

The bundled fonts contain only the letters used in the current phrases. New letters fall back to a system font.

## Credits

Inspired by [love-words-flower](https://github.com/hamzaghaffar029/creative-code-reels-main/tree/main/love-words-flower), original work by **Arpita Tech AI**, in a copy maintained by **Hamza Ghaffar**. The phrase list and the subsetted fonts come from that project; the flower, shaders and animation here are new. The fonts (Noto and Cormorant Garamond) are under the SIL Open Font License. Built with [three.js](https://threejs.org).
