# clout

[Tiếng Việt](README.vi.md)

![A pixel Claude thinks, reads through a magnifying glass and a book, types on a laptop, takes a whip combo and a critical hit, gets a coffee, watches a progress bar, then is knocked out by slippers](docs/demo.gif)

## This fork (hoangvunghi)

Forked from [hyu758/pixel-whip](https://github.com/hyu758/pixel-whip) (MIT). Adds data-engineering lines, `/whip-stats`
(all-time hits, K.O.s and coffees), a K.O. toast, a rage mode after 5 minutes, and Vietnamese by default. While Claude reads, edits or runs a command, the pane shows the crab acting it out (from upstream). It lives in a pane of its own (`/whip` opens
or closes it): a yard of five colored Claudes wandering about while three people with whips pick one
and lash it, with lightning, rain clouds, flying slippers and falling anvils on top. Install:

```
claude plugin marketplace add hoangvunghi/pixel-whip
claude plugin install pixel-whip-custom@pixel-whip-custom-mods
```

A 2D pixel-art toy for Claude Code. While Claude works, a small scene appears under the "thinking…" line, so you can hurry Claude along as you wait. A *clout* is a heavy blow, and one sound away from a certain name.

This is a fan-made mod, not affiliated with Anthropic.

## How to play

| Button | What it does |
| --- | --- |
| 💢 | Cracks the whip: 1 damage |
| 🩴 | Throws a slipper: 2 damage |
| ☕ | Hands over a coffee: heals 4 |

- Blows less than 1.6 seconds apart build a combo. Every fifth one is a CRIT, for 2 extra damage.
- Claude has 10 health. At zero it is a K.O., and a few seconds later Claude is back at full health.
- The whip also cracks by itself every 15 to 30 seconds while Claude works.
- Claude acts out what it is really doing: `...` while thinking, a magnifying glass or a book while reading files, a laptop while editing, a progress bar while a command runs. When it is only thinking it may also stroll, whistle or doze off.
- `/clout` hides the scene or brings it back.

It is only a toy: it adds nothing to your conversation, reads and writes no files, and makes no network requests. To know what Claude is doing it notes which kind of tool is running, and never changes a tool call or a permission.

## Requirements

The Claude Code extension for VS Code, 2.1.299 or later. It was built and tried on 2.1.354 on Windows. A terminal can't draw the scene, so nothing shows there.

## Install

In the Claude Code prompt box or a terminal session:

```
/plugin install clout --marketplace hyu758/clout
```

From a shell:

```
claude plugin install clout --marketplace hyu758/clout
```

### Coming from pixel-whip

This mod was called pixel-whip before 1.3.0. Install clout as above, then remove the old one:

```
claude plugin uninstall pixel-whip@pixel-whip-mods
claude plugin marketplace remove pixel-whip-mods
```

## Language

English by default, Vietnamese too. For Vietnamese, install from a shell with:

```
claude plugin install clout --marketplace hyu758/clout --config language=vi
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
