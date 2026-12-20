# DeskConnect

Control your Windows PC from your phone over Wi-Fi: touchpad, media, clipboard, files, signatures, voice typing and more, with no cables.

[Shqip](README.sq.md) · English

## What you can do

- **Control**: your phone becomes a touchpad. Move, click, right-click, double-click, scroll, drag & drop, zoom, and a virtual keyboard.
- **Media**: play/pause, next/previous, volume, mute, ±5s/±10s seek and fullscreen.
- **Clipboard**: copy on one device, paste on the other, with a history.
- **Files**: send photos, videos, documents and APKs between the phone and the PC, with a progress bar.
- **Signature**: draw your signature with your finger and place it on a PDF.
- **Quick**: type on the PC by voice or keyboard, open a link on the PC, and take a screenshot of the PC that is shown only on your phone.
- **Apps**: open your programs, folders, files and websites on the PC from a list you control.
- **Power**: lock, sleep, restart or shut down the PC. These buttons are off by default.
- **PC info**: CPU, RAM, battery and Wi-Fi at a glance.
- **Settings**: dark/light theme, touchpad sensitivity, vibration, sounds, button layout, which tabs to show, Albanian/English.

## Quick start

1. On the PC, download `DeskConnect-Setup.exe` from [deskconnect.vercel.app](https://deskconnect.vercel.app) and install it. A small icon appears near the clock.
2. A page opens on the PC with a QR code and a 6-digit code.
3. On the phone (same Wi-Fi), open the website and scan the QR code, or choose "Enter code". You are connected.

Next time the phone reconnects by itself.

## Requirements

- Windows 10 or 11 (64-bit).
- The phone and the PC on the same Wi-Fi. Mobile data does not work.
- A modern browser on the phone (Chrome, Safari, Edge, Firefox). The Android app is coming soon. On iPhone, use the website and add it to the Home Screen.

## Installing and Windows warnings

The installer is not code-signed yet, so Windows SmartScreen may show "Windows protected your PC". Click **More info**, then **Run anyway**.

To check that your download is genuine, compare its SHA-256 with the one in the release notes:

```powershell
Get-FileHash .\DeskConnect-Setup.exe -Algorithm SHA256
```

On first run, Windows Firewall may ask about `node.exe`. Allow **Private networks**. If the phone cannot connect, right-click the tray icon and choose "Fix connection (Firewall)".

## Using the extra tabs

- **Quick**: click the field you want to type in on the PC, then dictate or type on the phone and press "Type it on the PC". Voice dictation depends on the phone's browser. If it does not work, use the microphone key on your phone keyboard. Typing uses the PC clipboard for a moment and then restores what was there.
- **Apps**: the list comes from `apps.json` in `%USERPROFILE%\.deskconnect`. Use "Edit the list on the PC" to open it in Notepad, save it, then press Refresh. The phone only sends the item's ID, so it can open only what is in that list.
- **Power**: turn on "Enable the power buttons" first. Restart and shut down start after 15 seconds and can be cancelled from the phone. Sleep may hibernate on some PCs.
- **Visible tabs**: in Settings, choose which tabs to show. Settings always stays.

## Privacy and security

- Commands, files and clipboard go directly from the phone to the PC over your Wi-Fi. They never pass through the internet or through our server.
- Screenshots are sent only to the phone that asked for them, and are not saved on the PC.
- The website and Supabase are only used to find your PC ("online pairing"). Every 30 seconds the Agent sends the PC's local IP address, port, PC name and a hash of the pairing code. The server also stores a hash of your network's public IP address, so it can show PCs that are on the same Wi-Fi as your phone. Stale entries are cleaned up regularly.
- You can turn online pairing off from the tray icon. The QR code and the local address keep working.
- The pairing code changes after every successful pairing, and after 8 wrong attempts pairing is locked for 1 minute.
- Traffic inside your Wi-Fi uses plain HTTP, which is not encrypted. Use DeskConnect only on networks you trust, never on public Wi-Fi.
- The page with the QR code and the code is only available on the PC itself. Anyone else on the network still needs the pairing code to control the PC.
- You can remove paired phones at any time in **Settings → Phones paired with this PC**.

## Where things are stored

- Settings, paired phones and the Apps list (`apps.json`): `%USERPROFILE%\.deskconnect`
- Files: `%USERPROFILE%\DeskConnect` (Shared, Received, Signatures, Signed)
- Log: `%USERPROFILE%\.deskconnect\agent.log`

## Troubleshooting

- **The phone cannot find the PC**: check that both are on the same Wi-Fi and that the tray icon is there. Use "Fix connection (Firewall)" from the tray icon. In Windows, set the Wi-Fi network profile to **Private** (Settings → Network & internet → Wi-Fi → your network).
- **"The code is wrong"**: a new code appears after every pairing. Use the one currently shown on the PC.
- **The pairing page does not open**: right-click the tray icon and choose "Restart the Agent", then open the log. Another program may be using port 4455.
- **It does not start on a fresh PC**: install the Microsoft Visual C++ Redistributable (x64).
- **The website cannot find the PC but the QR code works**: online pairing may be off or blocked. Use the QR code or open the PC address directly.
- **An app in Apps does not open**: check its path in `apps.json`. A wrong path or a missing program makes it fail.
- **A tab is missing**: it may be hidden. Turn it back on in Settings → Visible tabs.

## Uninstall

Windows Settings → Apps → DeskConnect. Your files in `%USERPROFILE%\DeskConnect` are kept.

## Built with

A Node.js Agent for Windows, a plain HTML/JavaScript app served by the Agent, and Vercel + Supabase for pairing.