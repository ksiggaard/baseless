---
title: Sharing & AI assistant
order: 7
summary: Share a few pages with phones on your local network, and turn on an optional assistant that helps with your workspace.
---
# Sharing & AI assistant

## Share on your local network

Baseless can briefly serve a few chosen pages or databases to other devices on the same local network — phones, tablets, another laptop — while the desktop app is running. It is off by default, and it never exposes the whole workspace unless you ask it to.

> **Safety note:** traffic uses plain HTTP, so passwords and page content are visible to devices on the same local network. Use it on a network you trust, and never expose the port to the internet. There is no TLS, port forwarding or cloud relay.

1. Turn on **Settings → Application → Web sharing (LAN)** for this computer.
2. Open **Workspace → This workspace** and enable **Allow LAN web sharing for this workspace**. Optionally enable **Allow shared web pages and databases to be edited** — editing requires a sharing password.
3. Open the **Share on LAN** tab, pick a network interface and port (default 47860), set a password if you want write shares, and click **Start sharing**.
4. Choose **Share the entire workspace** or set each page and database individually to **Can view**, **Can edit**, **No access** or **Inherit**. Sharing a parent shares its children; sharing a database gives access to its row pages.
5. The share link and a QR code appear in the card — scan it or open it in a browser on the other device.

Sharing stops and all links become invalid when you switch or close the workspace, turn off sharing, or quit Baseless. An idle server stops after 15 minutes. If a phone cannot connect, the dialog offers an **Allow through firewall** button (UFW on Linux, Windows Firewall) and reminds you to check the interface address matches the phone's network.

**Quiz pages** have their own live mode: click **Present** on a quiz page to open a room that phones can join, with questions, timers, scores and a leaderboard.

## The optional AI assistant

An assistant is available but **off by default**. When you turn it on — **Settings → AI** — you choose the provider and use your own API key:

- Anthropic, OpenAI, DeepSeek, or any OpenAI-compatible endpoint;
- or an installed **Claude CLI** on your computer.

Once enabled, press `Ctrl/Cmd + Shift + A` to open the chat. The assistant can see your current page or database as context and work across the whole workspace: find pages, edit content, create databases, draft formulas and buttons. **It asks for confirmation before any destructive action**, and you can choose different modes that limit what it can change.

- **Inline help** — the Button and Formula editors include an **AI assist** box: describe what you want and get a draft to review before saving.
- **Workspace instructions, memory and skills** — optional shared guidance for the assistant that can travel with your Git workspace, while personal chats and memory stay local and are never synced.
- **Private items** — mark any page or database **Private** to hide it (and its children) from the assistant and from local MCP clients.
- **Privacy** — only the provider you choose receives the context it needs. Chats are stored locally in `.baseless/` and never go into Git.
- **MCP server** — for technical users, Baseless can expose your workspace to local AI tools through a local MCP server; it is off by default and per-workspace permissions let you allow reading or writing.
- **Diagnostics logs** — if something goes wrong, a tucked-away log viewer under **Settings → Application** keeps recent warnings and errors and can draft a GitHub issue report for you.
