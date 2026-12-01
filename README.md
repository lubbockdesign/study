# WGU Study Deck

**Live site:** https://lubbockdesign.github.io/study/

A Quizlet-style study site for the key terms of each WGU course: flashcards, learn mode, graded practice tests, a match game and a searchable term list.

## Study modes

- **Flashcards**: flip cards, shuffle, show the definition first, star hard terms, and sort cards into "Know it" or "Still learning". Keys: `Space` flips, `←`/`→` move, `1`/`2` grade, `S` stars.
- **Learn**: multiple choice first, then typed answers. Terms you miss come back until you've mastered them.
- **Test**: an exam-style mix of multiple choice, true/false and written questions, graded at the end with a review of every miss.
- **Match**: pair 6 terms with their definitions against the clock.
- **Terms**: search every term and see how well you know each one.

Stars, mastery and best scores are saved in your browser (localStorage), so they're kept per device.

## Adding a course

1. Create `data/courses/<id>.json`, for example `data/courses/d322.json`:

   ```json
   {
     "code": "D322",
     "title": "Introduction to IT",
     "description": "Optional one-line description",
     "terms": [
       { "term": "Term", "definition": "Definition", "unit": "Optional section name" }
     ]
   }
   ```

2. Add the id to the list in `data/courses.json`.

Written answers accept small typos, and either part of a term written like `Long Name (ABBR)`.

## Running it

- **GitHub Pages**: in the repository's Settings → Pages, deploy from the `main` branch, root folder.
- **Locally**: run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` straight from disk won't work, because browsers block loading the course files that way.
