<h1 align="center">RAJDEEP</h1>

<p align="center">A portfolio that opens like a film. It stars a hooded hero I designed myself.</p>

<p align="center"><b><a href="https://c0d3k0ng.github.io/Portfolio/">Open the live site</a></b></p>

<p align="center"><img src=".github/media/film.webp" width="100%" alt="The hero leaps from a rooftop in the rain, fires a web at the camera, and the name RAJDEEP appears over the city as he swings away" /></p>

<p align="center"><img src=".github/media/thread.svg" width="100%" alt="" /></p>

## About

This is the personal developer portfolio of **Rajdeep Saha**, a computer science student from West Bengal, India, looking for opportunities in cybersecurity. It shows my projects, skills, experience and education.

It is a personal project and not a business. Nothing is for sale, there are no ads, and the stars in the game are only points.

| | |
| --- | --- |
| **Website** | [c0d3k0ng.github.io/Portfolio](https://c0d3k0ng.github.io/Portfolio/) |
| **Status** | Finished and live |
| **Email** | [1rajofficial0@gmail.com](mailto:1rajofficial0@gmail.com) |
| **GitHub** | [C0D3K0NG](https://github.com/C0D3K0NG) |
| **LinkedIn** | [Rajdeep Saha](https://www.linkedin.com/in/rajdeep-saha-b92452292/) |

## Projects

- **Network Vulnerability Assessment Lab:** a lab for finding weak spots before someone else does. I scanned local and virtual networks with open-source tools, found Linux misconfigurations, and wrote up a fix for each finding.
- **SyncBoard:** a drawing board that several people can work on at the same moment, with live changes over WebSockets, control over who can do what, and Docker on Linux.

Both have a small working demo on the site.

## Swing it yourself

Hold left or right to fire a web at that wall. Let go to fly. Dodge the billboards, cranes, bridges and drones, and catch stars: they win back lives, and buy him new clothes. The avenue never ends.

<p align="center"><img src=".github/media/game.webp" width="100%" alt="Playing the endless swing game: the hero swings past billboards and drones above the traffic" /></p>

## Skills, hung on a web

Scroll and the web spins itself. Touch a skill to pluck its thread. With the sound on, each one plays its own note. On a phone he swings to a new building and fires a new web for each kind of skill.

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

## The hero

The hero, his logo and his suit are my own design. Please don't reuse them without asking.
