# OpenQuiz

**English** | [Deutsch](README.de.md)

**The free knowledge duel: two players, six rounds, 18 questions – and a question catalogue that everyone looks after together.**

Play against friends or random opponents, whenever and wherever it suits you: each player moves when they have time, and
nobody has to sit in front of the screen waiting for the other. The source code is open, and anyone can run their own
server.

You may know this kind of turn-based game from QuizDuel. OpenQuiz is an independent project and is not affiliated with
QuizDuel or its provider, MAG Interactive.

### Play now: [www.openquiz.de](https://www.openquiz.de)

This is the project's public instance. You do not need an account: open the page and start playing. You only link an
email address if you want to keep your progress or continue on a second device.

<a href="https://play.google.com/store/apps/details?id=de.openquiz.app.play">
  <img src="apps/web/static/icon-192.png" width="48" align="middle" alt="">
  <b>Android app on Google Play</b>
</a>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/01-start.png" width="210" alt="Start page with running games"><br><sub>Start page</sub></td>
    <td align="center"><img src="docs/screenshots/en/34-zoom.png" width="210" alt="Zoom question: a small detail of a photo and four answers"><br><sub>Zoom duel</sub></td>
    <td align="center"><img src="docs/screenshots/en/07-sieg.png" width="210" alt="Victory screen with Elo gain"><br><sub>Victory</sub></td>
    <td align="center"><img src="docs/screenshots/en/14-rangliste-woche.png" width="210" alt="Weekly leaderboard"><br><sub>Leaderboard</sub></td>
  </tr>
</table>

> All screenshots are from test instances with made-up players.

## Contents

- [How a game works](#how-a-game-works)
- [Who you play against](#who-you-play-against)
- [Progress, leaderboards and avatar](#progress-leaderboards-and-avatar)
- [The question catalogue: report mistakes, contribute questions](#the-question-catalogue-report-mistakes-contribute-questions)
- [On your phone, with notifications](#on-your-phone-with-notifications)
- [Your own instance, development and operation](#your-own-instance-development-and-operation)

## How a game works

A game has **6 rounds** of **3 questions** each. Every question has **four answers** and a **20 second** limit; if time
runs out, it counts as wrong. Each correct answer is a point, and whoever has more points after the 18 questions wins.

Two categories work differently. In **Ordering** you tap four entries into the right order, and only a completely correct
order counts. In **Estimation** both players set a number on a slider, and whoever is closer gets the point – both do if
they are equally close. That point is settled once the second player has answered.

Games are **asynchronous**: you and your opponent do not need to be online at the same time. Once you have played a round
you do not wait, you carry on with your next game. The clock only starts when you tap “Start turn”.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/02-kategorie.png" width="210" alt="Choosing one of three categories"><br><sub><b>1.</b> Whoever opens a round picks one of three categories.</sub></td>
    <td align="center"><img src="docs/screenshots/en/03-duell-intro.png" width="210" alt="Animated announcement of the chosen category"><br><sub><b>2.</b> The category is announced …</sub></td>
    <td align="center"><img src="docs/screenshots/en/04-zug-starten.png" width="210" alt="Your turn again, start turn"><br><sub><b>3.</b> … or, if your opponent has already chosen, you see the category and start your turn.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/en/05-frage.png" width="210" alt="Question with four answers, the time running out as a line around it"><br><sub><b>4.</b> Three questions per round, 20 seconds each.</sub></td>
    <td align="center"><img src="docs/screenshots/en/06-antwort.png" width="210" alt="Correct answer marked green, the opponent's guess shown as an avatar"><br><sub><b>5.</b> The solution right away – and what your opponent picked.</sub></td>
    <td align="center"><img src="docs/screenshots/en/07-sieg.png" width="210" alt="Victory with Elo change and round overview"><br><sub><b>6.</b> After the sixth round the result is final.</sub></td>
  </tr>
</table>

**Good to know**

- Every round mixes easy, medium and hard questions. How hard a question is follows from how often all players answer it
  correctly, not from an estimate.
- A category is played only once per game. The categories are Geography, History, Science, Nature & Animals, Sports,
  Art & Culture, Music, Film & TV, Literature, Food & Drink, Technology & Computers, Politics & Society, Picture
  Puzzles (flags, country outlines, coats of arms, brand logos, works of art and unlabelled street maps), Zoom, Ordering:
  sort four films, mountains or events, Estimation: how many bones does a human have, what did the first iPhone cost?,
  and Current Affairs: questions about the last few weeks that an AI writes from news sources and that drop out of play
  after six weeks (see [docs/aktuelles.md](docs/aktuelles.md)).
- **Zoom** is a race: you see a small part of a photo, and over 15 seconds it widens until the whole picture shows. A
  correct answer only counts against your opponent's: the faster one gets the point, and less than half a second apart,
  you both do. Until your opponent has answered, the point stays open.
- After each round you can look at the questions again and report wrong or unclear ones
  (see [the question catalogue](#the-question-catalogue-report-mistakes-contribute-questions)).
- After 24 hours without a move there is a reminder and another one 4 hours before time runs out; after 72 hours the game
  counts as given up. If both players have not
  yet played the first round by then, it is cancelled instead: no winner, no rating, no XP for the game. In random games this already happens after 24 hours. You can also give up yourself;
  that always counts as a loss.
- If it has been your turn for 12 hours and you have not been around in that time, you get one notification.
- If your streak of 3 days or more is about to break and it is your turn somewhere, you are warned once in the evening
  (from 7 pm), unless you were already reminded that day. You can turn this off in the user menu.
- If your opponent finishes the game, it appears at the top of your home page under “Your turn”, without giving away
  the outcome, until you have looked at it (seven days at most).
- Guests can play 5 games at once, players with a linked email address 30, admins any number.
- You can play in **English or German**; switch the language with the flag at the top. Questions only appear in games of
  the same language.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/08-rueckblick.png" width="210" alt="Review of a round with the report function"><br><sub>Round review: both players' answers, report questions</sub></td>
    <td align="center"><img src="docs/screenshots/01-start.png" width="210" alt="Start page in German"><br><sub>The interface is also available in German</sub></td>
  </tr>
</table>

### The special categories

Besides questions with four text answers there are categories that play differently. Zoom and Estimation are duels: the point is decided by comparing you with your opponent.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/34-zoom.png" width="210" alt="Zoom question: a small detail of a photo above four answers"><br><sub><b>Zoom:</b> the view widens …</sub></td>
    <td align="center"><img src="docs/screenshots/en/35-zoom-aufloesung.png" width="210" alt="Full photo of a chameleon, both answer times on the correct answer"><br><sub>… and the faster correct answer wins the point.</sub></td>
    <td align="center"><img src="docs/screenshots/en/40-bilderraetsel.png" width="210" alt="The Starry Night with four titles to choose from"><br><sub><b>Picture puzzles:</b> flags, coats of arms, logos, artworks and more</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/en/36-reihenfolge.png" width="210" alt="Four films, two of them already numbered"><br><sub><b>Ordering:</b> tap the entries one after another</sub></td>
    <td align="center"><img src="docs/screenshots/en/37-reihenfolge-aufloesung.png" width="210" alt="Correct order of the films with their release years"><br><sub>The solution shows the values.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/en/38-schaetzen.png" width="210" alt="Estimation question with a slider for the price"><br><sub><b>Estimation:</b> set a value with the slider</sub></td>
    <td align="center"><img src="docs/screenshots/en/39-schaetzen-aufloesung.png" width="210" alt="Correct value, your guess and your opponent's guess"><br><sub>The closer guess wins the point.</sub></td>
  </tr>
</table>

## Who you play against

### Friends, by invite link

“Play a friend” gives you your **personal invite link**. Send it by messenger or email (on a phone, “Share” opens the
share menu directly): anyone who opens it can accept the challenge right away – **without an account**. The link never
expires and can be used any number of times; every new visitor starts a new game against you.

You can **save your opponent as a friend** during a game or after it. Your friends list shows running games and lets you
challenge again with one tap; after any game you can also start a **rematch** directly,
even against a random opponent. A rematch is always a friend game. Whoever is invited to a
rematch can **decline** it as long as they have not answered a question yet: the game is then cancelled and does not count
in any statistics. The inviting player may already play in the meantime. Friend games count towards your Elo rating too.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/09-einladung.png" width="190" alt="Sharing an invite link"><br><sub>Share the link</sub></td>
    <td align="center"><img src="docs/screenshots/en/10-herausforderung.png" width="190" alt="Lena challenges you"><br><sub>Your friend accepts – no account needed</sub></td>
    <td align="center"><img src="docs/screenshots/en/12-warten.png" width="190" alt="Felix's turn"><br><sub>Waiting for your opponent</sub></td>
    <td align="center"><img src="docs/screenshots/en/11-freunde.png" width="190" alt="Friends list and invite link"><br><sub>Friends and your link</sub></td>
  </tr>
</table>

### Clubs: compete with your people

A **club** is a circle with its own leaderboard – family, office, pub team. Starting one takes a secured account; whoever
opens the **club link** is in right away, guests included. Or invite a friend from your friends list (the “⋯” next to
their name): they get a notification, find the invitation on their start page and accept or decline it. **Every game between two members** earns league points (3 for a
win, 1 for a draw), however it was started; only 3 games per opponent count each week. There is a ranking for **this week**
and one for **all time**, and from the club page you challenge any member with one tap – the challenge can be declined like
a rematch. You can be in up to 10 clubs with up to 30 members each. Whoever is in no club sees nothing of it but one
button under “Play a friend”. Clubs do not change Elo, XP or streaks.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/32-club.png" width="190" alt="Club page with the weekly ranking and Play buttons"><br><sub>The club’s ranking</sub></td>
    <td align="center"><img src="docs/screenshots/en/33-clubbeitritt.png" width="190" alt="Joining a club from its link"><br><sub>Join with one tap</sub></td>
  </tr>
</table>

### Random opponents

No friend at hand? OpenQuiz finds you an opponent with the **same language and a similar strength**. You do not have to
wait: leave the page open or come back later, the game starts as soon as someone is found. The search runs for up to
24 hours. Whoever is searching at that moment picks the first category.

Every game changes your **Elo rating**, your playing strength, against friends too. Beating a stronger opponent raises it more than
beating a weaker one.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/13-suche.png" width="210" alt="Searching for a random opponent"><br><sub>Searching for an opponent</sub></td>
    <td align="center"><img src="docs/screenshots/en/01-start.png" width="210" alt="Start page: your turn, waiting for opponent, open invitations, finished"><br><sub>All your games at a glance</sub></td>
  </tr>
</table>

## Progress, leaderboards and avatar

- **XP and levels:** every game earns experience points, wins more than losses. Answering at least one question on
  consecutive days builds a **streak** with bonus XP; every 7 days earn a protection day (at most 2) that covers a missed
  day. Accepted questions and corrections earn XP too. The start page shows the current week, your statistics the longest
  streak; from 7 days a flame on your avatar shows it to others (new colours at 30, 100 and 365 days). Every new level
  brings a medal on screen, and levels unlock parts for your avatar: accessories at 2, 3, 5, 8 and 12, frames at 10, 15 and 20.
- **Leaderboards:** the **weekly leaderboard** (XP, reset every Monday at midnight), the **overall leaderboard** by Elo and
  the **authors' leaderboard** (accepted questions). You appear after 3 games.
- **Statistics:** “Statistics” on the start page opens a page with your games, wins, losses and
  draws, your **overall hit rate** and all categories from best to worst (the best and weakest three highlighted), your
  most and least chosen category, and the opponents you have beaten or lost to most often. Each category also earns a
  **mastery** (bronze, silver, gold at 25, 100 and 300 correct answers, each worth bonus XP). Your record against an opponent is shown with
  the result of a game and in the friends list.
- **Avatar:** choose from more than 30 drawn animals, 10 background colours and accessories such as glasses, a crown or a
  party hat – or roll the dice.
- **Nickname:** guests get a random name, which you can change in the user menu at any time.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/14-rangliste-woche.png" width="190" alt="Weekly leaderboard"><br><sub>This week</sub></td>
    <td align="center"><img src="docs/screenshots/en/15-rangliste-elo.png" width="190" alt="Overall leaderboard by Elo"><br><sub>Overall (Elo)</sub></td>
    <td align="center"><img src="docs/screenshots/en/16-rangliste-autoren.png" width="190" alt="Authors' leaderboard"><br><sub>Authors</sub></td>
    <td align="center"><img src="docs/screenshots/en/17-statistik.png" width="190" alt="Personal statistics with hit rate and categories"><br><sub>Your statistics</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/en/31-statistik-flop.png" width="190" alt="Categories with the weakest three in red"><br><sub>Strengths and weaknesses</sub></td>
    <td align="center"><img src="docs/screenshots/en/26-statistik-wahl.png" width="190" alt="Most and least chosen category"><br><sub>Category choice</sub></td>
    <td align="center"><img src="docs/screenshots/en/27-start-statistik.png" width="190" alt="Streak, level, ranks and clubs on the start page"><br><sub>Start page</sub></td>
    <td align="center"><img src="docs/screenshots/en/30-sieg-pokal.png" width="190" alt="Victory with a trophy in front of the avatar"><br><sub>Victory with trophy</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/en/28-revanche-einladung.png" width="190" alt="Rematch invitation with a decline button"><br><sub>Rematch invitation</sub></td>
    <td align="center"><img src="docs/screenshots/en/29-revanche-abgelehnt.png" width="190" alt="Cancelled game after a declined rematch"><br><sub>Rematch declined</sub></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/en/18-avatar.png" width="190" alt="Avatar editor"><br><sub>Design your avatar</sub></td>
    <td align="center"><img src="docs/screenshots/en/19-menue.png" width="190" alt="User menu"><br><sub>User menu</sub></td>
    <td align="center"><img src="docs/screenshots/en/24-anmelden.png" width="190" alt="Signing in with an email link"><br><sub>Secure your account</sub></td>
    <td></td>
  </tr>
</table>

### Secure your account, if you like

As a guest, your progress is tied to your device. With **“Sign in”**, OpenQuiz emails you a link and a code – there is no
password. The first time you sign in, your guest account is carried over with its games, XP and Elo; on a second device
you sign in the same way.

If you want to stop, you delete your account yourself: user menu → **“Delete account”**. Your profile, email address and
progress disappear immediately. Finished games stay visible to your opponents, showing “Deleted player”.

## The question catalogue: report mistakes, contribute questions

The more than **18,000 questions** in English and German come from public collections (Open Trivia DB among others) and from
players' contributions, and they keep growing. Everyone can help to keep them good:

1. **Report questions.** If a question is wrong, outdated, unclear or offensive, report it after the round, with a comment if you like. Players who
   have seen the question in a game can report it; reports from registered players weigh more than those from guests.
   Enough reports **lock** a question until someone has checked it. So that nobody can bring the game to a halt, each
   account can report at most 10 questions in 24 hours, and the last playable questions of a category are never locked
   automatically.
2. **Submit questions and corrections.** With at least 15 games played, a secured account and 7 days of membership you
   become an **author** and may propose new questions or correct existing ones.
3. **Review and approve.** Authors with at least 20 accepted contributions and an acceptance rate of 80 % become
   **reviewers**; admins can also appoint reviewers without these requirements. Reviewers approve contributions or reject them with a note, and decide on locked questions. All open
   contributions and reported questions can be copied in one go together with a review
   request; only admins see who reported them. Nobody reviews
   their own contribution (four-eyes principle).
4. **Administration.** Admins manage questions, accounts and roles and see analytics: hit rate per question and category,
   so that questions that are too easy or too hard stand out.

A correction does not change a running game at once: a **round in progress stays as it is**; the new version applies to
rounds whose category is chosen afterwards. Approving it also resolves the open reports on the question.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/en/20-beitrag.png" width="190" alt="Submitting a new question"><br><sub>Submit a question</sub></td>
    <td align="center"><img src="docs/screenshots/en/21-review.png" width="190" alt="Review queue"><br><sub>Review: approve or reject</sub></td>
    <td align="center"><img src="docs/screenshots/en/22-admin-fragen.png" width="190" alt="Question administration"><br><sub>Administration: questions</sub></td>
    <td align="center"><img src="docs/screenshots/en/23-admin-statistik.png" width="190" alt="Administration: question statistics"><br><sub>Administration: statistics</sub></td>
  </tr>
</table>

Our own questions are licensed under **CC BY-SA 4.0**, like the Open Trivia DB collection from which many others come.
Questions from third-party sources keep their own licence, and for several files the rights are unclear ([License](#license)).
The images of the picture puzzles come from Wikimedia Commons (flags, coats of arms, logos, works of art; the latter
picked through Wikidata) and from [Natural Earth](https://www.naturalearthdata.com/) (country outlines). They are in the
public domain, except for a few coats of arms under CC BY-SA, which name author and licence below the image. The street
maps are drawn by this project from [© OpenStreetMap](https://www.openstreetmap.org/copyright) data (ODbL). Logos are
trademarks of their owners and coats of arms are state emblems; the licences of this project grant no rights in the
signs themselves ([ADR 0009](docs/adr/0009-wappen-und-markenlogos.md), in German).
The zoom photos come from Wikimedia
Commons under CC BY, CC BY-SA, CC0 or in the public domain; where the licence asks for it, the author and the licence are
shown with the picture, and after your answer also the title and a link to the original.

## On your phone, with notifications

- **In the browser:** the interface is built for phones and can be added to your home screen as a **web app (PWA)**. It
  then notifies you by Web Push when it is your turn, an invitation has been accepted or a game has ended. You switch
  notifications on and off in the user menu. If the Android app is installed on the same device, Chrome leaves the
  notifications to the app, so you do not get them twice.
- **Android app:** available on
  [Google Play](https://play.google.com/store/apps/details?id=de.openquiz.app.play). It is the same interface as an app, in two flavours: `fdroid` without any Google library (the app checks in
  the background about every 15 minutes) and `play` with Firebase notifications. Opening the app clears its
  notifications. The app connects to
  [www.openquiz.de](https://www.openquiz.de) without any setup; you can enter another instance in the settings. Building
  and signing is described in [docs/android.md](docs/android.md).

## Your own instance, development and operation

The rest is for people who run OpenQuiz themselves or work on it. The documents under `docs/`, the glossary and the code
comments are written in German.

### Run your own instance

OpenQuiz runs with Docker on your own server: database, app and daily backup are managed by `docker compose`, and the
starting questions are loaded automatically on first start. The steps are in [docs/deploy.md](docs/deploy.md), figures on
how many players an instance can carry in [docs/performance.md](docs/performance.md).

You can also choose your own instance in the Android app, or set it at build time
(see [docs/android.md](docs/android.md)).

### Layout

```
packages/core    Pure game logic in TypeScript, no I/O: games, Elo, roles, reports, XP
packages/db      PostgreSQL migrations
packages/server  Accounts, games, questions, review, leaderboards, notifications (no web framework)
apps/api         HTTP API (Hono) and delivery of the web interface
apps/web         Interface (SvelteKit, single-page app/PWA)
apps/android     Android shell (Capacitor) with the fdroid and play flavours
data/questions   Starting questions and import format
```

Further reading: [development environment](docs/dev.md), [database schema](docs/datenbank.md), [glossary](GLOSSARY.md), [decisions](docs/adr/),
[operation](docs/deploy.md), [load and performance](docs/performance.md), [Android app and signing](docs/android.md),
[versions and releases](docs/release.md).

### Development

Requires Node.js 24 or newer.

```bash
npm install
npm test          # tests run against PGlite (in-process Postgres), no Docker needed
npm run typecheck
```

To test against a real PostgreSQL (creates a throwaway database in the dev Postgres and drops it afterwards):

```bash
docker compose -f docker-compose.dev.yml up -d
npm run test:pg
```

To run locally (Postgres and Mailpit from `docker-compose.dev.yml`, settings in `.env` in the project folder):

```bash
scripts/dev.sh start   # API on port 3000, web interface on port 5173, both reload on code changes
```

`scripts/dev.sh stop`, `restart`, `status` and `logs` control the servers; their output is in `.logs/`. You can also run
them individually in the foreground with `npm run dev:api` and `npm run dev:web`. Signing in without email, database
access, check commands and working with several worktrees: [docs/dev.md](docs/dev.md).

### License

- Code: [AGPL-3.0-or-later](LICENSE)
- Questions in `data/questions`: our own questions are CC BY-SA 4.0 (compatible with the Open Trivia DB). Questions from third-party sources keep their own license, and for several files the rights are unclear; see [data/questions/README.md](data/questions/README.md) (German)
