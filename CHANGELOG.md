# Changelog

## 1.20.4 - 2026-12-25

### Fixed

- **Tokens:** a cat's count and the team's total now add up everything since your latest message. A message you send while Claude is still working starts its own count, a cat called on again goes on from its earlier count, and cats that Claude Code no longer lists stay in the total.
- **Cats:** "and N more" is now a button that shows the hidden cards one after another. A question to you is shown before anything else a cat is doing, also while it walks. A cat no longer waits in mid-air, and a turn that ends late no longer stops the next one.
- **`agy` started from a command:** its cat now also comes for `agy --continue`, for runs in the background and after a reload. Pictures painted side by side each end their own step, and a run in a neighbouring project is no longer taken for one of yours.
- **Antigravity jobs:** switching it off or pressing Esc before a job has started now stops it. If a job fails, you are still told of the pictures it had saved.
- **`/clear`:** agents that work on in the background keep their steps and tokens.
- Links to files with `&` in their name open, and names with Markdown signs are shown as they are.
- Long sessions use less memory.

### Changed

- The row of Antigravity's switch says it is ready only once `agy` has answered.
- Cats' names are no longer recognised inside longer words, such as เพอร์ซีอุส.
- The README is more exact about links, kept data, runs that Claude starts and how tokens are counted.

## 1.20.3 - 2026-12-24

### Fixed

- Switching Antigravity off while an edit is being prepared now keeps it from starting.
- Antigravity may no longer edit files through links, which can lead out of the project, and pictures are not copied through one.
- The panel stays quick in long sessions with many agents.

### Changed

- The README says more about what goes to Google, warns that files with secrets are not held back, and starts with the desktop app.

## 1.20.2 - 2026-12-24

### Fixed

- The panel no longer goes blank when `agy` offers 64 models or more or names one twice, when a cat walks to a tool with a very long name, or when you open an answer with a damaged file name.
- On Zeus' card, once Zeus is done, the team's total keeps up with every cat instead of falling up to a hundred tokens behind for each.
- Clearer wording: the token line in English, Japanese and Chinese, the count of steps in Japanese, Chinese and Korean, runs started from a command in Korean, and the Thai spelling of "quota".

## 1.20.1 - 2026-12-24

### Fixed

- Petals and rain no longer have a grey edge, which showed most against the sky, and the petals are pinker.
- Where the panel shows cards instead of the map, as in a terminal, the running token count moves each second again instead of a hundred tokens at a time.
- The map is no longer redrawn each second after you open the card of a finished cat and then send new work.
- The README says what the coin counts, what reduced motion leaves out and where the cat names are.

## 1.20.0 - 2026-12-24

### Added

- The map has light effects, made with [TsubuNova](licenses/TsubuNova-MIT.txt). Each god has its own while at work: Zeus lightning, Hermes wind and leaves, Minerva a star compass, Thor violet thunder, Vulcan a whirl of fire and Apollo a golden sun.
- An island lights up while a cat works there: braziers in the hall, stars over the library, embers at the forge, a ring in the arena and ripples in the harbour. Its signboard glints as work begins.
- A cat that comes home from work is welcomed: its weapon flares and petals fall about it, three times. If its work failed, a little rain falls on it instead.
- The trees in blossom on the meadow shed petals while any cat is at work.

If your system asks for reduced motion the effects stand still.

### Changed

- A token count that would read the same as before no longer has the panel redrawn, and a redraw no longer goes over long Antigravity answers that nobody has open.

## 1.18.4 - 2026-12-23

### Fixed

- On a narrow panel the names of the cats and of the islands are no longer cut short. A cat alone on its island has the whole width for its name, and where cats stand side by side the letters are smaller instead.

## 1.18.3 - 2026-12-23

### Changed

- On the map each cat always goes by its god's name. A name that Claude gave the agent, which used to stand there cut short, is on the cat's card. The pictures in the README show it.

## 1.18.2 - 2026-12-23

### Changed

- The panel is redrawn less often, so a walking cat has less to stumble over. With four cats at work, a simulated busy minute takes 135 redraws instead of 244. The final token count of a request and the end of a tool now wait until no cat is walking, and all cats share one clock for their running counts.

### Fixed

- The panel no longer goes blank for a moment in the rare case that a cat's jump was squeezed to no length between two others.

## 1.18.1 - 2026-12-23

### Changed

- Cats walk more smoothly. One step blends into the next, the number of steps goes by the distance, and a cat that arrives stands still instead of treading on the spot. The panel is also redrawn less often while a cat walks, as each redraw could make it stutter: the token count waits, and cats that arrive at about the same time share one.
- Cats that set off together no longer walk inside one another for seconds: some wait up to 1.2 seconds for the others to go first.

### Fixed

- The panel no longer goes blank when the name or task of an agent holds control characters, such as terminal color codes.
- A cat that changes its mind twice on a bridge no longer walks off it.
- Long words over a cat at the edge of the map no longer push it to the side.
- Between two jumps, a cat no longer lands on another. Nor does it walk through one that has just sat down.

## 1.18.0 - 2026-12-23

### Added

- A walking cat no longer goes straight through the others. It takes the bridge with fewer cats in the way, goes around behind one that stands alone, and jumps over those it cannot go around. When two cats meet on their way, one jumps over the other.

### Fixed

- Long words over a cat on a short walk are no longer cut off at the sides.

## 1.17.5 - 2026-12-23

### Changed

- The map lies down: two rows of three islands, wider than high. On a panel 720 pixels wide it is 614 pixels high instead of 855, so all of it shows without scrolling. Panels narrower than about 540 pixels keep the tall map.
- A cat that waits for you or has failed stands in the middle of the back row, where there is room for all it says.
- The panel is drawn a little sooner, by about 40 milliseconds.

### Fixed

- Quota figures that `agy` gives in the first 30 seconds after a reset, which may still be the old ones, are read again.
- A cat that is walking when the panel is closed and opened goes on from where it is, not from the start.
- On macOS and Linux, a run of `agy` started from a command is no longer shown as failed while it is still working. Not tested on those systems.
- `antigravity_edit` refuses a project where a settings file lies under a folder with `*` in its name, as `agy` would not keep to that rule.
- Links to files with `?` or `#` in their names open.

## 1.17.4 - 2026-12-23

### Fixed

- Walking cats no longer jump back and forth. The panel used to load the picture of a walk again each time anything in it changed, such as the token count.

### Changed

- The panel opens before the plugin does the slower part of its start, so it shows sooner when you open or switch chats.
- Chats share what `agy` last told about the quota and the models. One opened within ten minutes of that no longer runs `agy` for it.

## 1.17.3 - 2026-12-23

### Fixed

- The quota bars and the model list no longer stay away for the whole session when `agy` is slow to answer at the start. The panel tries again after 15 seconds, 1 minute and 5 minutes, and later when a turn ends.

### Added

- While there is no quota to show, the panel says whether it is being read or could not be read, with a button to try again.

## 1.17.2 - 2026-12-22

### Added

- The plugin has an icon: the bolt of Zeus on a cat's head.
- The README opens with a moving picture of the six cats.

## 1.17.1 - 2026-12-22

### Fixed

- A cat that has finished or failed stays on show until your next message. Before, it went back to sleep as soon as a background agent reported back or a scheduled prompt ran.
- When a command starts `agy` to make a picture and no picture comes, Apollo's job now shows as failed.

### Changed

- The README says that the three ways to install are alternatives, how to check your version, and what the Antigravity switch does without `agy`.
- The pictures in the README show the switches in their right place.

## 1.17.0 - 2026-12-22

### Changed

- On the map, cats now hold their weapons in their paws while they think or celebrate. They sleep with the weapon beside them and carry it on their back when they walk, whether you see them from the front or from behind.
- The weapons of Hermes, Minerva, Thor, Apollo and Vulcan are now modelled in 3D. For Zeus, only the view from behind is new.
- The pictures in the README show the new weapons.

## 1.16.1 - 2026-12-22

### Changed

- The README now explains more:
  - what the mod needs, before the install steps
  - how to get `agy` and sign in to it
  - where the Antigravity and team mode switches are
  - what the Antigravity switch does not stop: a command or script that starts `agy` still runs, and still sends what it reads to Google

### Fixed

- While the Antigravity switch is off, the panel no longer runs `agy usage` to check your limits. It checks again as soon as you turn the switch on.
- Cats seen from behind now match the colour tone of the other cat pictures, and their ears are whole.

## 1.16.0 - 2026-12-22

### New

- The islands, bridges, meadow and sky are now seen at an angle from above.
- On the map, each god has its own weapon with it while it walks, thinks, celebrates or sleeps. At work its paws are full.
  - Zeus: a thunderbolt
  - Hermes: a caduceus
  - Minerva: a spear and shield
  - Thor: his hammer Mjolnir
  - Apollo: a bow
  - Vulcan: a forging hammer
- Zeus has a new 3D look on the map. His picture on the cards is the same as before.

### Changed

- Cats walking up the map are now seen from behind.
- Cats side by side on an island stand slightly in front of and behind each other instead of in a straight line.
- The islands and bridges are laid out anew, on the wide map and on the narrow one. Both maps are a little taller.

### Fixed

- Thought bubbles no longer cover the name boards of the islands above them.

## 1.13.0 - 2026-12-22

First version in this repository.

- **The map:** cat gods stand for Claude, its subagents and Google Antigravity, and walk between floating islands as their work changes. The map needs the desktop app; elsewhere the panel shows cards.
- **Details at a glance:** thought bubbles show the current step and coins show the tokens used this turn. Click a cat at work to see its latest steps.
- **Names in chat:** call a cat by name, as in "Have Hermes look for it", and Claude is told which agent you mean.
- **Team mode:** asks Claude to share suitable work among its subagents. It is off by default and uses more of your quota.
- **Google Antigravity (optional):** Claude can ask it questions, have it make pictures and let it edit project files. It needs the `agy` command line tool. A switch in the panel turns these three tools off. The panel also shows your remaining limits for text models: those for Gemini, or those for the other models if you pick one of them.
- **Five languages:** Thai, English, Japanese, Chinese and Korean. The panel starts in Thai and remembers your choice.
- Open the panel again at any time with `/gates-of-valhalla`.
- Built and tested on Windows 11. macOS and Linux have not been tested.
