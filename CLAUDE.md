# Notes for Claude

This repo is a static study site (no build step). When the user pastes or uploads key terms for a WGU course:

- Put them in `data/courses/<id>.json` (a short lowercase id; never rename an existing id, because browser progress is keyed to it) using the schema in README.md (`code`, `title`, `description`, `terms[]` with `term`, `definition`, optional `unit`).
- Register the id in `data/courses.json`. If the course file already exists, merge the new terms in and skip duplicates (compare terms case-insensitively).
- Keep the user's wording for terms and definitions. Only fix obvious typos or formatting.
- Validate the JSON (`python3 -m json.tool`) before committing.
- Once real courses exist, remove the `sample` course from `data/courses.json` and delete `data/courses/sample.json`.
- Practice questions the user pastes (e.g. copied from WGU's ungraded checks) go in the course's `questions` array. Keep the course's marked answer and explanation; strip boilerplate like "Correct:", "Submit", "Reset". If a question was unanswered, pick the best answer, set `"answerSource": "claude"`, and tell the user which ones you answered.
- Tag every term and question with a `unit` (the course module, e.g. "ITIL"). The site shows a module filter on courses with more than one unit. D322 units so far: "IT foundations", "Software", "ITIL".
