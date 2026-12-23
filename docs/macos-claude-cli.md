# Using Claude CLI with Baseless on macOS

Baseless can use an installed [Claude Code](https://docs.anthropic.com/en/docs/claude-code) CLI as its AI provider instead of an API key. On macOS this sometimes shows **Claude CLI (not found)** even though `claude --version` works in Terminal or Ghostty.

## Why it happens

Apps opened from Finder, Dock or Spotlight are launched by `launchd`, not by your shell. They do not inherit the `PATH` from your Terminal/Ghostty session, so Baseless cannot find tools installed in places like `~/.local/bin`, Homebrew, or an nvm Node installation.

Baseless 0.2.71 and later support `BASELESS_SYSTEM_PATH`: a Baseless-specific variable that is prepended to `PATH` for tools Baseless spawns (Claude CLI and its Node launcher). It does **not** change `PATH` for other apps.

## Quick fix (current login session)

In Terminal or Ghostty, where `claude --version` works, run:

```bash
launchctl setenv BASELESS_SYSTEM_PATH "$PATH"
```

Then fully quit Baseless with `Cmd+Q` and reopen it. Open **Settings → AI** and choose **Claude CLI**; it should now show **(detected)**.

`launchctl setenv` lasts until you log out or restart your Mac.

## Make it permanent

Create a per-user LaunchAgent so the variable is set at every login.

Save this as `~/Library/LaunchAgents/dk.baseless.env.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>dk.baseless.env</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>-ilc</string>
    <string>launchctl setenv BASELESS_SYSTEM_PATH "$PATH"</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
```

Load it once:

```bash
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/dk.baseless.env.plist
```

`/bin/zsh -ilc` reads your shell startup files, so it captures your current Homebrew/nvm/`~/.local/bin` PATH at login. Quit and reopen Baseless after logging in or loading the agent.

Check the value:

```bash
launchctl getenv BASELESS_SYSTEM_PATH
```

## Optional: set the Claude binary explicitly

If `claude` is installed under a non-standard name or isn't on the supplied PATH, point Baseless at the binary directly:

```bash
launchctl setenv BASELESS_CLAUDE "$(command -v claude)"
```

For a permanent setup, add a second `launchctl setenv BASELESS_CLAUDE ...` line to the LaunchAgent. If Claude Code is an npm wrapper (`#!/usr/bin/env node`), `BASELESS_SYSTEM_PATH` must still include the directory containing `node`.

> `whereis claude` can miss shell-installed binaries or show only one copy; use `command -v claude` in the same shell where `claude --version` works.

## Remove the changes

For the current session:

```bash
launchctl unsetenv BASELESS_SYSTEM_PATH
launchctl unsetenv BASELESS_CLAUDE
```

For the permanent LaunchAgent:

```bash
launchctl bootout gui/$(id -u)/dk.baseless.env
rm ~/Library/LaunchAgents/dk.baseless.env.plist
```

## Launch from a terminal instead

If you start Baseless from a terminal, it already inherits your shell PATH and needs none of the above:

```bash
# development checkout
npm start -- --prod

# installed app
/Applications/Baseless.app/Contents/MacOS/Baseless
```
