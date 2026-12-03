# Project Documentation Guidelines

- **Project-Specific Documentation**: When creating persistent project documentation (such as architecture specs, API designs, database schemas, troubleshooting reports, or development notes), write the files directly under `.ai-docs/` inside the project root instead of storing them only in temporary conversation directories.
- **Antigravity Interactive Artifacts**: For Antigravity system artifacts that rely on UI interactivity (such as `/plan` `implementation_plan.md` with approval buttons or `walkthrough.md`), continue writing them to the standard Antigravity artifact directory so the native UI works properly; the global `Stop` hook automatically syncs copies into `.ai-docs/<date>_<conversation-id>/`.
- **Keep Git Clean**: `.ai-docs/` is listed in `.gitignore` for local AI-generated working documents. If a document should be versioned and shared with the team, place it under `docs/` instead.
