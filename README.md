# Gates of Valhalla

![Six cats dressed as gods walk over a meadow in the clouds, their weapons on their backs](docs/walk.webp)

A panel for [Claude Code](https://claude.com/claude-code) where cat gods stand for the agents at work. Claude, its subagents and Google Antigravity each get a cat. The cats walk between floating islands as their work changes, so you can see at a glance who is doing what.

![The map in English: five cats at work on their islands, one asleep in the meadow](docs/map.jpg)

*The moving picture is put together from the panel's own art. The others are renderings of the panel with sample data.*

## Install

The map needs the Claude Code desktop app; in a terminal the panel shows a simpler view of cards instead. Built and tested on Windows 11 with Claude Code 2.1.354. Older versions may not load it, or may not know the `--marketplace` option below: check yours with `claude --version`. macOS and Linux have not been tested.

Install it in **one** of these three ways.

1. At the prompt of a Claude Code terminal session:

```
/plugin install gates-of-valhalla --marketplace AofJaRo/Gates-of-Valhalla
```

2. From a shell:

```
claude plugin install gates-of-valhalla --marketplace AofJaRo/Gates-of-Valhalla
```

3. In the desktop app, click **+** next to the prompt box, then **Plugins**, then **Add marketplace** with `AofJaRo/Gates-of-Valhalla`, then **Add plugin** for Gates of Valhalla.

Then start a new session: the panel opens by itself. To open it again after closing it, type:

```
/gates-of-valhalla
```

The panel starts in Thai. Pick another language from the menu at the bottom of the panel, labelled **ภาษา**: ไทย, English, 日本語, 中文 or 한국어. Your choice is kept for later sessions.

## Who is who

| Cat | Stands for | Usual work |
|---|---|---|
| Zeus | Claude, the lead | Decides, makes the main change, checks the rest |
| Hermes | `Explore` subagents | Searches many files |
| Minerva | `Plan` subagents | Plans a large change |
| Thor | `general-purpose` subagents | Takes on a separate piece of work |
| Vulcan | Every other kind of subagent | Code review and special tasks |
| Apollo | Google Antigravity (`agy`) | Second opinions, pictures, file edits |

Each god has a weapon: Zeus a thunderbolt, Hermes a caduceus, Minerva a spear and shield, Thor his hammer Mjolnir, Apollo a bow and Vulcan a forging hammer. A cat holds it while it thinks or celebrates, sleeps beside it, and carries it on its back when it walks. At work its paws are full.

You can use these names in the chat. "Have Hermes look for it" adds a short note telling Claude which agent you mean.

## What the panel shows

### The map

| Island | Work done there |
|---|---|
| Valhalla hall | Thinking, handing out work, waiting for your answer |
| Library | Reading files, opening skills |
| Forge | Editing files, making pictures, MCP and other tools |
| Arena | Running commands |
| Harbour | Searching the web |
| Meadow | Asleep, or finished |

- **Thought bubble:** the kind of work and the step a cat is on.
- **Coin:** the tokens it has used this turn.
- **Click a cat:** opens its card, with its latest steps. Click again to close it. A sleeping cat with no work has no card.
- **×n badge:** when an island is full, several cats of one god stand as one. Click it to go through their jobs one at a time.

![Finished work in the meadow, with ×4 badges and one job that stopped midway](docs/meadow.jpg)

The map needs the desktop app. Elsewhere the panel shows cards instead, and **View cards** switches to them at any time.

### Tokens

The count on Claude's card and on each subagent's card moves while they work. It is an estimate until each step ends. "Claude team total" does not include Antigravity.

### Languages

On a narrow panel the map turns into a tall one.

![The narrow map in Japanese, Chinese and Korean](docs/languages.jpg)

## Team mode

Off by default. Its paw switch is in the panel, above the map or the cards. While it is on, every message you type carries a note asking Claude to share suitable work among its subagents. Small jobs stay with Zeus. Each subagent starts without your conversation and has to read for itself, so this uses more of your quota.

## Google Antigravity (optional)

Everything above works without it. To use Apollo, [install the Antigravity command line tool](https://antigravity.google/docs/cli/install) (`agy`) and sign in to it yourself with `agy login`. The Antigravity paw switch at the top of the panel turns it on and off. It is on by default. Without `agy` on your computer there is nothing for it to start. If you have `agy` and do not want Claude to use it, turn the switch off.

The mod gives Claude three more tools. They need `agy`, and they refuse to run while the switch is off:

| Tool | What it does | What it may touch |
|---|---|---|
| `ask_antigravity` | Answers questions, reviews, searches the web | Reads the project |
| `antigravity_image` | Makes or edits pictures, saved in `antigravity-images/` | Reads the project |
| `antigravity_edit` | Writes or edits files in the project | Not `.git`, `.claude`, `CLAUDE.md` or other settings files |

None of the three may run commands or call MCP servers.

Below the switch are the remaining Gemini limits and the time each one resets. If you pick a model that is not Gemini, they are the limits of those models instead. They cover text models only. Pictures have a limit of their own that `agy` does not report, so the panel learns of it only when a picture is refused.

The model menu chooses the model for questions and edits. On **Automatic (by task)**, each kind of work uses its own default.

Runs of `agy` started from a command or a script get a cat too. Knowing when such a run has ended relies on how Windows locks files.

## Privacy

- The panel itself sends nothing anywhere. Your settings stay on your computer.
- What Antigravity reads during a job goes to Google and counts against your Antigravity quota.
- Turning the Antigravity switch off stops the three tools and any job they have under way. It does not stop `agy` itself: a command or script that starts `agy` still runs and still sends what it reads to Google.
- While the switch is on, the panel runs `agy usage` and `agy models` to show your limits and models. While it is off, the panel runs neither.
- To show runs started from commands, it reads the files `agy` keeps in `~/.gemini/antigravity-cli`.

## Development

```
claude plugin test .
claude plugin validate .
```

| File | What is in it |
|---|---|
| `hooks/register.tsx` | The hooks, the tools and the saved settings |
| `hooks/view.tsx` | What the panel draws |
| `hooks/map.ts`, `hooks/walk.ts` | Islands, bridges, seats and walking |
| `hooks/lettering.ts` | Lettering on the map, with Thai mark placement |
| `hooks/words.ts`, `hooks/names.ts` | Words and cat names in each language |
| `hooks/art/` | Generated pictures and letter outlines |

To add a language, add it to `Language` in `types/index.d.ts`, its words to `WORDS` and `LANGUAGES` in `hooks/words.ts`, and the cat names in `hooks/names.ts`.

The painted originals and the scripts that cut them, which some comments call `gates-of-valhalla-art`, are not in this repository.

What changed in each version is in the [changelog](CHANGELOG.md).

## Credits

- The cats and the scenery were painted with Google's Nano Banana; the bridges, most of the weapons and the cats seen from behind were modelled in Blender.
- The lettering is [Mitr](https://github.com/cadsondemak/mitr) by the Mitr Project Authors, under the [SIL Open Font License 1.1](licenses/Mitr-OFL.txt).

## License

[MIT](LICENSE), except for the Mitr letter outlines in `hooks/art/letters.ts`, which stay under the SIL Open Font License 1.1.

This is an unofficial project. It is not affiliated with Anthropic or Google.
