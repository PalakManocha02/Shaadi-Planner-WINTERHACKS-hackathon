# Shaadi Planner

**WinterHacks hackathon · version 1**

Shaadi Planner keeps a wedding seating plan valid through last-minute changes.
The planner pastes a family message, such as

> “Chachaji’s family of 6 isn’t coming. Mehra ji ke saath 5 log aur aa rahe hain. And please keep the Sharmas away from the Vermas.”

approves the rules found in it, and gets a new plan that moves the fewest guests.

> **Every guest in this repo is invented.** Please don't upload real guest data.

## How it works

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
backend/tests/         solver and CSV tests from the PRD
data/                  sample wedding and CSV template
scripts/               freeze_sample_plan.py
```

## Run locally

```bash
uv venv .venv && uv pip install --python .venv/bin/python -r backend/requirements-dev.txt
cd backend && ../.venv/bin/python -m pytest
```

## Progress

- [x] F1 Guest list upload
- [x] F2 First seating plan
- [ ] F3 Visual hall map
- [ ] F4 Message to rules (Bedrock agent)
- [ ] F5 Rule approval
- [x] F6 Re-seating with fewest moves (solver)
- [ ] F7 Change summary (screen)
- [x] F8 Clash explanation (solver)
