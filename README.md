# Shaadi Planner

**WinterHacks hackathon · version 1**

Shaadi Planner helps wedding planners handle last-minute changes while moving
as few guests as possible. The goal is to turn a family message like this one
into seating rules for the planner to review.

> “Chachaji’s family of 6 isn’t coming. Mehra ji ke saath 5 log aur aa rahe hain. And please keep the Sharmas away from the Vermas.”

Once the planner approves the rules, the solver updates the seating or explains
why the changes won't fit.

The app opens the invented wedding of **Aanya & Vihaan**: 400 invented guests at
40 tables, including out-of-town families from Chennai and Lucknow. No real
wedding is implied. The graph, guest list, hall and
**Plot twists** share the same guest profiles and seating plan. Amazon Nova on AWS
Bedrock turns English and Hinglish messages into editable suggestions, with an
offline phrasebook as the fallback.

**Live on AWS:** [main.d1zz54rx9mnj6.amplifyapp.com](https://main.d1zz54rx9mnj6.amplifyapp.com).
The web app is hosted on Amplify. The API runs on API Gateway and Lambda, with
the OR-Tools solver in a container image. Weddings are stored in DynamoDB, and
messages are read by Amazon Nova on Bedrock, all in ap-south-1 (Mumbai). The
first request after the app has been idle takes about 10 seconds while Lambda
starts up.

> **Every guest in this repo is invented.** Please don't upload real guest data.

## Read the seating map

Open **Seating map** to explore 40 round tables of ten in five rows of eight.
The stage is at the front, with the **dance floor** directly in front of it,
next to tables 3 to 6. The entrance and the step-free tables are on the left,
and food is on the right. Seats show who sits there by shade and by an inner
mark (elder, adult, child, infant or free), never by colour alone.

- Elders and infants are seated away from the dance floor and its speakers.
  The solver treats those tables as a poor fit for them, and the sample plan
  keeps them elsewhere.
- Search by name or table number with Ctrl+K or Cmd+K. Choose a table to see
  its guests; the arrows in the panel step through the tables.
- To exchange two seats, use the swap arrows beside a guest, pick another
  table and choose the second guest with the same arrows. Review the two
  destinations and confirm. Only those two people move. A swap must keep
  every approved rule and every step-free requirement. **Undo swap**
  restores the original positions until the next edit.
- **Print** includes the hall map and a table-by-table guest directory.
  The printout includes names. Keep it with the planning team and send each
  guest their own seat pass. The sample fills the room, so an extra arrival
  requires a cancellation in the same rehearsal or an earlier one.

## Try a last-minute change

1. Open **Plot twists → Baraat remix → Preview changes**. Six guests cancel,
   five arrive and two families need separate tables. The preview seats 399
   guests and moves five. The live plan stays put.
2. Pick a name to trace their move. Use the lock beside a moving guest to
   keep their current table for this change. Compare **Take A** and **Take B**,
   then choose **Apply this plan** to save the exact seating on screen.
3. Open a ticket beside a guest to download their seat pass. **Last change →
   Undo change** restores the previous guest list, rules and tables until
   another change or profile save supersedes it.

Try **The last auto** to see what happens one seat over capacity. Or use
**Custom twist** to add requests, protect a whole table or release a rule.
Seat holds apply to a single change. Approved together, apart and location
rules remain active until released under **House rules**.

In **From the family chat**, paste a message in English, Hinglish or a mix,
such as “Riya wants to sit with her college friends” or “Bacchon wali family
ko khane ke paas bitha do”. Each request becomes its own rule beside the words
it came from:

- A name that fits more than one guest or family produces a question, such
  as “Which Riya: Riya Sharma or Riya Kapoor?”. Nothing is picked until you
  answer. A stated count that doesn't match the list (“family of 5” when the
  family has 6) asks which is right.
- Requests that aren't seating changes, like booking a cab or choosing a
  specific table, are listed as **Not handled**.
- A message with no seating change says “I didn't find a seating change
  here” and offers two example messages.
- Groups such as “her college friends” use the guests' tags.

Messages are read by **Amazon Nova Lite on AWS Bedrock**, through Strands
Agents. The model only splits the message into requests and copies names as
written. Code then matches those names against the guest list, so the model
never picks a guest or a table. A name or a zone the message doesn't contain
is dropped, and you approve every rule before anyone moves. Output that doesn't
fit the rules format is retried once, then shown as “I couldn't read this
message”. If Bedrock is unavailable, the offline phrasebook answers instead
and the screen says so.

### Bedrock setup

The account needs Bedrock in `ap-south-1` (Mumbai). Amazon Nova needs no
Marketplace agreement, so it works on the AWS Free plan.

```sh
aws login                                  # region ap-south-1
uv pip install --python .venv/bin/python -r backend/requirements-dev.txt
```

| Setting | Default | |
|---|---|---|
| `SHAADI_MODEL_ID` | `apac.amazon.nova-lite-v1:0` | any Bedrock model or inference profile |
| `AWS_REGION` | `ap-south-1` | |
| `SHAADI_READER` | `bedrock` | `phrasebook` runs fully offline |

No AWS keys live in the browser or the repo: the API calls Bedrock with your
local login, or with its IAM role once deployed.

The local API keeps up to 64 previews for 30 minutes. A competing edit
invalidates older previews. Reload the wedding to start from the latest plan.

## Explore a wedding

- **Graph view** opens in 3D. Drag to rotate, Shift-drag to pan and scroll or
  pinch to zoom. Choose 2D to pan without rotating. The graph also accepts
  arrow keys, plus, minus and Home. Use the sliders to hide labels or photos.
- **Small world** traces the shortest path between two visible guests using
  personal links, families and shared tags. Broad groups and common logistics
  tags such as VIP are excluded. Enable tablemates to include shared tables.
  Each hop shows its basis. Tags alone do not establish a friendship.
  Try seating the endpoints together or apart directly from the graph.
- **Guest list** sorts by name, group, family, age or table. Use Ctrl+K or
  Cmd+K in any view to find a guest by name, nickname, family, group or tag.
  Searching for **Nani** opens Kamla Sharma's profile.
- **Seating map** starts in 3D on wide screens and 2D on phones, and keeps
  your choice for the session. Drag to rotate and tilt the 3D hall. Three.js
  and the graph load on demand. The 2D map uses SVG.
- **Photo relay** on the map pairs occupied tables for group-photo prompts.
  Each table hands off to the next. Progress stays in this browser while the
  same tables are occupied. Use your own camera. The app stores no photos.
- **Seat pass** on a profile creates a 1080 × 1400 PNG in three colorways.
  The guest gets a table number, directions and a hall map. Notes, other
  guests, seating rules and the editable wedding link stay off the pass.
  Reissue passes to guests who move after a seating change.
- **Add guest** or open a profile and choose **Edit guest**. Type a group
  name, add tags with Enter and search **Linked guests** to connect two people.
  Links work in both directions. Notes and links leave seating unchanged.
  Changes to family, age, tags or access needs go through the seating solver.
- **Import guests** opens a CSV as a separate wedding. Only `name` and `family`
  are required. Other columns are `known_as`, `side`, `age_group`,
  `mobility_need`, `tags` (separate tags with `;`), `group` and `notes`.
  Use your browser's Back button to return to the previous wedding.

The graph draws a subset of shared group, family and tag connections to limit
clutter. Gold lines show explicit links. The connection count includes the
lines to the couple. A social link does not impose a seating rule.

The graph and 3D hall use Three.js camera and matrix math with Canvas 2D.
Both redraw on interaction, resize or data changes. The graph caches its
layout and node artwork. [Sample portraits](docs/sample-portraits.md) stay
local and only appear on the fictional wedding.

## Architecture

The model interprets, the planner approves and the solver decides.

| Part | Service | Job |
|---|---|---|
| Web app | React on Amplify | Start, Hall and Review screens, with the hall map |
| API | API Gateway and Lambda | Checks input and saves results |
| Message agent | Strands Agents with a Bedrock model | Drafts rules and questions; never picks a table |
| Solver | OR-Tools CP-SAT in a Lambda container image | Builds plans and finds clashes |
| Storage | DynamoDB | Guests, rules and plan versions; weddings deleted 7 days after creation |

### Seating rules

**Never broken:** one seat per guest, at most 10 per table; mobility needs at a
step-free table; every rule the planner approved.

The individual seating model minimizes moves, then family splits, then
placement penalties for elders, infants and children, then separation of
people who share a tag. A higher priority outweighs all lower priorities.

Above 150 guests, a first CSV import uses best-fit family packing with
reserved step-free seats. During changes, CP-SAT places guests with hard
constraints and accounts for each unrestricted guest who must move to
make room. The app reports a minimum move count only when the solver has
proved it. A second pass refines lower-priority preferences on up to 12
affected tables. These preferences have no global optimality guarantee
for large weddings.

When no plan fits, the old plan stays and the app says why: first a seat count
(“3 seats short”), otherwise a rule whose removal makes a plan possible.

## Repo layout

```
backend/shaadi/        solver and rules core (no AWS dependency)
  models.py            Guest, Table, Rule
  hall.py              five rows of eight tables of ten, with the dance floor
  guests_csv.py        F1 guest list upload and checks
  sample.py            the 400-guest sample wedding
  solver.py            F2 / F6 / F8 CP-SAT model and clash explanation
  rules.py             rules as plain sentences; cancel and add
  wedding.py           plan versions, moves and reasons
  api.py               framework-free API handlers
  messages.py          local English and Hinglish phrase matching
  agent.py             Strands + Amazon Nova message agent on Bedrock
  dynamo_store.py      DynamoDB storage for Lambda (7-day expiry)
backend/lambda_handler.py  AWS Lambda entry point (API Gateway HTTP API)
backend/Dockerfile     Lambda container image (built in AWS by CodeBuild)
backend/server.py      standalone local API with in-memory storage
backend/dev.py         local API and web app launcher
backend/tests/         solver, CSV and API tests from the PRD
deploy/                CloudFormation stacks and deploy.sh for AWS
web/                   React workspace, Three.js graph, guest list and seating maps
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
The launcher picks a free local API port and proxies `/api` to it. Press Ctrl+C
to stop both services. Anyone with a working wedding link can view and edit
the guest list. Weddings are held in memory and disappear on API restart.
The wedding name and date are display preferences saved in the current browser.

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

With the app running and Chrome installed, run the optional browser checks
in another terminal. These use invented weddings and include a 400-guest
import and rejection of guest 401. Frame rates depend on the machine and browser. The check also counts
whether the canvas keeps repainting after the drag ends.

Score the message reader against the PRD's 40 test messages (30 across the
five rule types, 10 mixed, unclear or unsupported; 22 in Hinglish). The pass
mark is 36 exactly right with no unclear name guessed. The cases live in
`backend/tests/data/messages_40.json`, and `pytest` enforces the pass mark.

```sh
cd backend && python -m shaadi.message_eval            # offline phrasebook: 40/40
SHAADI_LIVE_BEDROCK=1 python -m pytest tests/test_agent.py   # Amazon Nova Lite: 39/40
```

```sh
uv run --with playwright python scripts/check_workspace.py --url http://localhost:5173/
uv run --with playwright python scripts/check_twists.py --url http://localhost:5173/
```

To check the deployed site, point both checks at it. `check_twists.py` also needs `--api <ApiUrl>/api`,
because the deployed API is on a different host from the site.

## Deploy to AWS

`deploy/deploy.sh` deploys everything to ap-south-1. It needs the AWS CLI v2
signed in (`aws login`), Node.js, `zip` and `curl`. It does not need Docker:
CodeBuild builds the API image inside AWS.

```sh
./deploy/deploy.sh                 # full deploy, about 8 minutes
SKIP_IMAGE=1 ./deploy/deploy.sh    # web app or stack changes only
```

| Step | What it does |
|---|---|
| `deploy/bootstrap.yaml` | ECR repository, S3 bucket for build sources (7-day expiry), CodeBuild ARM project, Amplify app |
| Image | Zips `backend/`, uploads it to S3, and CodeBuild builds and pushes the arm64 Lambda image |
| `deploy/app.yaml` | DynamoDB table with TTL, Lambda (2 GB, 29 s), API Gateway HTTP API (10 req/s, burst 20; CORS for the site only) |
| Web app | `vite build` with `VITE_API_BASE=<ApiUrl>/api`, then an Amplify manual deployment |

The Lambda role can only read and write its own table, write its own logs, and
call Nova Lite. No AWS keys are in the browser or in this repo. A $5 monthly AWS
budget alert is set on the account.

## Progress

- [x] F1 Guest list upload
- [x] F2 First seating plan
- [x] F3 Visual hall map
- [x] F4 Message to rules: offline phrasebook, 40/40 on the PRD message tests
- [x] Bedrock message agent: Strands + Amazon Nova Lite, 39/40 on the PRD message tests, phrasebook fallback
- [x] F5 Rule approval
- [x] F6 Re-seating with fewest moves (solver)
- [x] F7 Change summary (screen)
- [x] F8 Clash explanation (solver)
- [x] Deployed on AWS: Amplify, API Gateway, Lambda container, DynamoDB, Bedrock
