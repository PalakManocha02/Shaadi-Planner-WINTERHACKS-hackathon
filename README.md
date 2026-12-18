# Shaadi Planner

**WinterHacks hackathon · version 1**

Shaadi Planner helps wedding planners handle last-minute changes while moving
as few guests as possible. The goal is to turn a family message like this one
into seating rules for the planner to review.

> “Chachaji’s family of 6 isn’t coming. Mehra ji ke saath 5 log aur aa rahe hain. And please keep the Sharmas away from the Vermas.”

Once the planner approves the rules, the solver updates the seating or explains
why the changes won't fit.

**Available locally today** — Open the 140-guest sample or upload a CSV, explore
the hall and find guests by name or nickname. The API can already apply structured
rules and explain clashes. Message interpretation, the approval screen and the
change summary are still in progress.

> **Every guest in this repo is invented.** Please don't upload real guest data.

## Planned architecture

The model interprets, the planner approves and the solver decides.

| Part | Service | Job |
|---|---|---|
| Web app | React on Amplify | Start, Hall and Review screens, with the hall map |
| API | API Gateway and Lambda | Checks input and saves results |
| Message agent | Strands Agents with a Bedrock model | Drafts rules and questions; never picks a table |
| Solver | OR-Tools CP-SAT in a Lambda container image | Builds plans and finds clashes |
| Storage | DynamoDB | Guests, rules and every plan version |

### Seating rules

**Never broken:** one seat per guest, at most 10 per table; mobility needs at a
step-free table; every rule the planner approved.

**Preferences, strongest first:** move the fewest existing guests → keep each
family at one table → place elders well → place infants well → place children
well → seat guests who share a tag together. Each level strictly outranks the
ones below it.

When no plan fits, the old plan stays and the app says why: first a seat count
(“3 seats short”), otherwise a rule whose removal makes a plan possible.

## Repo layout

```
backend/shaadi/        solver and rules core (no AWS dependency)
  models.py            Guest, Table, Rule
  hall.py              the preset hall: 15 round tables of 10
  guests_csv.py        F1 guest list upload and checks
  sample.py            the 140-guest sample wedding
  solver.py            F2 / F6 / F8 CP-SAT model and clash explanation
  rules.py             rules as plain sentences; cancel and add
  wedding.py           plan versions, moves and reasons
  api.py               framework-free API handlers
backend/server.py      standalone local API with in-memory storage
backend/dev.py         local API and web app launcher
backend/tests/         solver, CSV and API tests from the PRD
web/                   React app: Start and Hall screens, hall map (design kit tokens)
data/                  sample wedding and CSV template
scripts/               freeze_sample_plan.py
```

## Run locally

Use [uv](https://docs.astral.sh/uv/) and Node.js 22.12+ with npm. No AWS account
or API keys are needed. Run these commands from the repository root.

```sh
uv venv --python 3.12 .venv
uv pip install -r backend/requirements-dev.txt
npm ci --prefix web
```

Start both services with one command. For subsequent runs, only this step is needed.

**Windows PowerShell**

```powershell
.\.venv\Scripts\python.exe backend\dev.py
```

**macOS or Linux**

```sh
.venv/bin/python backend/dev.py
```

Open the URL Vite prints, usually [http://localhost:5173](http://localhost:5173).
Choose **Open the sample wedding** and search for **Nani** to see her table.
The launcher picks a free local API port and proxies `/api` to it. Press Ctrl+C
to stop both services. Weddings are held in memory and disappear on API restart.

To run the services separately, use the virtual environment's Python to run
`backend/server.py` and run `npm run dev --prefix web` in a second terminal.
Both default to API port 8000. To change it, set `PORT` for the API and
`SHAADI_API_PORT` for Vite to the same number.

### Checks

From the repo root with the virtual environment activated, run

```sh
python -m pytest backend
npm run lint --prefix web
npm run build --prefix web
```

## Progress

- [x] F1 Guest list upload
- [x] F2 First seating plan
- [x] F3 Visual hall map
- [ ] F4 Message to rules (Bedrock agent)
- [ ] F5 Rule approval
- [x] F6 Re-seating with fewest moves (solver)
- [ ] F7 Change summary (screen)
- [x] F8 Clash explanation (solver)
