[![Kaion: songs by Keogo, and a player of his own](docs/images/banner.webp)](https://kaion-mauve.vercel.app)

# Kaion
### A home for my songs, and the music player I wanted

**Listen: [kaion-mauve.vercel.app](https://kaion-mauve.vercel.app)**

Kaion is two things in one place. For visitors, it is where I show the songs I make and the songs I love. For me, it is a private music player, without ads, that follows me from PC to phone and still works without internet.

Each song has its own flower, a red spider lily (*Lycoris radiata*). Its stamens are drawn from the volume of the song, one per moment. When the music plays, the flower vibrates with the real sound. Its colour comes from the cover of the song, or from a choice of mine.

A visitor finds it at night, on the bank of a river. The whole width of the bank is the whole song: each stem is an instant, and the flower is reflected in the water.

![The visitor's home page while a song plays: a giant title, the flower, and the riverbank (demo data)](docs/images/visitor.webp)

---

## At a glance

| | |
|---|---|
| **Status** | Online. Five arcs since the rebuild of December 2026. |
| **Languages** | English first, French one click away. |
| **Who can edit** | One person. The server checks every change. |
| **Budget** | 0 €. Free Vercel plan, no other account needed. |
| **Stack** | React 19, Vite, Vercel Functions, Vercel Blob. No UI library, no router, no database. |
| **Runs on** | Any recent browser. Installs as an app on Android and PC. |
| **Method** | Small testable steps, one commit per arc: `Arc X.Y`. |

---

## For visitors

- **Two rooms.** *My songs*, and *Songs I love*, by other artists, sorted by genre.
- **Lyrics that follow the voice.** The line being sung lights up, and a click on a line jumps to it.
- **Translation and romaji.** One button translates the lyrics. For Japanese songs, another adds the reading in Latin letters.
- **The riverbank is the progress bar.** Its stems take the colours of the song as it goes on. Touch one, on the bank or on the flower, to go to that moment.
- **Videos bloom too.** Songs by others play in YouTube's official player. The heart of the flower opens into a screen, and stems and petals move all around it, never over it.
- **The player never leaves.** Once the big scene is out of view, a slim strip of the same bank stays at the bottom of the page.
- **Night by default, day in one click**, a queue, a sleep timer, and a link to share each song.

![Lyrics in Japanese with romaji, while the song plays (demo data)](docs/images/lyrics.webp)

| Songs I love (demo data) | Its garden (demo data) |
|---|---|
| ![A YouTube song: the video sits in the middle of its flower](docs/images/loved.webp) | ![Below, the songs sorted by genre, with the player strip](docs/images/garden.webp) |

![Kaion on a phone: home, garden, lyrics (demo data)](docs/images/phone.webp)

---

## For the owner

Behind a password, Kaion becomes a full player. A song is **private until it is published**.

![The private library: a red or golden eye marks the songs visible on the site (demo data)](docs/images/library.webp)

- **Add music** from files or folders (MP3, M4A, AAC, FLAC, OGG, WAV), direct audio links, free recordings from the Internet Archive, or YouTube videos and playlists.
- **Publish** with the eye on each row: whose song is it, which genre, done.
- **Choose the colour** of a flower, or let the cover decide.
- **Give a YouTube song its real movement**: Kaion listens to the video once on a computer, or reads a file you pick, and keeps only 12 levels, 20 times per second.
- **Place the lyrics** on the voice by pressing Space at the start of each line.
- **Find everything everywhere.** The library syncs between devices. Songs kept on a device play without internet.

| Publishing (demo data) | Placing the lyrics (demo data) |
|---|---|
| ![Two big choices, then the genre](docs/images/publish.webp) | ![Each press of Space gives a line its time](docs/images/sync-lyrics.webp) |

<sub>All screenshots use invented songs and artists: my private library stays private.</sub>

---

## Whose music is it?

Showing songs by other artists needs a clear rule, and the server enforces it:

- **My songs**: visitors hear my file and read my lyrics.
- **Songs I love**: visitors hear them through YouTube's official player. My file and its lyrics are never sent to them.
- **Exception**: public domain, free licence, or permission given. A box to tick when publishing.

Kaion does not download from YouTube.

---

## Architecture

```mermaid
flowchart LR
    V["Visitor"] -->|public songs only| API
    O["Owner’s PC and phone"] <-->|password, then session cookie| API
    O <--> L[("On the device<br/>IndexedDB")]
    API["Vercel Functions"] <--> C[("catalogue.json<br/>private")]
    API -->|short-lived links| B[("Vercel Blob<br/>audio, covers, motion")]
    O -->|direct upload| B
    V -->|temporary link| B
    V -.->|songs I love| Y["YouTube<br/>official player"]
    API -.-> T["MyMemory<br/>translation"]
    API -.-> K["kuromoji<br/>Japanese dictionary"]
```

### The flower

When a song is added, the browser cuts its sound into **12 frequency bands, 20 times per second**, and stores the result in a small file. During playback, the flower reads that file at the exact time of the audio. The sound itself never passes through the drawing, so a slow animation cannot make the music crackle, and visitors see the same movement. For YouTube videos, whose sound cannot be read, the shape of the flower is invented from the song's identifier.

### Sync

The owner's library lives on the device first, then goes online.

1. The list of songs leaves first, so the other devices know at once what is coming.
2. Then the files, one song after another. Each arrival is written down immediately: an interrupted upload resumes where it stopped.
3. A file that fails is marked on its row and does not hold back the others.
4. If two devices changed the same song, the latest change wins. A missing file never erases an existing one.

The whole catalogue is one JSON file. Each write states which version it replaces; if another device wrote in between, the server reads again and retries.

### Security

- One password, stored only in Vercel. Sessions last 180 days in a signed cookie that scripts cannot read. Changing the password signs every device out.
- Hiding a button protects nothing: **every write is checked on the server**, and so is every private file.
- Audio links expire after 6 hours. A song taken off the site stops being served within about 20 seconds.
- The import function refuses addresses inside private networks.

---

## Quick start

**Requirements:** Node 22 or 24, and a free Vercel account.

```bash
npm install
npm run dev      # the interface only
npm test         # 18 tests
npm run lint
```

`npm run dev` does not start the server functions. Use `vercel dev` to try them locally.

**Connecting the online storage:**

1. In Vercel, project page, **Storage**: create a **Blob** store with **Private** access, linked to the project.
2. **Environment Variables**: add `KAION_PASSWORD`, at least 12 characters, used nowhere else.
3. **Deployments**: redeploy the latest version, then sign in through the "Owner" link.

> Never give a secret a name that starts with `VITE_`: Vite copies those values into the code sent to every visitor.

---

## Repository structure

```
kaion/
├── api/                 # server functions: session, catalogue, media, upload, storage,
│                        #   importer, translate, romaji
├── server/              # shared by the functions: owner, catalogue, links, Japanese
├── src/
│   ├── app/             # shell, routes, styles
│   ├── features/
│   │   ├── public/      # visitor's rooms, song page, small flowers
│   │   ├── owner/       # sign-in, settings
│   │   ├── library/     # songs, playlists, publishing
│   │   ├── lyrics/      # following, placing, translation, romaji
│   │   ├── import/      # files, links, Internet Archive, YouTube, sound analysis
│   │   ├── player/      # playback engine, flower, riverbank, vibration
│   │   └── sync/        # agreement between the device and the catalogue
│   └── shared/          # languages, icons, dialogs, local database
├── public/              # app icons, fonts, offline support (sw.js)
├── tests/               # 16 tests of the rules that must never break
└── docs/
    ├── rapport.md       # full project report (French)
    └── images/          # images of this README
```

---

## Known limits

- **Free storage:** 1 GB, 10 GB of listening and 2,000 uploads per month. Beyond that, Vercel closes the storage for 30 days, so Kaion stops accepting audio at 950 MB. That is about 190 songs of 5 MB.
- **Sending needs an open page.** A song leaves the device only while Kaion is open. A banner says what is still waiting.
- **YouTube** needs internet, keeps its video visible and may show ads. Some videos refuse to play outside YouTube.
- **Automatic romaji** misreads invented names, and automatic translation misses nuances. Both can be corrected by hand.
- **Free translation** (MyMemory) has a daily limit. A song already translated no longer uses it.

---

## Roadmap

- Install and test on an Android phone, day after day.
- Correct the romaji and translations of the published songs by hand.
- Place the lyrics of each song on the voice.
- Fill the two rooms.

The full story, with the problems met and how they were solved, is in the [project report](docs/rapport.md) (in French).

---

## Author

**Keogo**: songs, direction and choices. [Portfolio](https://keogo811.github.io/portfolio/)

The December 2026 rebuild was developed with Claude, an AI assistant by Anthropic.

Fonts: IM Fell and Gelasio, SIL Open Font License (`public/polices`). Japanese dictionary: [kuromoji.js](https://github.com/takuyaa/kuromoji.js). The code is public; the songs, lyrics and covers remain their authors' property.
