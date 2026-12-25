# Gates of Valhalla

![Six cats dressed as gods walk over a meadow in the clouds, their weapons on their backs](docs/walk.webp)

A plugin for [Claude Code](https://claude.com/claude-code) that adds a side panel where cat gods stand for the agents at work. Claude and each kind of subagent have a cat, and so does Google Antigravity if you use it. The cats walk between floating islands as their work changes, so you can see at a glance who is doing what.

**You need** Claude Code 2.1.354 or newer. The map shows in the Claude desktop app; in a terminal you get a card for each cat instead. It is built and tested on Windows 11; macOS and Linux have not been tested. Google Antigravity is optional.

![The map in English: five cats at work on their islands, one asleep in the meadow](docs/map.jpg)

*The moving picture is put together from the panel's own art. The others are renderings of the panel with sample data.*

## Install

Install it in **one** of these three ways. Each names this repository as the marketplace to install from. What you install in a terminal works in the desktop app too.

1. In the desktop app, click **+** next to the prompt box, then **Plugins**, then **Add marketplace** with `AofJaRo/Gates-of-Valhalla`, then **Add plugin** for Gates of Valhalla.

2. From a shell:

```
claude plugin install gates-of-valhalla --marketplace AofJaRo/Gates-of-Valhalla
```

3. At the prompt of a Claude Code terminal session:

```
/plugin install gates-of-valhalla --marketplace AofJaRo/Gates-of-Valhalla
```

If a terminal does not know `--marketplace`, or the plugin does not load, your Claude Code may be too old: check it with `claude --version`.

Then start a new session: the panel opens by itself. To open it again after closing it, type this where you type to Claude:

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

While a cat works, light of its own kind plays behind it and the island it is on lights up. When it is back on the meadow its weapon flares and petals fall, or a little rain if its work failed. The trees there shed petals while any cat is at work. If your system asks for reduced motion, the lights stand still and the short ones are left out.

You can use these names in the chat. When you write "Have Hermes look for it", the plugin adds a short note to your message that tells Claude which agent you mean. Any message with one of the names gets it, except a slash command; the note tells Claude to pass over it where you mean something else.

## What the panel shows

### The map

| Island | Work done there |
|---|---|
| Valhalla hall | Thinking before the first step, handing out work, waiting for your answer |
| Library | Reading files, opening skills |
| Forge | Editing files, making pictures, MCP and other tools |
| Arena | Running commands |
| Harbour | Searching the web |
| Meadow | Asleep, or finished |

Between two steps a cat thinks where it last worked. On its way it goes around the other cats, or jumps over them. When several set off together, some wait a moment for the others to go first.

- **Thought bubble:** the kind of work and the step a cat is on.
- **Coin:** the tokens it has read and written since your latest message (a turn that was under way when you wrote counts whole; Claude's own only until its next one begins), shown while it works. What it reads again from the cache is not counted.
- **Click a cat:** opens its card, with its latest steps and the name Claude gave the agent, if any. Click again to close it. A sleeping cat with no work has no card, except Zeus, who always has one.
- **×n badge:** when an island is full, several cats of one god stand as one. Click it to go through their jobs one at a time.

![Finished work in the meadow, with ×4 badges and one job that stopped midway](docs/meadow.jpg)

The map needs the desktop app. Elsewhere the panel shows cards instead, and **View cards** switches to them at any time.

### Tokens

The count on Claude's card and on each subagent's card moves while they work. It is an estimate until each step ends. "Claude team total" does not include Antigravity.

### Languages

The map lies in two rows of islands and fits a panel without scrolling. On a panel narrower than about 540 pixels it turns into a tall one.

![The narrow map in Japanese, Chinese and Korean](docs/languages.jpg)

## Team mode

Off by default. Its paw switch is in the panel, above the map or the cards, and stays as you leave it in later sessions. While it is on, every message you type, except a slash command, carries a note asking Claude to share suitable work among its subagents. Small jobs stay with Zeus. The note counts as your request for subagents, even if your own instructions tell Claude to start none unless you ask. Each subagent starts without your conversation and has to read for itself, so this uses more of your quota.

## Google Antigravity (optional)

[Google Antigravity](https://antigravity.google) is another AI agent, with a command line tool of its own called `agy`. Apollo stands for it. Everything above works without it. To use Apollo, [install `agy`](https://antigravity.google/docs/cli/install) and sign in to it yourself with `agy login`. The Antigravity paw switch at the top of the panel turns it on and off. It is on by default. Without `agy` on your computer there is nothing for it to start. If you have `agy` and do not want Claude to use it, turn the switch off. The switch works for the chat you turn it in and for chats you open later; other chats that are already open keep the setting they have.

The plugin gives Claude three more tools. They need `agy`, and they refuse to run while the switch is off:

| Tool | What it does | What it may touch |
|---|---|---|
| `ask_antigravity` | Answers questions, reviews, searches the web | Reads the project |
| `antigravity_image` | Makes or edits pictures, saved in `antigravity-images/` | Reads the project |
| `antigravity_edit` | Writes or edits files in the project | Not `.git`, `.claude`, `CLAUDE.md` or other settings files |

None of the three may run commands or call MCP servers.

`antigravity_edit` has limits you should know of:

- For safety it may not change the settings files listed above. The plugin looks for them before each job. It does not look inside `node_modules`, `.venv` or `__pycache__`, and cannot block a settings file that is new in a subfolder. If Antigravity writes one of those, Claude gets a warning afterwards.
- It may not write through links (symbolic links, or junctions on Windows), as they may lead out of the project. The three folders above are not searched for links either.
- It refuses to run in your home folder or above it, at the root of a drive, inside a settings folder such as `.claude`, and in projects with more than 5,000 folders, or with more settings files and links than it can block one by one.

Below the switch are the remaining Gemini limits and the time each one resets. If you pick a model that is not Gemini, they are the limits of those models instead. They cover text models only. Pictures have a limit of their own that `agy` does not report, so the panel learns of it only when a picture is refused.

The figures can be ten minutes old, or older in a chat where nothing happens, and may have been read by another of your chats: they share the last reading, which is kept on your computer. They are read again after each job and after each reset. If `agy` does not answer and there is no earlier reading, the panel says so and offers **Try again**.

The model menu chooses the model for questions and edits. On **Automatic (by task)**, each kind of work uses its own default. A model picked there is used even when you name another in the chat.

Runs of `agy` that Claude starts from a command or a script get a cat too. `agy` does not say which chat started it, so when two chats start it at the same time, each may show the other's runs. On Windows the panel knows when such a run ends. On macOS and Linux it counts a run as over once it has been silent for 20 seconds after its answer, or for 10 minutes if it is still at a step or has said nothing.

## Privacy

- The panel itself sends nothing anywhere. What it keeps stays on your computer: your language, view, switches and chosen model, and the last limits and model list from `agy`, with the time pictures can be made again. It also keeps which chat last switched Antigravity off, and when.
- Each Antigravity job sends Google the task Claude wrote for it, which may quote your chat or files, and whatever Antigravity reads in the project. **The plugin does not hold back files with secrets, such as `.env`.** If a project has any, turn the switch off before you work in it. All of it counts against your Antigravity quota.
- Turning the Antigravity switch off stops the three tools and any job they have under way. It does not stop `agy` itself: a command or script that starts `agy` still runs and still sends what it reads to Google.
- While the switch is on, the panel runs `agy usage` and `agy models` to show your limits and models, also when a session starts and before any job. `agy` may contact Google for them. While the switch is off, the panel runs neither.
- To show runs started from commands, it reads the files `agy` keeps in `~/.gemini/antigravity-cli`, your prompts and its answers among them, also while the switch is off. They stay on your computer.
- Pictures made with `antigravity_image` are copied into your project. The originals stay in that folder of `agy`'s, and so do pictures from runs started by a command.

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
| `hooks/effect.ts`, `hooks/art/effects.ts` | Light effects on the map |
| `hooks/lettering.ts` | Lettering on the map, with Thai mark placement |
| `hooks/words.ts` | The panel's words and the cat names it shows, in each language |
| `hooks/names.ts` | The cat names it recognises in your messages |
| `hooks/art/` | Generated pictures and letter outlines |

To add a language, add it to `Language` in `types/index.d.ts`, its words and cat names to `WORDS` and `LANGUAGES` in `hooks/words.ts`, and the spellings people may type to `hooks/names.ts`.

The painted originals and the scripts that cut them, which some comments call `gates-of-valhalla-art`, are not in this repository.

What changed in each version is in the [changelog](CHANGELOG.md).

## Credits

- The cats and the scenery were painted with Google's Nano Banana; the bridges, most of the weapons and the cats seen from behind were modelled in Blender.
- The light effects were made with TsubuNova, under the [MIT License](licenses/TsubuNova-MIT.txt).
- The lettering is [Mitr](https://github.com/cadsondemak/mitr) by the Mitr Project Authors, under the [SIL Open Font License 1.1](licenses/Mitr-OFL.txt).

## License

[MIT](LICENSE), except for the Mitr letter outlines in `hooks/art/letters.ts`, which stay under the SIL Open Font License 1.1.

This is an unofficial project. It is not affiliated with Anthropic or Google.
