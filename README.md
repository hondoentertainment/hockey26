# Hockey26

A Stanley Cup playoff pool. Everyone picks a winner for all 15 series, and the site ranks them as
the NHL's results come in. There are no accounts and no database: each season is one JSON file in
this repository.

- **Results**: the official bracket and the standings. Choose a name to see that person's bracket.
- **Win %**: each person's chance of finishing first, from every way the remaining series can end.
  Choose a name to see who that person should cheer for and how much each series matters to them.
  Go back to any round to see how the race looked then. `#win/<number>` links straight to a person.
- **Make picks**: fill in a bracket and copy it as a link. Open until the first game is recorded.
- **What if**: try other results or scores. Changes stay in your browser.

Correct series are worth 1, 2, 4 and 8 points by round, 32 in all.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev
```

`npm run lint`, `npm test` and `npm run build` are the checks that run on every pull request.

## Each spring

1. **The bracket appears by itself.** From April to June, `.github/workflows/update-stats.yml`
   asks the NHL for this year's bracket every 20 minutes. Once all eight first-round series are set
   it commits `src/config/seasons/<year>.json`, and **Make picks** opens.
2. **Collect entries.** People send you the link that **Make picks** gives them. Put the links in a
   text file, one per line, then commit the result:

   ```bash
   npm run entries:add -- entries.txt
   ```

   A second link with the same name replaces the first. Add the links before the first game, because
   the script does not check when a link was made.
3. **Watch.** The same workflow records series scores and winners until the Cup is won.

Older seasons stay on the site, in the season menu.

### Other ways to update a season

```bash
npm run stats:update              # this year's results, now
npm run stats:update -- 2027      # a given year
npm run pool:from-excel -- 2027 picks.xlsx
```

The workbook must be laid out like `Hockey Tracking.xlsx`. The import stops if a pick is not a team
in the bracket. That workbook still has one such typo, Owen Evans's 1F pick (`MIL` for `MTL`), which
is already corrected in `2026.json`.

## Where things are

| Path | What it does |
| --- | --- |
| `src/config/seasons/` | One file per season: matchups, results, series scores and entries |
| `src/config/bracket.ts` | The 15 series, which feeds which, and the points |
| `src/lib/updateSeason.ts` | Turns the NHL's bracket into a season file |
| `src/lib/entryCode.ts` | Packs a bracket into a link and reads it back |
| `src/lib/winProjection.ts` | Works out each person's chance to win |
| `api/nhl-bracket.mjs` | Passes the NHL's bracket to the browser for the **What if** page |

The site deploys to Vercel from `main`.
