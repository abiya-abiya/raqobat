# Market Pulse: project rules

## User privacy (highest priority)

The user's privacy comes first. Share only the minimum information the task needs, and send nothing anywhere without asking.

- **The project must not contain the user's personal data.** This applies to code, comments, README, docs, slides, pitch materials, commit messages, PR/issue text, test data, sample files, logs and config files. Personal data includes:
  - first and last name, nicknames, logins, GitHub or other accounts;
  - email, phone, address, workplace, company name, other projects and clients;
  - local machine paths (for example `C:\Users\...`), computer name, hardware details;
  - tokens, API keys, passwords, session details.
- **No author or personal attribution.** Never add an AI co-author line to commits. Do not set or change `git config user.name/email` without asking. If an author must appear in a document, use the team name only (for example "Ziyrak AI team").
- **Do not move information outward.** Do not copy facts about the user from global memory, other projects or `~/.claude` files into this project.
- **External services:** never send the user's personal data in web searches, API requests, headers, URLs or forms. Before sending a project file or document to an external service (an AI API, an artifact, a publish), ask the user first.
- **Ask before going public.** Ask first before creating a GitHub repo, making a repo public, pushing to a remote, publishing an artifact or sending anything to a hackathon form.
- **Secrets:** API keys only in a `.env` file. Add `.env` to `.gitignore`. Never write a key into chat, code or docs; keep only placeholders in `.env.example`.
- **Demo data:** do not use real people's (citizens', sellers') personal data. Use public documents or data marked as synthetic.
- **Check before every commit or delivery:** scan the files for the personal data listed above. If anything is found, remove it and tell the user.

## Language

- Uzbek deliverables (docs, slides, UI) use the 2026 alphabet (Ö Ğ Ş Ç, ʼ). Chat stays in the user's own spelling.
- Code comments and commits are in English.
