# WGU Study Deck

**Live site:** https://lubbockdesign.github.io/study/

A Quizlet-style study site for the key terms of each WGU course: flashcards, learn mode, graded practice tests, a match game and a searchable term list.

## Study modes

- **Flashcards**: flip cards, shuffle, show the definition first, star hard terms, and sort cards into "Know it" or "Still learning". Keys: `Space` flips, `←`/`→` move, `1`/`2` grade, `S` stars.
- **Learn**: multiple choice first, then typed answers. Terms you miss come back until you've mastered them.
- **Test**: an exam-style mix of multiple choice, true/false and written questions, graded at the end with a review of every miss.
- **Questions**: practice exam-style questions for courses that have them, with explanations after each answer and a retry of the ones you missed. They can also be mixed into Test.
- **Match**: pair 6 terms with their definitions against the clock.
- **Module filter**: courses whose terms are tagged with a `unit` show a filter for studying one module at a time; your choice is remembered.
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
     ],
     "questions": [
       {
         "question": "Optional practice question?",
         "choices": ["A", "B", "C", "D"],
         "answer": "B",
         "explanation": "Optional explanation shown after answering"
       }
     ]
   }
   ```

   `answer` must exactly match one of the `choices`. Add `"answerSource": "claude"` when the answer wasn't confirmed by the course, and the site will flag it.

2. Add the id to the list in `data/courses.json`.

Written answers accept small typos, and either part of a term written like `Long Name (ABBR)`.

## Running it

- **GitHub Pages**: in the repository's Settings → Pages, deploy from the `main` branch, root folder.
- **Locally**: run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` straight from disk won't work, because browsers block loading the course files that way.

## Projects

### Autojor Onboarding CRM (`autojor-crm/`)

A client-side demo of an employee-onboarding CRM for the fictional Autojor IT Company, linked from the home page. Open `autojor-crm/` (live: https://lubbockdesign.github.io/study/autojor-crm/).

- **Passwordless login**: whitelisted company email, then a simulated 6-digit 2FA code shown on screen and as a toast. Default new hire is `james.paquette@Autojoritcompany.com`; `alex.miller@Autojoritcompany.com` signs in as the Supervisor.
- **New Hire view**: "Training Mode Active" banner, six sequential modules with a video placeholder player (play, 1×/3×/8× demo speed, +25%, skip), watch-progress bars, checklists and acknowledgment checkpoints.
- **Supervisor view**: roster with progress and amber incomplete steps, whitelist a new hire, toggle Training-Only vs Full System Access, inspect incomplete steps, send reminders.
- **Integrations & Notifications**: trigger switches per channel (Zoho Mail / Resend email, web push, Slack), a live `#team-onboarding` Slack preview and the request payloads. Everything is simulated; no network calls or API keys.
- The top-bar role switcher flips between New Hire and Supervisor. State is kept in `localStorage` (key `autojor-crm-v1`); **Reset demo** restores the starting data.

Files: `index.html`, `styles.css`, `data.js` (modules, directory, triggers), `app.js` (state and views).
