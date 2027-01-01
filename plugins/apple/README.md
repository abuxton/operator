# Apple's model

Shows your chats with Apple's own model, made with `fm chat`, the command that comes with macOS 27.

## What you see

- Every chat that `fm` has saved, with its title, its model, how many questions you asked and the last one. Open it to read all your questions.
- RUNNING while the chat is open in a terminal, and ENDED once it is closed. UNKNOWN means that Operator couldn't list your running programs.
- In the rain, whose turn it is, what it is doing and how full its context is are question marks, because `fm` records none of them.
- "Open fm chat" for one that has saved nothing since you opened it. It gets its own name after the first answer.
- A command that carries the chat on in a terminal. Operator only copies it.

The model's name is the one in the file. `system` is the model on your Mac. Any other runs somewhere else: Apple's larger model on Apple's servers, or one you added to `fm` yourself.

## How it works

`fm` keeps one file for each chat in `~/.fm/sessions`, and writes it again after every answer. Operator reads those files, and reads one again only when it has changed.

The files don't say which chat is open, when it began or in which folder. So Operator also looks through your running programs for `fm chat`, and asks the system which folder it runs in. It remembers that folder, and when the chat's file was first there.

<!-- facts -->
<!-- Written by `npm run docs:plugins` from operator.plugin.json. Change that, not this part. -->

### What to install

For **Apple's fm chat (macOS only)**:

- **macOS 27 on a Mac with Apple silicon**. The fm command comes with it. Older versions of macOS and Macs with an Intel processor don't have it, so there are no chats to show.

  Open System Settings, General, Software Update. To see whether you have fm already, run this.

  ```
  fm --help
  ```

  To undo it: There is nothing to undo if you have macOS 27. Going back to an older macOS means erasing the Mac and installing that again.

### Changes to your computer

For **Apple's fm chat (macOS only)**:

- **Apple Intelligence switched on**. The model that fm talks to is part of it. Without it, fm can't answer.

  Open System Settings, Apple Intelligence \& Siri, and switch on Apple Intelligence. The Mac then downloads the model, which can take a while.

  To undo it: Switch it off in the same place.

- **Apple's terms for fm**. fm may refuse to start until someone has agreed to them on this Mac. If fm chat opens, skip this.

  Run this, read the terms, and type yes if you agree. It asks for your password, because it counts for everyone who uses this Mac. You are agreeing with Apple, not with Operator.

  ```
  sudo fm license
  ```

  To undo it: Apple describes no way to take it back.

- **A first chat**. Operator shows the chats that fm saves, so there has to be one. fm saves every chat in \~/.fm/sessions, with everything that was said in it.

  Run this, ask something, and wait for the answer. Type /quit to leave.

  ```
  fm chat
  ```

  To undo it: Delete the chat's file in \~/.fm/sessions. This shows that folder in Finder.

  ```
  open ~/.fm/sessions
  ```

### Settings

They are in Operator, under PLUGINS.

| Setting | For | What it does | Default |
|---|---|---|---|
| Data folder | Apple's fm chat | Empty means \~/.fm, where fm always keeps its chats. Choose another only to look at a copy of them. Chats in a copy have no command to carry on. |  |

### What it can't show

- Apple's fm chat: Tokens, context and the time of each message don't show, because fm doesn't record them.
- Apple's fm chat: The folder shows only for a chat that was open while Operator was. With several open at once, only ones opened with --resume have it.
- Apple's fm chat: Nothing says which saved chat is open, unless it was opened with --resume. So RUNNING goes to the ones that changed last.
- Apple's fm chat: Operator can't tell a chat that is answering from one that is waiting for you.
- Apple's fm chat: Questions asked with fm respond don't show, because fm doesn't save them by itself.

### What it uses

- Reads: `~/.fm/sessions`
- Reads: The list of your running programs
- Reads: The folder each open fm chat runs in

<!-- /facts -->

## Your data

Nothing in `~/.fm` is ever changed, and Operator sends nothing anywhere. Your questions show in the chat's details, and never go into Operator's log.

In its own folder Operator keeps when each chat began and the folder it ran in. It keeps them under a code, not under the chat's name, because `fm` names a chat after what you talked about.

What you give `fm chat` as instructions can be seen in the list of running programs. Operator takes only the name after `--resume` from there, and whether it says `--continue`. It saves neither.

## If something is wrong

- **Not found on this computer.** You need macOS 27. Run `fm chat`, ask something, then choose CHECK AGAIN.
- **It has no sessions yet.** `fm` saves a chat after its first answer. `fm respond` saves nothing.
- **A chat shows RUNNING and isn't open.** With several chats open, Operator goes by which changed last. It is right again after the next answer in one that is open.
- **A chat has no command to carry on.** Its name has a space or another character that isn't safe to paste. Run `fm chat --continue` if it was your latest.
- **Some chats couldn't be read.** The log on this page names their files. A newer macOS may save them in another form, so look for a newer Operator.
