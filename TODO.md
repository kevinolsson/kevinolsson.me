# TODO

## Projects to bring back

Their own pages are off until the writing is done. Draft Dota is hidden (no grid card; to bring
it back, remove `hidden: true` in `src/data/site.ts`, `featured`).

- [ ] **CLVR Benefits**: its card is back in the grid but links out to clvrbenefits.com for now.
  Write the rest of its page (the years, the context, two or three key decisions, and the
  result); the summary, facts and "What I did" bullets are already in `clvrStory` in
  `src/data/site.ts`. To give it its page: drop its `external` and `externalLabel` and set
  `story: clvrStory`.
- [ ] **Draft Dota**: write its page (summary, facts, story) and a one-line grid caption, and add
  a thumbnail. Run the Draft Dota setup prompt to collect screenshots and notes first.
