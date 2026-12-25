<h1 align="center">RAJDEEP</h1>

<p align="center">A portfolio that opens like a film. It stars a hooded hero I designed myself.</p>

<p align="center"><b><a href="https://c0d3k0ng.github.io/Portfolio/">Open the live site</a></b></p>

<p align="center"><img src=".github/media/film.webp" width="100%" alt="The hero leaps from a rooftop in the rain, fires a web at the camera, and the name RAJDEEP appears over the city as he swings away" /></p>

<p align="center"><img src=".github/media/thread.svg" width="100%" alt="" /></p>

## Swing it yourself

Hold left or right to fire a web at that wall. Let go to fly. Dodge the billboards, cranes, bridges and drones, and catch stars: they win back lives, and buy him new clothes. The avenue never ends.

<p align="center"><img src=".github/media/game.webp" width="100%" alt="Playing the endless swing game: the hero swings past billboards and drones above the traffic" /></p>

## Skills, hung on a web

Scroll and the web spins itself. Touch a skill to pluck its thread. With the sound on, each one plays its own note.

<p align="center"><img src=".github/media/skills.webp" width="100%" alt="The hero weaves a web and skill names light up along its threads" /></p>

<p align="center"><img src=".github/media/thread.svg" width="100%" alt="" /></p>

## Also inside

- **Make it yours:** spend the stars you catch on suits, trims and web colours. The weather, the hour and one ghostly suit are free. The site remembers.
- **Quick view:** everything on [one plain page](https://c0d3k0ng.github.io/Portfolio/#quick) that prints on one sheet.
- **Seven secrets:** find them all to unlock one more suit. A terminal is one of them.
- **A lab you can use:** scan a pretend network, find its three weak machines and fix them.
- **A shared drawing board:** sketch with a simulated teammate, or take away their pen.
- **Real swinging:** gravity, momentum and a rope that can only pull. Nothing is a canned animation.
- **Made for modest laptops:** it measures the graphics chip and drops effects before it drops sharpness.
- **Everyone gets in:** it works by keyboard, respects reduced motion, and stays readable without 3D or JavaScript.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
npm install
npm run dev
```

Then open http://localhost:4321.

| To change | Look in |
| --- | --- |
| Any words on the page | `src/content.js` |
| The film, city and hero | `src/intro/` |
| The rules of the game | `src/intro/run.js` |
| The hero's model | `scripts/`, then `npm run hero` (needs Blender), and save a half-size `hero-normal-s.webp` for phones |

Built with [Astro](https://astro.build) and [Three.js](https://threejs.org).

## Say hello

[LinkedIn](https://www.linkedin.com/in/rajdeep-saha-b92452292/) · [Email](mailto:1rajofficial0@gmail.com)

The hero, his logo and his suit are my own design. Please don't reuse them without asking.
