# pixel-whip

[Tiếng Việt](README.vi.md)

![A pixel Claude types on a laptop, takes a whip combo and a critical hit, gets a coffee, then is knocked out by slippers](docs/demo.gif)

## This fork (hoangvunghi)

Forked from [hyu758/pixel-whip](https://github.com/hyu758/pixel-whip) (MIT). Adds data-engineering lines, `/whip-stats`
(all-time hits, K.O.s and coffees), a K.O. toast, a rage mode after 5 minutes, and Vietnamese by default. It lives in a pane of its own (`/whip` opens
or closes it): a yard of five colored Claudes wandering about while three people with whips pick one
and lash it, with lightning, rain clouds, flying slippers and falling anvils on top. Install:

```
claude plugin marketplace add hoangvunghi/pixel-whip
claude plugin install pixel-whip-custom@pixel-whip-custom-mods
```

A 2D pixel-art toy for Claude Code. While Claude works, a small scene appears under the "thinking…" line, so you can hurry Claude along as you wait.

## How to play

| Button | What it does |
| --- | --- |
| 💢 | Cracks the whip: 1 damage |
| 🩴 | Throws a slipper: 2 damage |
| ☕ | Hands over a coffee: heals 4 |

- Blows less than 1.6 seconds apart build a combo. Every fifth one is a CRIT, for 2 extra damage.
- Claude has 10 health. At zero it is a K.O., and a few seconds later Claude is back at full health.
- The whip also cracks by itself every 15 to 30 seconds while Claude works.
- `/whip` hides the scene or brings it back.

It is only a toy: it adds nothing to your conversation, reads and writes no files, and makes no network requests.

## Requirements

The Claude Code extension for VS Code, 2.1.299 or later. It was built and tried on 2.1.354 on Windows. A terminal can't draw the scene, so nothing shows there.

## Install

In the Claude Code prompt box or a terminal session:

```
/plugin install pixel-whip --marketplace hyu758/pixel-whip
```

From a shell:

```
claude plugin install pixel-whip --marketplace hyu758/pixel-whip
```

## Language

English by default, Vietnamese too. For Vietnamese, install from a shell with:

```
claude plugin install pixel-whip --marketplace hyu758/pixel-whip --config language=vi
```

## Contributing

Changes are welcome. Run the mod from your copy with `claude --plugin-dir .`, and before a pull request run:

```
claude plugin validate .
claude plugin test .
```

To add a language, add its block to `hooks/lang.ts` and its code to `options` in `.claude-plugin/plugin.json`. A bubble holds up to 17 characters; the tests check that.

| File | Holds |
| --- | --- |
| `hooks/register.tsx` | Buttons, rules, timers |
| `hooks/scene.ts` | The pixel art and its animation |
| `hooks/lang.ts` | Every word shown |

## License

[MIT](LICENSE)
