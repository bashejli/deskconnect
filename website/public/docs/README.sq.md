# DeskConnect

Kontrollo kompjuterin Windows nga telefoni përmes Wi-Fi-t: touchpad, media, clipboard, skedarë, firma, shkrim me zë dhe më shumë, pa kabllo.

Shqip · [English](README.en.md)

## Çfarë mund të bësh

- **Kontroll**: telefoni bëhet touchpad. Lëviz mausin, klikim majtas, djathtas dhe të dyfishtë, scroll, drag & drop, zoom dhe tastierë virtuale.
- **Media**: play/pause, para/mbrapa, volumi, mute, kërcim ±5s/±10s dhe fullscreen.
- **Clipboard**: kopjo në një pajisje, ngjit në tjetrën, me historik.
- **Skedarë**: dërgo foto, video, dokumente dhe APK mes telefonit dhe PC-së, me shirit progresi.
- **Firma**: vizato firmën me gisht dhe vendose në një PDF.
- **Shpejt**: shkruaj në PC me zë ose tastierë, hap një link në PC dhe merr një screenshot të PC-së që shihet vetëm te telefoni.
- **Apps**: hap programet, folderat, skedarët dhe faqet e tua në PC nga një listë që e kontrollon ti.
- **Energjia**: blloko, vëre në gjumë, rinis ose fik PC-në. Këto butona janë të fikur si parazgjedhje.
- **Info e PC-së**: CPU, RAM, bateria dhe Wi-Fi me një vështrim.
- **Cilësime**: tema e errët/e çelët, ndjeshmëria e touchpad-it, dridhja, tingujt, layout i butonave, cilat skeda shfaqen, shqip/anglisht.

## Fillimi i shpejtë

1. Në PC, shkarko `DeskConnect-Setup.exe` nga [deskconnect.vercel.app](https://deskconnect.vercel.app) dhe instaloje. Pranë orës shfaqet një ikonë e vogël.
2. Në PC hapet një faqe me QR code dhe një kod 6-shifror.
3. Në telefon (i njëjti Wi-Fi) hap faqen dhe skano QR code, ose zgjidh "Fut kodin". Je i lidhur.

Herën tjetër telefoni rilidhet vetë.

## Kërkesat

- Windows 10 ose 11 (64-bit).
- Telefoni dhe PC-ja në të njëjtin Wi-Fi. Me të dhëna celulare nuk punon.
- Një browser modern në telefon (Chrome, Safari, Edge, Firefox). Aplikacioni për Android vjen së shpejti. Në iPhone përdore faqen dhe shtoje në Home Screen.

## Instalimi dhe paralajmërimet e Windows

Installer-i nuk është ende i nënshkruar, prandaj Windows SmartScreen mund të shfaqë "Windows protected your PC". Kliko **More info**, pastaj **Run anyway**.

Për të kontrolluar që shkarkimi është i vërtetë, krahaso SHA-256 të file-it me atë në shënimet e release-it:

```powershell
Get-FileHash .\DeskConnect-Setup.exe -Algorithm SHA256
```

Herën e parë, Windows Firewall mund të pyesë për `node.exe`. Lejo **Private networks**. Nëse telefoni nuk lidhet, kliko me të djathtën ikonën pranë orës dhe zgjidh "Rregullo lidhjen (Firewall)".

## Skedat shtesë

- **Shpejt**: kliko në PC fushën ku do të shkruash, pastaj dikto ose shkruaj në telefon dhe shtyp "Shkruaje në PC". Diktimi varet nga browser-i i telefonit. Nëse nuk punon, përdor butonin e mikrofonit në tastierën e telefonit. Shkrimi e përdor clipboard-in e PC-së për një çast dhe pastaj ia kthen çfarë kishte.
- **Apps**: lista vjen nga `apps.json` te `%USERPROFILE%\.deskconnect`. Me "Ndrysho listën në PC" e hap në Notepad, e ruan dhe shtyp Rifresko. Telefoni dërgon vetëm ID-në e artikullit, ndaj mund të hapë vetëm atë që është në listë.
- **Energjia**: aktivizo së pari "Aktivizo butonat e energjisë". Fikja dhe rinisja nisin pas 15 sekondash dhe mund të anulohen nga telefoni. Gjumi në disa PC mund të kalojë në hibernim.
- **Skedat e dukshme**: te Cilësimet zgjidh cilat skeda shfaqen. Cilësimet mbeten gjithmonë.

## Privatësia dhe siguria

- Komandat, skedarët dhe clipboard-i shkojnë drejtpërdrejt nga telefoni te PC-ja përmes Wi-Fi-t tënd. Nuk kalojnë kurrë nga interneti ose nga serveri ynë.
- Screenshot-et dërgohen vetëm te telefoni që i kërkoi dhe nuk ruhen në PC.
- Faqja dhe Supabase përdoren vetëm për të gjetur PC-në ("çiftimi online"). Çdo 30 sekonda Agent-i dërgon adresën IP lokale të PC-së, portën, emrin e PC-së dhe një hash të kodit të çiftimit. Serveri ruan edhe një hash të IP-së publike të rrjetit tënd, që të shfaqë PC-të që janë në të njëjtin Wi-Fi me telefonin. Të dhënat e vjetra pastrohen rregullisht.
- Çiftimin online mund ta çaktivizosh nga ikona pranë orës. QR code dhe adresa lokale vazhdojnë të punojnë.
- Kodi i çiftimit ndryshon pas çdo çiftimi të suksesshëm, dhe pas 8 provave të gabuara çiftimi bllokohet për 1 minutë.
- Trafiku brenda Wi-Fi-t tënd përdor HTTP të thjeshtë, që nuk është i enkriptuar. Përdore DeskConnect vetëm në rrjete që i beson, kurrë në Wi-Fi publik.
- Faqja me QR code dhe kodin hapet vetëm në vetë PC-në. Kushdo tjetër në rrjet ka përsëri nevojë për kodin e çiftimit për ta kontrolluar PC-në.
- Telefonat e çiftuar mund t'i heqësh në çdo kohë te **Cilësime → Telefonat e çiftuar me këtë PC**.

## Ku ruhen gjërat

- Cilësimet, telefonat e çiftuar dhe lista e Apps (`apps.json`): `%USERPROFILE%\.deskconnect`
- Skedarët: `%USERPROFILE%\DeskConnect` (Shared, Received, Signatures, Signed)
- Log-u: `%USERPROFILE%\.deskconnect\agent.log`

## Zgjidhja e problemeve

- **Telefoni nuk e gjen PC-në**: kontrollo që të dyja janë në të njëjtin Wi-Fi dhe që ikona pranë orës ekziston. Përdor "Rregullo lidhjen (Firewall)" nga ikona. Te Windows vendose rrjetin Wi-Fi si **Private** (Settings → Network & internet → Wi-Fi → rrjeti yt).
- **"Kodi është i gabuar"**: pas çdo çiftimi del një kod i ri. Përdor atë që shfaqet aktualisht në PC.
- **Faqja e çiftimit nuk hapet**: kliko me të djathtën ikonën dhe zgjidh "Rinis Agent-in", pastaj hap log-un. Mund të jetë një program tjetër që përdor portën 4455.
- **Nuk niset në një PC të pastër**: instalo Microsoft Visual C++ Redistributable (x64).
- **Faqja nuk e gjen PC-në por QR code punon**: çiftimi online mund të jetë i çaktivizuar ose i bllokuar. Përdor QR code ose hap direkt adresën e PC-së.
- **Një aplikacion te Apps nuk hapet**: kontrollo rrugën e tij te `apps.json`. Rrugë e gabuar ose program që mungon e bën të dështojë.
- **Mungon një skedë**: mund të jetë e fshehur. Ktheje te Cilësime → Skedat e dukshme.

## Çinstalimi

Windows Settings → Apps → DeskConnect. Skedarët te `%USERPROFILE%\DeskConnect` mbeten.

## Ndërtuar me

Një Agent Node.js për Windows, një aplikacion HTML/JavaScript që shërbehet nga Agent-i, dhe Vercel + Supabase për çiftimin.